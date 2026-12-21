import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// Copy URL in Chrome (ARC-145, docs/design/chrome.md "Copy URL"): the
// suggested key Alt+Shift+Y writes the active tab's URL to the clipboard
// through an offscreen document, since the service worker cannot write it, and
// the side panel says "Link copied" when it is open. Real key presses and the
// X clipboard, so a headed Chrome (docs/testing.md, "Headed tests"); skipped
// without an X display.
const display = Boolean(process.env.DISPLAY);

/** The X clipboard's text, or "" when it holds none. */
const clipboard = () => {
  try {
    return execFileSync("xclip", ["-selection", "clipboard", "-o"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
};

/** Puts text on the X clipboard, as another app would. */
// xclip stays to serve the clipboard, so its output is not waited for.
const setClipboard = (text: string) =>
  execFileSync("xclip", ["-selection", "clipboard", "-i"], { input: text, stdio: ["pipe", "ignore", "ignore"] });

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Resolves with the ms from now until the clipboard holds the text, checking every 2 ms for up to 3 s. */
const untilClipboard = async (text: string, since: number) => {
  while (performance.now() - since < 3000) {
    if (clipboard() === text) return performance.now() - since;
    await sleep(2);
  }
  throw new Error(`The clipboard did not get ${text}; it holds ${clipboard()}`);
};

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

describe.skipIf(!display)("Copy URL in Chrome", () => {
  let chrome: Chrome;

  beforeAll(async () => {
    chrome = await startChrome({ headed: true });
    await chrome.sendToCore({ type: "getState" });
  });

  afterAll(() => chrome?.close());

  /** Opens a page in a tab of its own and makes it the one its window shows. */
  const show = async (url: string) => {
    const page = await chrome.context.newPage();
    await page.goto(url);
    await page.bringToFront();
    return page;
  };

  it("copies the active tab's URL on Alt+Shift+Y, from key to clipboard within 100 ms", async () => {
    const times: number[] = [];
    for (let round = 0; round < 7; round++) {
      const url = `about:blank#copy-${round}`;
      const page = await show(url);
      setClipboard("before");
      const since = performance.now();
      await chrome.press("alt+shift+y", { wait: 0 });
      times.push(await untilClipboard(url, since));
      await page.close();
    }
    // The first press opens the offscreen document; the PR reports both.
    console.info(`Copy URL, key to clipboard: first ${Math.round(times[0]!)} ms, median ${Math.round(median(times))} ms`, times.map(Math.round));
    expect(median(times)).toBeLessThan(100);
  });

  it("leaves the clipboard as it was on Chrome's new tab page, whose URL means nothing to paste", async () => {
    const page = await show("chrome://newtab/");
    setClipboard("before");

    await chrome.press("alt+shift+y", { wait: 500 });

    expect(clipboard()).toBe("before");
    await page.close();
  });

  it("says Link copied in the side panel when it is open", async () => {
    await show("about:blank#panel-open");
    await chrome.press("ctrl+shift+y", { wait: 800 });

    await chrome.press("alt+shift+y");

    const messenger = chrome.context.pages().find((page) => page.url().endsWith("/options.html"))!;
    let text = "";
    for (let tries = 0; tries < 60 && !text.includes("Link copied"); tries++) {
      text = await messenger.evaluate(() =>
        (chrome as unknown as { extension: { getViews(): Window[] } }).extension
          .getViews()
          .filter((view) => view.location.pathname === "/sidepanel.html")
          .map((view) => view.document.body.innerText)
          .join("\n"),
      );
      await sleep(50);
    }
    expect(text).toContain("Link copied");
    expect(clipboard()).toBe("about:blank#panel-open");
  });
});
