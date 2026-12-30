import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

const repoDir = path.dirname(fileURLToPath(import.meta.url));
const host = "127.0.0.1";
const port = 5173;
const appUrl = `http://${host}:${port}`;
const vitePackageJson = require.resolve("vite/package.json");
const viteBin = path.join(path.dirname(vitePackageJson), "bin", "vite.js");
const nodeBin = process.execPath;
const args = new Set(process.argv.slice(2));

const checkOnly = args.has("--check");
const noBrowser = args.has("--no-browser");
const sameWindow = args.has("--same-window");

function logCheck() {
  console.log(`Repo: ${repoDir}`);
  console.log(`URL: ${appUrl}`);
  console.log(
    `Command: "${nodeBin}" "${viteBin}" --host ${host} --port ${port} --strictPort`,
  );
}

async function isServerReady() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);

  try {
    const response = await fetch(appUrl, {
      method: "GET",
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

function openBrowser() {
  if (noBrowser) {
    return;
  }

  if (process.platform === "win32") {
    const browser = spawn("cmd.exe", ["/d", "/c", "start", "", appUrl], {
      cwd: repoDir,
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    browser.unref();
    return;
  }

  if (process.platform === "darwin") {
    const browser = spawn("open", [appUrl], {
      cwd: repoDir,
      detached: true,
      stdio: "ignore",
    });
    browser.unref();
    return;
  }

  const browser = spawn("xdg-open", [appUrl], {
    cwd: repoDir,
    detached: true,
    stdio: "ignore",
  });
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
  const ready = await waitForServer();

  if (ready) {
    console.log(`Opening ${appUrl}...`);
    openBrowser();
  } else {
    console.error(`The server did not become ready at ${appUrl} within 45 seconds.`);
  }

  if (!sameWindow) {
    return;
  }

  if (serverProcess.exitCode !== null) {
    process.exit(serverProcess.exitCode ?? 0);
    return;
  }

  await new Promise((resolve, reject) => {
    serverProcess.once("exit", (code) => {
      if (code && code !== 0) {
        reject(new Error(`Dev server exited with code ${code}.`));
        return;
      }

      resolve(undefined);
    });
    serverProcess.once("error", reject);
  });
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
