import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const host = "127.0.0.1";
const port = 5173;
const appUrl = `http://${host}:${port}`;
const vitePackageJson = require.resolve("vite/package.json");
const viteBin = path.join(path.dirname(vitePackageJson), "bin", "vite.js");
const nodeBin = process.execPath;
const args = new Set(process.argv.slice(2));

const checkOnly = args.has("--check");
const noBrowser = args.has("--no-browser");
const sameWindow = args.has("--same-window") || process.platform !== "win32";

function logCheck() {
  console.log(`Repo: ${repoDir}`);
  console.log(`URL: ${appUrl}`);
  console.log(`Command: "${nodeBin}" "${viteBin}" --host ${host} --port ${port} --strictPort`);
}

async function isServerReady() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);

  try {
    const response = await fetch(appUrl, {
      method: "GET",
      signal: controller.signal,
    });
    return response.ok && (await response.text()).includes("Find the Önki");
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

function openBrowser() {
  if (noBrowser) return;
  const [command, arguments_] =
    process.platform === "win32"
      ? ["cmd.exe", ["/d", "/c", "start", "", appUrl]]
      : process.platform === "darwin"
        ? ["open", [appUrl]]
        : ["xdg-open", [appUrl]];
  const browser = spawn(command, arguments_, {
    cwd: repoDir,
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  browser.on("error", (error) =>
    console.warn(`Could not open the browser: ${error.message}. Open ${appUrl} manually.`),
  );
  browser.unref();
}

async function waitForServer() {
  const deadline = Date.now() + 45_000;

  while (Date.now() < deadline) {
    if (await isServerReady()) {
      return true;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
  }

  return false;
}

function getViteArgs() {
  return [viteBin, "--host", host, "--port", String(port), "--strictPort"];
}

function startInSameWindow() {
  return spawn(nodeBin, getViteArgs(), {
    cwd: repoDir,
    stdio: "inherit",
  });
}

function startInNewWindow() {
  const command =
    `cd /d "${repoDir}" && ` +
    `"${nodeBin}" "${viteBin}" --host ${host} --port ${port} --strictPort`;

  const child = spawn("cmd.exe", ["/d", "/k", command], {
    cwd: repoDir,
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });

  child.unref();
  return child;
}

async function main() {
  if (checkOnly) {
    logCheck();
    return;
  }

  if (await isServerReady()) {
    console.log(`A dev server is already responding at ${appUrl}.`);
    openBrowser();
    return;
  }

  console.log(
    sameWindow
      ? `Starting the dev server in this console at ${appUrl}...`
      : `Starting the dev server in a new console window at ${appUrl}...`,
  );

  const serverProcess = sameWindow ? startInSameWindow() : startInNewWindow();
  // Register error/exit listeners immediately, before waiting for HTTP readiness.
  const finished = new Promise((resolve) => {
    serverProcess.once("error", (error) => resolve({ error }));
    serverProcess.once("exit", (code) => resolve({ code }));
  });
  const startup = await Promise.race([waitForServer().then((ready) => ({ ready })), finished]);
  const ready = "ready" in startup && startup.ready;

  if (ready) {
    console.log(`Opening ${appUrl}...`);
    openBrowser();
  } else {
    if ("error" in startup) throw startup.error;
    if (sameWindow && serverProcess.exitCode === null) serverProcess.kill();
    throw new Error(`Dev server did not start at ${appUrl}. Check that the port is free.`);
  }

  if (!sameWindow) {
    return;
  }

  const result = await finished;
  if ("error" in result) throw result.error;
  if (result.code !== 0 && result.code !== null)
    throw new Error(`Dev server exited with code ${result.code}.`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
