import { createServer as createNetServer } from "node:net";

const MIN_PORT = 1024;
const MAX_PORT = 65535;

export function randomPort(min = MIN_PORT, max = MAX_PORT) {
  const low = Math.max(MIN_PORT, Math.floor(min));
  const high = Math.min(MAX_PORT, Math.floor(max));
  return Math.floor(Math.random() * (high - low + 1)) + low;
}

export function mapCodespacesPort(port, isCodespaces = process.env.CODESPACES === "true") {
  const candidate = Number(port);
  if (!isCodespaces) {
    return Number.isInteger(candidate) && candidate >= MIN_PORT && candidate <= MAX_PORT
      ? candidate
      : 8080;
  }

  return Number.isInteger(candidate) && candidate > 0
    ? 3000 + (candidate % 1000)
    : 3000;
}

export function isPortAvailable(port, host = "0.0.0.0") {
  return new Promise((resolve) => {
    const probe = createNetServer();

    probe.once("error", () => {
      resolve(false);
    });

    probe.once("listening", () => {
      probe.close(() => resolve(true));
    });

    probe.listen(port, host);
  });
}

export async function selectAvailablePort(
  manager,
  initialPort,
  initialRawPort,
  { isCodespaces = process.env.CODESPACES === "true", maxAttempts = 25 } = {}
) {
  const tried = new Set();
  let selectedPort = initialPort;
  let selectedRawPort = initialRawPort;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (!tried.has(selectedPort) && (await isPortAvailable(selectedPort))) {
      if (selectedRawPort !== initialRawPort) {
        manager.recordActivePort(selectedRawPort);
      }
      return { port: selectedPort, rawPort: selectedRawPort };
    }

    const busyPort = selectedPort;
    tried.add(selectedPort);
    selectedRawPort = manager.newPORT();
    selectedPort = mapCodespacesPort(selectedRawPort, isCodespaces);
    console.log(
      `[PORT] ${busyPort} is busy, retrying with ${selectedPort} (attempt ${attempt}/${maxAttempts})`
    );
  }

  throw new Error(`Failed to find an available port after ${maxAttempts} attempts.`);
}
