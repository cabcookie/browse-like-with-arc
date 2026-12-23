// The Chrome test harness (ARC-139, docs/testing.md): Chromium through
// Playwright, with one extension loaded, in Chrome's new headless mode.
// Playwright's default headless browser (chromium_headless_shell) does not
// load extensions; `channel: "chromium"` with `headless: true` does (ARC-125
// spike, docs/spikes/chrome.md §6).
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type BrowserContext, type Page, type Worker } from "playwright";

/** The Chrome build, as `wxt build -b chrome` writes it (ARC-138). */
export const CHROME_BUILD = resolve(import.meta.dirname, "..", "..", ".output", "chrome-mv3");

/** What Chrome's extensions page knows about the extension (ARC-138). */
export interface ExtensionReport {
  state: string;
  /** Warnings Chrome gave when it read the manifest, such as an unknown permission. */
  installWarnings: string[];
  manifestErrors: string[];
  /** Errors the extension's pages and service worker threw or logged with console.error. */
  runtimeErrors: string[];
}

/** The part of chrome.developerPrivate, the API behind chrome://extensions, the harness uses. */
interface DeveloperPrivate {
  getExtensionInfo(id: string): Promise<{
    state: string;
    installWarnings: { message: string }[];
    manifestErrors: { message: string }[];
    runtimeErrors: { message: string }[];
  }>;
  updateProfileConfiguration(update: { inDeveloperMode: boolean }): Promise<void>;
  reload(id: string, options: { failQuietly: boolean }): Promise<void>;
}

declare const chrome: {
  developerPrivate: DeveloperPrivate;
  runtime: { sendMessage(message: unknown): Promise<unknown> };
};

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export type Chrome = {
  /** Playwright's browser context: pages, service workers, events. */
  context: BrowserContext;
  /** The extension's id, the host of its `chrome-extension://` pages. */
  extensionId: string;
  /** Runs a JavaScript expression in the extension's service worker, waking it first if it stopped, and returns its value. */
  evaluateInWorker<T = unknown>(expression: string): Promise<T>;
  /**
   * Restarts the extension in developer mode, where Chrome keeps its errors,
   * and returns what chrome://extensions knows about the new start.
   */
  report(): Promise<ExtensionReport>;
  /**
   * Sends a message to the core, as the side panel does, from an extension
   * page the harness opens in a tab of its own on first use, and returns the
   * core's answer. The page is the options page, not the side panel: Chrome
   * runs an extension's pages in one process, so a side panel open in the
   * harness would draw every change while the harness waits for the answer.
   */
  sendToCore<T = unknown>(message: unknown): Promise<T>;
  /**
   * Quits Chrome and starts it again with the same profile, as the user would;
   * with `continueWhereLeftOff`, Chrome reopens the tabs of the last session.
   * `context` is the new browser's afterwards.
   */
  restart(): Promise<void>;
  /**
   * A real key press on Chrome's focused window, through the X server, such as
   * "ctrl+shift+y" (xdotool's names); headed only. Brings the window to the
   * front first, so the press reaches it. Resolves `wait` ms after the press
   * (300 unless given), for the extension to act on it, with the time
   * (`performance.now()`) just before the key went to the X server.
   */
  press(keys: string, options?: { wait?: number }): Promise<number>;
  /**
   * A real click on the extension's toolbar button in the focused window;
   * headed, with `pinButton`, only. Say whether the window's side panel is
   * open, which moves the button.
   */
  clickToolbarButton(options?: { panelOpen?: boolean }): Promise<void>;
  /** Stops Chrome and deletes the profile. */
  close(): Promise<void>;
};

