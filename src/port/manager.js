import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CACHE_PATH, SETTINGS_PATH } from "../config/paths.js";
import { randomPort } from "./utils.js";

const DEFAULT_MAX_PORT_LIMIT = 3;
const DEFAULT_FALLBACK_PORT = 8080;

function createDefaultCache() {
  return {
    precheck: { usingAny: false, PORT: -1 },
    PORTInfo: {},
  };
}

export class PORTManager {
  constructor({ settingsPath = SETTINGS_PATH, cachePath = CACHE_PATH } = {}) {
    this.settingsPath = settingsPath;
    this.cachePath = cachePath;
    this.maxPORTLimit = this.loadMaxPortLimit();
  }

  loadMaxPortLimit() {
    try {
      if (!existsSync(this.settingsPath)) {
        return DEFAULT_MAX_PORT_LIMIT;
      }
      const settings = JSON.parse(readFileSync(this.settingsPath, "utf-8"));
      const limit = Number(settings?.maxPORTLimit);
      return Number.isInteger(limit) && limit >= 1 ? limit : DEFAULT_MAX_PORT_LIMIT;
    } catch {
      return DEFAULT_MAX_PORT_LIMIT;
    }
  }

  readCache() {
    try {
      if (!existsSync(this.cachePath)) {
        const fresh = createDefaultCache();
        this.writeCache(fresh);
        return fresh;
      }

      const parsed = JSON.parse(readFileSync(this.cachePath, "utf-8"));
      const precheck =
        parsed && typeof parsed.precheck === "object" && parsed.precheck !== null
          ? {
              usingAny: Boolean(parsed.precheck.usingAny),
              PORT: Number.isInteger(Number(parsed.precheck.PORT))
                ? Number(parsed.precheck.PORT)
                : -1,
            }
          : { usingAny: false, PORT: -1 };

      const PORTInfo =
        parsed && typeof parsed.PORTInfo === "object" && parsed.PORTInfo !== null && !Array.isArray(parsed.PORTInfo)
          ? parsed.PORTInfo
          : {};

      return { precheck, PORTInfo };
    } catch {
      const fresh = createDefaultCache();
      this.writeCache(fresh);
      return fresh;
    }
  }

  writeCache(cache) {
    writeFileSync(this.cachePath, `${JSON.stringify(cache, null, 2)}\n`, "utf-8");
  }

  isBanned(port, cache = this.readCache()) {
    const num = Number(port);
    if (!Number.isInteger(num) || num < 1 || num > 65535) {
      throw new Error(`Couldn't identify if "${port}" is banned.`);
    }

    const entry = cache.PORTInfo[String(num)];
    return Boolean(entry?.banned);
  }

  newPORT(cache = this.readCache()) {
    const maxAttempts = 1000;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const generated = randomPort(1024, 65535);
      if (!this.isBanned(generated, cache)) {
        console.log(`Generated a new available PORT! (${generated})`);
        return generated;
      }
    }

    throw new Error("Unable to find an unbanned port.");
  }

  recordActivePort(port) {
    const cache = this.readCache();
    const key = String(port);
    const existing = cache.PORTInfo[key];

    if (existing && !existing.banned) {
      existing.uses = Number(existing.uses || 0) + 1;
    } else {
      cache.PORTInfo[key] = {
        uses: 1,
        banned: false,
        PORT: port,
      };
    }

    cache.precheck.usingAny = true;
    cache.precheck.PORT = port;
    this.writeCache(cache);
  }

  pickPORT() {
    const cache = this.readCache();
    const { precheck, PORTInfo } = cache;

    const currentKey = String(precheck.PORT);
    const currentEntry = precheck.PORT !== -1 ? PORTInfo[currentKey] : undefined;

    if (precheck.usingAny && currentEntry) {
      if (currentEntry.banned || currentEntry.uses >= this.maxPORTLimit) {
        currentEntry.banned = true;
        currentEntry.uses = -1;
        precheck.usingAny = false;
        precheck.PORT = -1;
        console.log(
          `Banned PORT from being reusable. Exceeded ${this.maxPORTLimit} use${this.maxPORTLimit > 1 ? "s" : ""}! (${currentEntry.PORT})`
        );
      } else {
        console.log(`Using predetermined PORT for efficiency. (${precheck.PORT})`);
        currentEntry.uses += 1;
        this.writeCache(cache);
        return precheck.PORT;
      }
    } else {
      precheck.usingAny = false;
      precheck.PORT = -1;
    }

    console.log("Choosing a new PORT for you...");
    const reusable = Object.values(PORTInfo).find(
      (entry) =>
        entry &&
        !entry.banned &&
        Number.isInteger(entry.PORT) &&
        entry.PORT >= 1024 &&
        entry.uses < this.maxPORTLimit
    );

    if (reusable) {
      precheck.usingAny = true;
      precheck.PORT = reusable.PORT;
      reusable.uses += 1;
      console.log(`Found and now using cached PORT. (${reusable.PORT})`);
    } else {
      const nextPort = this.newPORT(cache);
      PORTInfo[String(nextPort)] = {
        uses: 1,
        banned: false,
        PORT: nextPort,
      };
      precheck.usingAny = true;
      precheck.PORT = nextPort;
      console.log(`Assigned new PORT. (${nextPort})`);
    }

    this.writeCache(cache);
    return precheck.PORT > 0 ? precheck.PORT : DEFAULT_FALLBACK_PORT;
  }
}
