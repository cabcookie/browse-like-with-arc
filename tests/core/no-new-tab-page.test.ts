import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import type { NewTab } from "../../src/core/tabs/adapter";
import { FakeAdapter } from "./fake-browser";

// ARC-151, docs/design/chrome.md choice 5: Chrome keeps its own new tab page,
// so the adapter has no page of the extension's. The sidebar's New tab row
// then opens the browser's own page while the command bar is on too.

/** A core with the command bar on, in a browser whose extension has no new tab page, and the new tabs the core opens. */
async function started() {
  const adapter = new FakeAdapter();
  adapter.browser.commandBar.hasNewTabPage = false;
  const core = await startCore(adapter);
  await adapter.send({ type: "setExperimental", on: true });
  const asked: NewTab[] = [];
  const create = adapter.tabList.create.bind(adapter.tabList);
  adapter.tabList.create = (details) => {
    asked.push(details);
    return create(details);
  };
  return { adapter, asked, work: core.spaces.active()! };
}

describe("a browser where the extension has no new tab page", () => {
  it("opens the browser's own new tab page from the sidebar's New tab row while the command bar is on", async () => {
    const { adapter, asked, work } = await started();

    await adapter.send({ type: "openTemporaryTab" });

    expect(asked).toEqual([{ containerId: work.containerId, active: true }]);
  });
});