export type StartOptions = {
  /** The unpacked extension to load; the Chrome build unless given. */
  extensionDir?: string;
  /** A headed Chrome on the X display, for real key presses and the side panel's user action; run it under Xvfb. */
  headed?: boolean;
  /** Chrome's "Continue where you left off" setting: a restart reopens the last session's tabs (ARC-143). */
  continueWhereLeftOff?: boolean;
  /** Pins the extension's button to the toolbar, as the setup's first step asks the user to (ARC-144). */
  pinButton?: boolean;
  /**
   * The window's size in a headed Chrome, at the screen's top left, with the
   * page as large as the window leaves it, for the store's screenshots (ARC-166).
   */
  windowSize?: { width: number; height: number };
  /** More command-line switches for Chrome, such as `--host-resolver-rules` for demo pages (ARC-166). */
  args?: string[];
};

/**
 * The id Chrome gives an unpacked extension: the first 32 hex digits of the
 * SHA-256 of its directory's path, written with the letters a to p.
 */
const unpackedExtensionId = (dir: string) =>
  [...createHash("sha256").update(resolve(dir)).digest("hex").slice(0, 32)]
    .map((digit) => String.fromCharCode(97 + parseInt(digit, 16)))
    .join("");

const WORKER_TIMEOUT_MS = 15_000;

/**
 * A window manager on the X display, which a headed Chrome needs to get the
 * keyboard focus (docs/testing.md, "Headed tests"). Each headed Chrome starts
 * its own and stops it on close(); where the display has one already, openbox
 * leaves it and ends.
 */
const startWindowManager = (): ChildProcess => {
  const manager = spawn("openbox", [], { stdio: "ignore" });
  manager.on("error", () => {});
  return manager;
};

/** How often focusChrome tries again when a window went away while xdotool looked at it. */
const FOCUS_ATTEMPTS = 5;

/**
 * Brings the last Chrome window to the front through the window manager, so
 * X key presses reach it; returns its X id. A window that closes while
 * xdotool searches, such as one of Chrome's short-lived ones, makes the
 * search fail with BadWindow; the search then runs again.
 */
