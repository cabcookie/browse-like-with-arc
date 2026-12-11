// The Chrome test harness (ARC-139, docs/testing.md): Chromium through
// Playwright, with one extension loaded, in Chrome's new headless mode.
// Playwright's default headless browser (chromium_headless_shell) does not
// load extensions; `channel: "chromium"` with `headless: true` does (ARC-125
// spike, docs/spikes/chrome.md §6).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type BrowserContext, type Worker } from "playwright";

/** The minimal extension in tests/chrome/fixture/: a manifest and a service worker. */
export const FIXTURE = resolve(import.meta.dirname, "fixture");

/** The Chrome build, as `wxt build -b chrome` writes it (ARC-138). */
export const CHROME_BUILD = resolve(import.meta.dirname, "..", "..", ".output", "chrome-mv3");

export type Chrome = {
  /** Playwright's browser context: pages, service workers, events. */
  context: BrowserContext;
  /** The extension's id, the host of its `chrome-extension://` pages. */
  extensionId: string;
  /** Runs a JavaScript expression in the extension's service worker, waking it first if it stopped, and returns its value. */
  evaluateInWorker<T = unknown>(expression: string): Promise<T>;
  /** Stops Chrome and deletes the profile. */
  close(): Promise<void>;
};

export type StartOptions = {
  /** The unpacked extension to load; the Chrome build unless given. */
  extensionDir?: string;
  /** A headed Chrome on the X display, for real key presses and the side panel's user action; run it under Xvfb. */
  headed?: boolean;
};

const WORKER_TIMEOUT_MS = 15_000;

/** Starts Chrome with a fresh profile and the extension, and resolves once its service worker runs. */
export const startChrome = async ({ extensionDir = CHROME_BUILD, headed = false }: StartOptions = {}): Promise<Chrome> => {
  const profile = mkdtempSync(join(tmpdir(), "arc-chrome-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: !headed,
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      "--no-first-run",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
    ],
  });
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

    return {
      context,
      extensionId,
      async evaluateInWorker<T>(expression: string) {
        return (await worker()).evaluate(expression) as Promise<T>;
      },
      async close() {
        await context.close().catch(() => {});
        rmSync(profile, { recursive: true, force: true });
      },
    };
  } catch (error) {
    await context.close().catch(() => {});
    rmSync(profile, { recursive: true, force: true });
    throw error;
  }
};
