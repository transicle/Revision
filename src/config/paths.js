import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = fileURLToPath(new URL("../..", import.meta.url));
export const SRC_DIR = path.join(ROOT_DIR, "src");
export const PUBLIC_DIR = path.join(SRC_DIR, "public");
export const SETTINGS_PATH = path.join(ROOT_DIR, "settings.json");
export const CACHE_PATH = path.join(ROOT_DIR, "cache.json");