const focusChrome = (): string => {
  for (let attempt = 1; ; attempt++) {
    try {
      const ids = execFileSync("xdotool", ["search", "--onlyvisible", "--class", "chrom"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
        .trim()
        .split("\n");
      const id = ids.at(-1)!;
      execFileSync("xdotool", ["windowactivate", "--sync", id], { stdio: ["ignore", "pipe", "pipe"] });
      return id;
    } catch (error) {
      if (attempt >= FOCUS_ATTEMPTS) throw error;
      execFileSync("sleep", ["0.2"]);
    }
  }
};

/**
 * Where the extension's pinned button is in Chrome's window, from the
 * window's top right corner: left of the Extensions menu, in the toolbar
 * (Playwright's Chromium 158 on Linux, ARC-144). Playwright pins Chromium's
 * version, so the layout stays until Playwright is updated. While the side
 * panel is open, Chrome shows its own side panel button there too, and the
 * extension's button moves 35 px to the left.
 */
const PINNED_BUTTON = { fromRight: 154, fromRightWithPanel: 189, fromTop: 63 };

/** Starts Chrome with a fresh profile and the extension, and resolves once its service worker runs. */
export const startChrome = async ({
  extensionDir = CHROME_BUILD,
  headed = false,
  continueWhereLeftOff = false,
  pinButton = false,
  windowSize,
  args = [],
}: StartOptions = {}): Promise<Chrome> => {
  const profile = mkdtempSync(join(tmpdir(), "arc-chrome-"));
  if (continueWhereLeftOff) {
    // Chrome's preference for "Continue where you left off" (1: restore the last session).
    mkdirSync(join(profile, "Default"));
    writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({ session: { restore_on_startup: 1 } }));
  }
  if (pinButton) {
    mkdirSync(join(profile, "Default"), { recursive: true });
    writeFileSync(
      join(profile, "Default", "Preferences"),
      JSON.stringify({ extensions: { pinned_extensions: [unpackedExtensionId(extensionDir)] } }),
    );
  }
  const launch = () =>
    chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: !headed,
      ...(windowSize && { viewport: null }),
      args: [
        ...(windowSize ? [`--window-size=${windowSize.width},${windowSize.height}`, "--window-position=0,0"] : []),
        ...args,
        `--disable-extensions-except=${extensionDir}`,
        `--load-extension=${extensionDir}`,
        "--no-first-run",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-sync",
      ],
    });
  const windowManager = headed ? startWindowManager() : undefined;
  let context = await launch();
  try {
    const first =
      context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: WORKER_TIMEOUT_MS }));
    const extensionId = new URL(first.url()).host;
    const origin = `chrome-extension://${extensionId}/`;

    /** The worker that runs now; Chrome stops an idle one, and opening an extension page wakes it. */
    const worker = async (): Promise<Worker> => {
      const running = context.serviceWorkers().find((w) => w.url().startsWith(origin));
      if (running) return running;
      const waiting = context.waitForEvent("serviceworker", { timeout: WORKER_TIMEOUT_MS });
      const page = await context.newPage();
      await page.goto(`${origin}manifest.json`).catch(() => {});
      const woken = await waiting;
      await page.close();
      return woken;
    };

    // One extension page, opened on first use, that carries messages to the core.
    let messenger: Promise<Page> | undefined;
    const openMessenger = async () => {
      const page = await context.newPage();
      await page.goto(`${origin}options.html`);
      return page;
    };

    return {
      get context() {
        return context;
      },
      extensionId,
      async restart() {
        await context.close();
        messenger = undefined;
        context = await launch();
        if (!context.serviceWorkers().some((w) => w.url().startsWith(origin))) {
          await context.waitForEvent("serviceworker", { timeout: WORKER_TIMEOUT_MS });
        }
      },
      async sendToCore<T>(message: unknown) {
        messenger ??= openMessenger();
        const page = await messenger;
        return page.evaluate((m) => chrome.runtime.sendMessage(m), message) as Promise<T>;
      },
      async evaluateInWorker<T>(expression: string) {
        return (await worker()).evaluate(expression) as Promise<T>;
      },
      async report() {
        const extensions = await context.newPage();
        await extensions.goto("chrome://extensions/");
        // chrome.developerPrivate exists only on Chrome's own pages such as this one.
        await extensions.evaluate(async (id) => {
          await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
          await chrome.developerPrivate.reload(id, { failQuietly: true });
        }, extensionId);
        // Gives the new start time to run and to report what it threw.
        await sleep(3000);
        const report = await extensions.evaluate(async (id) => {
          const info = await chrome.developerPrivate.getExtensionInfo(id);
          return {
            state: info.state,
            installWarnings: info.installWarnings.map((warning) => warning.message),
            manifestErrors: info.manifestErrors.map((error) => error.message),
            runtimeErrors: info.runtimeErrors.map((error) => error.message),
          };
        }, extensionId);
        await extensions.close();
        return report;
      },
      async press(keys: string, { wait = 300 } = {}) {
        if (!headed) throw new Error("press() needs startChrome({ headed: true })");
        focusChrome();
        const pressed = performance.now();
        execFileSync("xdotool", ["key", "--clearmodifiers", keys]);
        await sleep(wait);
        return pressed;
      },
      async clickToolbarButton({ panelOpen = false } = {}) {
        if (!headed || !pinButton) throw new Error("clickToolbarButton() needs startChrome({ headed: true, pinButton: true })");
        const id = focusChrome();
        const geometry = execFileSync("xdotool", ["getwindowgeometry", "--shell", id], { encoding: "utf8" });
        const width = Number(/WIDTH=(\d+)/.exec(geometry)?.[1]);
        execFileSync("xdotool", [
          "mousemove",
          "--window",
          id,
          String(width - (panelOpen ? PINNED_BUTTON.fromRightWithPanel : PINNED_BUTTON.fromRight)),
          String(PINNED_BUTTON.fromTop),
          "click",
          "1",
        ]);
        await sleep(300);
      },
      async close() {
        await context.close().catch(() => {});
        windowManager?.kill();
        rmSync(profile, { recursive: true, force: true });
      },
    };
  } catch (error) {
    await context.close().catch(() => {});
    windowManager?.kill();
    rmSync(profile, { recursive: true, force: true });
    throw error;
  }
};
