import { beforeEach, describe, expect, it, vi } from "vitest";
import { nameInPage, restoreInPage } from "../../src/adapters/shared/page-title";

// The Firefox adapter's tab titles (ARC-76), with the `browser` object
// replaced by a mock: the page script runs in the bound tab's top page only,
// with the entry's name as its one argument.
const browser = vi.hoisted(() => ({
  scripting: { executeScript: vi.fn() },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { FirefoxAdapter } = await import("../../src/adapters/firefox/adapter");

beforeEach(() => vi.resetAllMocks());

describe("the Firefox adapter's tab titles", () => {
  it("runs the page script with the entry's name in the tab", async () => {
    browser.scripting.executeScript.mockResolvedValue([{ result: undefined }]);

    await new FirefoxAdapter().tabTitles.name(7, "ARC-76 session");

    expect(browser.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      func: nameInPage,
      args: ["ARC-76 session"],
    });
  });

  it("hands the page script the page's own title the core kept, for a page whose script's state is gone (ARC-77)", async () => {
    browser.scripting.executeScript.mockResolvedValue([{ result: undefined }]);

    await new FirefoxAdapter().tabTitles.name(7, "ARC-76 session", "Claude Code");

    expect(browser.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      func: nameInPage,
      args: ["ARC-76 session", "Claude Code"],
    });
  });

  it("gives the page its title back with the restore script", async () => {
    browser.scripting.executeScript.mockResolvedValue([{ result: undefined }]);

    await new FirefoxAdapter().tabTitles.restore(7);

    expect(browser.scripting.executeScript).toHaveBeenCalledWith({ target: { tabId: 7 }, func: restoreInPage });
  });

  it("hands the restore script the name the page shows and the kept title, for a page whose script's state is gone (ARC-77)", async () => {
    browser.scripting.executeScript.mockResolvedValue([{ result: undefined }]);

    await new FirefoxAdapter().tabTitles.restore(7, { name: "ARC-76 session", ownTitle: "Claude Code" });

    expect(browser.scripting.executeScript).toHaveBeenCalledWith({
      target: { tabId: 7 },
      func: restoreInPage,
      args: ["ARC-76 session", "Claude Code"],
    });
  });

  it("resolves where Firefox runs no script, so the tab keeps its title", async () => {
    browser.scripting.executeScript.mockRejectedValue(new Error("Missing host permission for the tab"));

    await expect(new FirefoxAdapter().tabTitles.name(7, "Blank")).resolves.toBeUndefined();
    await expect(new FirefoxAdapter().tabTitles.restore(7)).resolves.toBeUndefined();
  });
});
