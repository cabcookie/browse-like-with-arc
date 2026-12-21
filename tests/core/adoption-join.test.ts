import { describe, expect, it, vi } from "vitest";
import type { OpenTab } from "../../src/core/tabs/adapter";
import { adoptionStarted, settled } from "./adoption-started";
import { FakeAdapter } from "./fake-browser";
import type { FakeTabList } from "./fake-tab-list";

// Adoption where the browser can put an open tab in a Space without reopening
// it (ARC-142, docs/design/chrome.md "New tabs"): Chrome moves a tab opened
// outside every group into the active Space's group, so nothing reloads. A
// browser without the call, Firefox, reopens the tab as before
// (adoption.test.ts).

/** A fake browser whose tab list can put a tab in a container, as Chrome's tab groups can. */
function joiningAdapter({ fail = false } = {}) {
  const adapter = new FakeAdapter();
  const tabs: FakeTabList = adapter.browser.tabList;
  const joined: { tabId: number; containerId: string }[] = [];
  const join = vi.fn(async (tabId: number, containerId: string) => {
    if (fail) throw new Error("Tabs cannot be edited right now");
    joined.push({ tabId, containerId });
    const tab = tabs.open.get(tabId)!;
    tab.containerId = containerId;
    for (const listener of tabs.moved) listener({ ...tab });
  });
  Object.assign(adapter.tabList, { join });
  return { adapter, joined, join };
}

const ids = (tabs: Map<number, OpenTab>) => [...tabs.keys()];

describe("adopting a tab where the browser can move it into a Space", () => {
  it("moves the tab into the active Space, in its place, without reopening it", async () => {
    const { adapter, joined } = joiningAdapter();
    const { browser, work } = await adoptionStarted({ adapter });
    const original = browser.add("https://example.com/", undefined, "Example");
    await settled();

    expect(joined).toEqual([{ tabId: original.id, containerId: work.containerId }]);
    expect(ids(browser.open)).toEqual([original.id]);
    expect(browser.open.get(original.id)).toEqual(
      expect.objectContaining({ containerId: work.containerId, index: original.index, url: "https://example.com/" }),
    );
  });

  it.each(["", "about:blank", "chrome://newtab/", "chrome://settings/", "https://chromewebstore.google.com/"])(
    "moves a tab on %s at once, since moving loads nothing",
    async (url) => {
      const { adapter, joined } = joiningAdapter();
      const { browser, work } = await adoptionStarted({ adapter });
      const original = browser.add(url, undefined, url, 1, true);
      await settled();

      expect(joined).toEqual([{ tabId: original.id, containerId: work.containerId }]);
      expect(ids(browser.open)).toEqual([original.id]);
    },
  );

  it("moves a blank tab once, not again when its page comes", async () => {
    const { adapter, join } = joiningAdapter();
    const { browser } = await adoptionStarted({ adapter });
    const original = browser.add("about:blank", undefined);
    await settled();
    browser.update(original.id, { url: "https://example.com/" });
    await settled();

    expect(join).toHaveBeenCalledTimes(1);
  });

  it("leaves the tab where it is when adoption is off", async () => {
    const { adapter, join } = joiningAdapter();
    const { browser, adoption } = await adoptionStarted({ adapter });
    await adoption.setEnabled(false);
    const original = browser.add("chrome://newtab/", undefined);
    await settled();

    expect(join).not.toHaveBeenCalled();
    expect(browser.open.get(original.id)?.containerId).toBeUndefined();
  });

  it("leaves the tab where it is when there is no Space", async () => {
    const { adapter, join } = joiningAdapter();
    const { browser } = await adoptionStarted({ adapter, noSpace: true });
    browser.add("chrome://newtab/", undefined);
    await settled();

    expect(join).not.toHaveBeenCalled();
  });

  it("leaves a tab that is in a container already, such as a group the user made", async () => {
    const { adapter, join } = joiningAdapter();
    const { browser } = await adoptionStarted({ adapter });
    browser.add("https://example.com/", "chrome-group:7");
    await settled();

    expect(join).not.toHaveBeenCalled();
  });

  it("leaves a tab that closed before the move", async () => {
    const { adapter, join } = joiningAdapter();
    const { browser } = await adoptionStarted({
      adapter,
      before: (fake) => fake.browser.tabList.close(fake.browser.tabList.add("chrome://newtab/", undefined).id),
    });
    await settled();

    expect(join).not.toHaveBeenCalled();
    expect(ids(browser.open)).toEqual([]);
  });

  it("leaves the tab where it is when the browser refuses the move", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { adapter } = joiningAdapter({ fail: true });
    const { browser } = await adoptionStarted({ adapter });
    const original = browser.add("chrome://newtab/", undefined);
    await settled();

    expect(ids(browser.open)).toEqual([original.id]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("could not be adopted"), expect.any(Error));
    warn.mockRestore();
  });
});
