import { PORTManager } from "./port/manager.js";
import { mapCodespacesPort, selectAvailablePort } from "./port/utils.js";
import { createRevisionApp } from "./server/app.js";

const isCodespaces = process.env.CODESPACES === "true";
const manager = new PORTManager();
const app = createRevisionApp();

function resolveInitialPorts() {
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0) {
    return { initialPort: envPort, initialRawPort: envPort };
  }

  const rawPort = manager.pickPORT();
  const mappedPort = mapCodespacesPort(rawPort, isCodespaces);
  return { initialPort: mappedPort, initialRawPort: rawPort };
}

async function start() {
  const { initialPort, initialRawPort } = resolveInitialPorts();
  const { port } = await selectAvailablePort(manager, initialPort, initialRawPort, {
    isCodespaces,
  });

  await app.listen({
    port,
    host: "0.0.0.0",
  });

  console.log(`\n[SUCCESS] Revision listening on http://localhost:${port}`);

  if (isCodespaces && process.env.CODESPACE_NAME) {
    console.log(`[CODESPACES] Auto-forward expected on port ${port}`);
    console.log(`[LINK] https://${process.env.CODESPACE_NAME}-${port}.app.github.dev`);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  });
}

start().catch((err) => {
  console.error("[ERROR] Failed to start Revision server:", err);
  process.exit(1);
});
