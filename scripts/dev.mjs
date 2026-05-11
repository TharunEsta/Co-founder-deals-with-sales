import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const isWindows = process.platform === "win32";
const npmCmd = isWindows ? "npm.cmd" : "npm";
const ollamaCmd = isWindows ? "ollama.exe" : "ollama";
const tscCmd = isWindows
  ? path.join(process.cwd(), "node_modules", ".bin", "tsc.cmd")
  : path.join(process.cwd(), "node_modules", ".bin", "tsc");
const electronCmd = isWindows
  ? path.join(process.cwd(), "node_modules", ".bin", "electron.cmd")
  : path.join(process.cwd(), "node_modules", ".bin", "electron");

let shuttingDown = false;
const children = [];
let electronProcess = null;
let electronRestartTimer = null;

await ensureOllamaRunning();
await runInitialCompile();

startProcess("vite", npmCmd, ["run", "dev:vite"]);
startProcess("tsc", tscCmd, ["-p", "tsconfig.electron.json", "--watch"]);
startElectron();
watchElectronBuildOutput();

function startProcess(name, command, args) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    stdio: ["inherit", "pipe", "pipe"],
    shell: isWindows,
    env: process.env,
  });

  children.push(child);

  child.stdout.on("data", (chunk) => {
    process.stdout.write(`[${name}] ${chunk.toString()}`);
  });

  child.stderr.on("data", (chunk) => {
    process.stderr.write(`[${name}] ${chunk.toString()}`);
  });

  child.on("error", (error) => {
    if (shuttingDown) {
      return;
    }
    console.error(`${name} failed to start:`, error);
    shutdown(1);
  });

  child.on("exit", (code, signal) => {
    if (shuttingDown) {
      return;
    }

    const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
    console.error(`${name} exited with ${reason}`);
    shutdown(code ?? 1);
  });

  return child;
}

async function ensureOllamaRunning() {
  process.stdout.write("[dev] Checking Ollama availability...\n");
  if (await isOllamaHealthy()) {
    process.stdout.write("[dev] Ollama is already running.\n");
    return;
  }

  process.stdout.write("[dev] Ollama is not running. Starting ollama serve in the background...\n");

  const child = spawn(ollamaCmd, ["serve"], {
    cwd: process.cwd(),
    stdio: "ignore",
    shell: isWindows,
    detached: true,
    windowsHide: true,
    env: process.env,
  });

  child.unref();

  const started = await waitForOllama(12_000);
  if (!started) {
    process.stdout.write(
      "[dev] Ollama did not become ready automatically. Start it manually with `ollama serve` if founder chat should use local AI.\n"
    );
    return;
  }

  process.stdout.write("[dev] Ollama is ready on http://127.0.0.1:11434.\n");
}

async function isOllamaHealthy() {
  try {
    const response = await fetch("http://127.0.0.1:11434/api/tags");
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForOllama(timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await isOllamaHealthy()) {
      return true;
    }
    await sleep(600);
  }
  return false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function startElectron() {
  process.stdout.write("[dev] Launching Electron...\n");
  electronProcess = startProcess("electron", electronCmd, ["."]);
}

function restartElectron() {
  if (shuttingDown) {
    return;
  }

  process.stdout.write("[dev] Restarting Electron for main-process changes...\n");

  if (!electronProcess || electronProcess.killed) {
    startElectron();
    return;
  }

  const previous = electronProcess;
  electronProcess = null;
  previous.removeAllListeners("exit");
  previous.once("exit", () => {
    if (!shuttingDown) {
      startElectron();
    }
  });
  previous.kill();
}

function watchElectronBuildOutput() {
  const distElectronPath = path.join(process.cwd(), "dist-electron");

  try {
    fs.watch(
      distElectronPath,
      { recursive: true },
      (_eventType, filename) => {
        if (!filename || !filename.endsWith(".js")) {
          return;
        }

        if (electronRestartTimer) {
          clearTimeout(electronRestartTimer);
        }

        electronRestartTimer = setTimeout(() => {
          restartElectron();
        }, 250);
      }
    );
  } catch (error) {
    console.error("[dev] Failed to watch dist-electron for restarts:", error);
  }
}

function runInitialCompile() {
  process.stdout.write("[dev] Building Electron main process once before launch...\n");

  return new Promise((resolve, reject) => {
    const child = spawn(tscCmd, ["-p", "tsconfig.electron.json"], {
      cwd: process.cwd(),
      stdio: ["inherit", "pipe", "pipe"],
      shell: isWindows,
      env: process.env,
    });

    child.stdout.on("data", (chunk) => {
      process.stdout.write(`[build] ${chunk.toString()}`);
    });

    child.stderr.on("data", (chunk) => {
      process.stderr.write(`[build] ${chunk.toString()}`);
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(undefined);
        return;
      }
      reject(new Error(`Initial Electron compile failed with code ${code ?? 1}.`));
    });
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(exitCode);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
