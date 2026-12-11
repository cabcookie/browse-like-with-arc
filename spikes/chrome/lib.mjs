// ARC-125 spike helpers: the local test server, Chromium with the probe
// extension, real key presses through the X server, and screenshots.
// Not part of the build or the gate.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Playwright is installed globally in the cloud environment, not in the repository.
const { chromium } = createRequire(import.meta.url)("playwright");

export const here = dirname(fileURLToPath(import.meta.url));
export const PORT = 8767;
export const ORIGIN = `http://127.0.0.1:${PORT}`;
export const OTHER_ORIGIN = `http://localhost:${PORT}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A 16×16 red PNG, the test pages' favicon.
const RED_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAF0lEQVR4nGP4z8BAEiJN9aiGUQ1DSgMAkPn/Afnh+ngAAAAASUVORK5CYII=",
  "base64",
);

/** The test pages: one that logs in (cookie + localStorage), one that says who is logged in, a page with a favicon. */
export const startServer = () => {
  const server = createServer((req, res) => {
    const url = new URL(req.url, ORIGIN);
    if (url.pathname === "/favicon.png") {
      res.writeHead(200, { "content-type": "image/png" }).end(RED_PNG);
      return;
    }
    if (url.pathname === "/login") {
      const user = url.searchParams.get("user");
      res.writeHead(200, { "content-type": "text/html", "set-cookie": `session=${user}; Path=/; SameSite=Lax` });
      res.end(`<!doctype html><title>Logged in as ${user}</title><script>localStorage.setItem("user", ${JSON.stringify(user)})</script>logged in as ${user}`);
      return;
    }
    if (url.pathname === "/whoami") {
      const cookie = /session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1] ?? null;
      res.writeHead(200, { "content-type": "text/html" });
      res.end(`<!doctype html><title>whoami</title><script>window.who = { cookie: ${JSON.stringify(cookie)}, localStorage: localStorage.getItem("user") }</script>`);
      return;
    }
    const title = url.searchParams.get("title") ?? url.pathname;
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<!doctype html><title>${title}</title><link rel="icon" href="/favicon.png">
<body style="font:20px system-ui;padding:30px;background:#f4f1ea"><h1>${title}</h1><input id="f">
<script>window.keys = []; addEventListener("keydown", (e) => keys.push((e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + e.key), true);</script>`);
  });
  return new Promise((resolve) => server.listen(PORT, "127.0.0.1", () => resolve(server)));
};

/**
 * Chromium (Playwright's, Chrome for Testing) with the probe extension, headed
 * on the X display, so that real key presses reach Chrome's own shortcuts.
 * `patch` changes the manifest for this launch (the key rounds use it).
 */
export const launch = async ({ patch = (m) => m, extensionDir = join(here, "extension"), noWorker = false } = {}) => {
  const ext = mkdtempSync(join(tmpdir(), "arc125-ext-"));
  cpSync(extensionDir, ext, { recursive: true });
  const manifestPath = join(ext, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(patch(JSON.parse(readFileSync(manifestPath, "utf8"))), null, 2));
  const profile = mkdtempSync(join(tmpdir(), "arc125-profile-"));
  const context = await chromium.launchPersistentContext(profile, {
    headless: false,
    viewport: null,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--window-size=1600,1000", "--window-position=0,0", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-sync"],
  });
  // `noWorker`: the extension may fail to start its worker; find its id on chrome://extensions.
  const extensionId = noWorker
    ? await (async () => {
        const page = await context.newPage();
        await page.goto("chrome://extensions/");
        const [info] = await page.evaluate(() => chrome.developerPrivate.getExtensionsInfo());
        await page.close();
        return info.id;
      })()
    : new URL((context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: 15000 }))).url()).host;
  // The worker that runs now; a stopped worker is woken by opening an extension page.
  const worker = async () => {
    const running = context.serviceWorkers().find((w) => w.url().startsWith(`chrome-extension://${extensionId}/`));
    if (running) return running;
    const waiting = context.waitForEvent("serviceworker", { timeout: 15000 });
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/report.js`).catch(() => {});
    const woken = await waiting;
    await page.close();
    return woken;
  };
  const handle = {
    context,
    extensionId,
    profile,
    worker,
    /** Runs `fn(arg)` in the extension's service worker (wakes it first if needed). */
    async bg(fn, arg) {
      return (await worker()).evaluate(fn, arg);
    },
    /** The records the worker kept in storage.session. */
    session: (key) => handle.bg((k) => chrome.storage.session.get(k).then((r) => r[k] ?? []), key),
    clearSession: (key) => handle.bg((k) => chrome.storage.session.remove(k), key),
    async close() {
      await context.close().catch(() => {});
      rmSync(profile, { recursive: true, force: true });
      rmSync(ext, { recursive: true, force: true });
    },
  };
  // Give Chrome's window the input focus, so the X key presses reach it.
  await sleep(1000);
  focusChrome();
  return handle;
};

/** Brings Chrome's window to the front through the window manager. */
export const focusChrome = () => {
  try {
    const ids = execFileSync("xdotool", ["search", "--onlyvisible", "--class", "chrom"], { encoding: "utf8" }).trim().split("\n");
    execFileSync("xdotool", ["windowactivate", "--sync", ids.at(-1)]);
  } catch {
    // No window found: the key presses will tell.
  }
};

/** A real key press through the X server, e.g. "ctrl+d", "alt+shift+c". */
export const press = async (keys, wait = 600) => {
  execFileSync("xdotool", ["key", "--clearmodifiers", keys]);
  await sleep(wait);
};

export const type = async (text, wait = 400) => {
  execFileSync("xdotool", ["type", "--delay", "40", text]);
  await sleep(wait);
};

/** A screenshot of the whole X screen, browser frame included. */
export const screenshot = (path) => {
  execFileSync("import", ["-window", "root", path]);
  return path;
};

/** Times `fn` in milliseconds. */
export const time = async (fn) => {
  const start = performance.now();
  const value = await fn();
  return { ms: Math.round((performance.now() - start) * 10) / 10, value };
};

export const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/**
 * Loads an extension that Chrome may refuse. Chrome then shows a modal
 * "Failed to load extension" dialog and the launch never finishes, so this
 * takes a screenshot of the dialog and gives up after `ms`.
 */
export const tryLoad = async ({ extensionDir, patch = (m) => m, shot, ms = 12000 }) => {
  const ext = mkdtempSync(join(tmpdir(), "arc125-ext-"));
  cpSync(extensionDir, ext, { recursive: true });
  const manifestPath = join(ext, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(patch(JSON.parse(readFileSync(manifestPath, "utf8"))), null, 2));
  const profile = mkdtempSync(join(tmpdir(), "arc125-profile-"));
  const launching = chromium.launchPersistentContext(profile, {
    headless: false,
    timeout: ms,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--no-first-run", "--disable-background-networking", "--disable-component-update"],
  });
  await sleep(ms / 2);
  if (shot) screenshot(shot);
  try {
    const context = await launching;
    await context.close();
    return { loaded: true };
  } catch {
    return { loaded: false, note: "launch did not finish: Chrome shows the load error dialog (see screenshot)" };
  } finally {
    rmSync(profile, { recursive: true, force: true });
    rmSync(ext, { recursive: true, force: true });
  }
};
