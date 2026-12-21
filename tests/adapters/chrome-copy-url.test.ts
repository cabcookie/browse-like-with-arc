import { beforeEach, describe, expect, it, vi } from "vitest";

// Copy URL in the Chrome adapter (ARC-145): the URL of the last focused
// window's active tab, written through the offscreen document, opened once.
// `browser` mocks Chrome's tabs, runtime and offscreen APIs.
const browser = vi.hoisted(() => ({
  tabs: { query: vi.fn() },
  runtime: { getURL: vi.fn(), getContexts: vi.fn(), sendMessage: vi.fn() },
  offscreen: { createDocument: vi.fn() },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeCopyUrl } = await import("../../src/adapters/chrome/copy-url");

/** The offscreen documents open, by URL. */
let open: string[];

beforeEach(() => {
  vi.resetAllMocks();
  open = [];
  browser.runtime.getURL.mockImplementation((path: string) => `chrome-extension://id/${path}`);
  browser.runtime.getContexts.mockImplementation(async () => open.map((documentUrl) => ({ documentUrl })));
  browser.offscreen.createDocument.mockImplementation(async ({ url }: { url: string }) => {
    // Chrome answers after a moment, and refuses a second document.
    await new Promise((done) => setTimeout(done, 1));
    if (open.length > 0) throw new Error("Only a single offscreen document may be created.");
    open.push(`chrome-extension://id/${url}`);
  });
  browser.runtime.sendMessage.mockResolvedValue({ ok: true });
});

describe("Copy URL in Chrome (ARC-145)", () => {
  it("writes through the offscreen document, opened for the clipboard", async () => {
    await new ChromeCopyUrl().writeText("https://example.com/");

    expect(browser.offscreen.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: "offscreen.html", reasons: ["CLIPBOARD"] }),
    );
    expect(browser.runtime.sendMessage).toHaveBeenCalledWith({ type: "offscreenCopy", text: "https://example.com/" });
  });

  it("opens the document once, also for two copies at once, and keeps it for the next", async () => {
    const copy = new ChromeCopyUrl();

    await Promise.all([copy.writeText("a"), copy.writeText("b")]);
    await copy.writeText("c");

    expect(browser.offscreen.createDocument).toHaveBeenCalledTimes(1);
    expect(browser.runtime.sendMessage).toHaveBeenCalledTimes(3);
  });

  it("fails when the document did not write, so the sidebar does not say Link copied", async () => {
    browser.runtime.sendMessage.mockResolvedValue({ ok: false, error: 'execCommand("copy") returned false' });

    await expect(new ChromeCopyUrl().writeText("a")).rejects.toThrow('execCommand("copy") returned false');
  });

  it("gives the active tab's URL, and none for Chrome's new tab page", async () => {
    const copy = new ChromeCopyUrl();
    browser.tabs.query.mockResolvedValueOnce([{ url: "https://example.com/", incognito: false }]);
    browser.tabs.query.mockResolvedValueOnce([{ url: "chrome://newtab/", incognito: false }]);
    browser.tabs.query.mockResolvedValueOnce([]);

    expect(await copy.focusedTab()).toEqual({ url: "https://example.com/", private: false });
    expect(await copy.focusedTab()).toEqual({ url: undefined, private: false });
    expect(await copy.focusedTab()).toBeUndefined();
    expect(browser.tabs.query).toHaveBeenCalledWith({ active: true, lastFocusedWindow: true });
  });
});
