import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The Firefox adapter's part for copying the URL (ARC-38), with the `browser`
// object and the clipboard replaced by mocks.
const browser = vi.hoisted(() => ({
  tabs: { query: vi.fn() },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { FirefoxAdapter } = await import("../../src/adapters/firefox/adapter");

const writeText = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => vi.unstubAllGlobals());

describe("the Firefox adapter's focused tab", () => {
  it("is the active tab of the last focused window, with its URL and whether it is private", async () => {
    browser.tabs.query.mockResolvedValue([{ id: 4, url: "https://example.com/", incognito: true }]);

    await expect(new FirefoxAdapter().copyUrl.focusedTab()).resolves.toEqual({
      url: "https://example.com/",
      private: true,
    });
    expect(browser.tabs.query).toHaveBeenCalledWith({ active: true, lastFocusedWindow: true });
  });

  it("is undefined when Firefox has no focused window", async () => {
    browser.tabs.query.mockResolvedValue([]);

    await expect(new FirefoxAdapter().copyUrl.focusedTab()).resolves.toBeUndefined();
  });
});

describe("the Firefox adapter's clipboard", () => {
  it("writes plain text through the Clipboard API", async () => {
    writeText.mockResolvedValue(undefined);

    await new FirefoxAdapter().copyUrl.writeText("https://example.com/");

    expect(writeText).toHaveBeenCalledWith("https://example.com/");
  });

  it("rejects when Firefox refuses the write", async () => {
    writeText.mockRejectedValue(new DOMException("blocked", "NotAllowedError"));

    await expect(new FirefoxAdapter().copyUrl.writeText("https://example.com/")).rejects.toThrow("blocked");
  });
});
