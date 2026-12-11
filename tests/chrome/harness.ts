// The Chrome harness (ARC-138): Playwright's Chromium with the extension as
// `pnpm build:chrome` writes it to .output/chrome-mv3, in Chrome's new
// headless mode, which loads extensions (docs/spikes/chrome.md, §6 "Tests").

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";

export const CHROME_BUILD = resolve(".output", "chrome-mv3");

/** What Chrome's extensions page knows about the extension. */
export interface ExtensionReport {
  state: string;
  /** Warnings Chrome gave when it read the manifest, such as an unknown permission. */
  installWarnings: string[];
  manifestErrors: string[];
  /** Errors the extension's pages and service worker threw or logged with console.error. */
  runtimeErrors: string[];
}

export interface Chrome {
  extensionId: string;
  context: BrowserContext;
  /** Runs a function in the extension's service worker, with its chrome.* APIs, and returns its value. */
  inWorker<T>(fn: () => T | Promise<T>): Promise<T>;
  /** Reads the extension's state, warnings and errors from chrome://extensions. */
  report(): Promise<ExtensionReport>;
  close(): Promise<void>;
}

/** The part of chrome.developerPrivate, the API behind chrome://extensions, the harness uses. */
interface DeveloperPrivate {
  getExtensionsInfo(): Promise<{ id: string }[]>;
  getExtensionInfo(id: string): Promise<{
    state: string;
    installWarnings: { message: string }[];
    manifestErrors: { message: string }[];
    runtimeErrors: { message: string }[];
  }>;
  updateProfileConfiguration(update: { inDeveloperMode: boolean }): Promise<void>;
  reload(id: string, options: { failQuietly: boolean }): Promise<void>;
}

declare const chrome: { developerPrivate: DeveloperPrivate };

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Starts Chromium with the Chrome build. Chrome keeps an extension's errors
 * only in developer mode, so the harness switches it on and reloads the
 * extension: from then on, every error of the new start is kept.
 */
export const startChrome = async (): Promise<Chrome> => {
  if (!existsSync(join(CHROME_BUILD, "manifest.json"))) {
    throw new Error(`No Chrome build in ${CHROME_BUILD}: run pnpm build:chrome first`);
  }
  const profile = mkdtempSync(join(tmpdir(), "arc-chrome-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${CHROME_BUILD}`,
      `--load-extension=${CHROME_BUILD}`,
      "--no-first-run",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
    ],
  });
  const extensions: Page = await context.newPage();
  await extensions.goto("chrome://extensions/");
  // chrome.developerPrivate exists only on Chrome's own pages such as this one.
  const extensionId = await extensions.evaluate(async () => {
    const [info] = await chrome.developerPrivate.getExtensionsInfo();
    if (!info) return undefined;
    await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
    await chrome.developerPrivate.reload(info.id, { failQuietly: true });
    return info.id;
  });
  if (!extensionId) {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    // Chrome refuses a manifest it cannot read, such as one with more than four suggested keys.
    throw new Error(`Chrome did not load the extension in ${CHROME_BUILD}`);
  }
  const worker = async () => {
    const url = `chrome-extension://${extensionId}/background.js`;
    return (
      context.serviceWorkers().find((w) => w.url() === url) ??
      (await context.waitForEvent("serviceworker", { predicate: (w) => w.url() === url }))
    );
  };
  return {
    extensionId,
    context,
    async inWorker(fn) {
      return (await worker()).evaluate(fn);
    },
    async report() {
      // Gives the new start time to run and to report what it threw.
      await sleep(3000);
      return extensions.evaluate(async (id) => {
        const info = await chrome.developerPrivate.getExtensionInfo(id);
        return {
          state: info.state,
          installWarnings: info.installWarnings.map((warning) => warning.message),
          manifestErrors: info.manifestErrors.map((error) => error.message),
          runtimeErrors: info.runtimeErrors.map((error) => error.message),
        };
      }, extensionId);
    },
    async close() {
      await context.close().catch(() => {});
      rmSync(profile, { recursive: true, force: true });
    },
  };
};
