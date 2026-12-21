import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import type { SpaceColor, Tab } from "../../src/core/adapter";
import { FakeAdapter } from "./fake-browser";
import { pinnedStarted } from "./pinned-started";

// The user's moves in Chrome's tab strip (ARC-150, docs/design/chrome.md
// choices 1 to 3): a click on another Space's chip switches to that Space; a
// group renamed or recoloured renames or recolours its Space and the Space's
// folder; a bound tab dragged into another Space's group loses its binding,
// and its entry shows as closed. The adapter reports each move; Firefox has
// none of them.

type Opened = (containerId: string) => void;
type Changed = (containerId: string, changes: { name?: string; color?: SpaceColor }) => void;

/** A fake browser whose containers report the user's moves, as Chrome's tab strip does. */
function withStrip(adapter = new FakeAdapter()) {
  const strip: { opened?: Opened; changed?: Changed; moved?: (tab: Tab) => void } = {};
  Object.assign(adapter.containers, {
    onOpened: (listener: Opened) => (strip.opened = listener),
    onChanged: (listener: Changed) => (strip.changed = listener),
  });
  Object.assign(adapter.tabs, { onContainerChanged: (listener: (tab: Tab) => void) => (strip.moved = listener) });
  return { adapter, strip };
}

async function twoSpaces() {
  const { adapter, strip } = withStrip();
  const core = await startCore(adapter);
  const personal = core.spaces.active()!;
  const work = await core.spaces.create({ name: "Work", color: "green" });
  return { adapter, strip, core, personal, work };
}

describe("a click on another Space's chip", () => {
  it("switches to that Space", async () => {
    const { strip, core, work } = await twoSpaces();

    strip.opened!(work.containerId);

    await expect.poll(() => core.spaces.active()?.id).toBe(work.id);
  });

  it("does nothing for the active Space's own group, or a group no Space owns", async () => {
    const { strip, core, personal } = await twoSpaces();

    strip.opened!(personal.containerId);
    strip.opened!("chrome-group:7");
    await new Promise((done) => setTimeout(done, 10));

    expect(core.spaces.active()?.id).toBe(personal.id);
  });
});

describe("a group renamed or recoloured in the tab strip", () => {
  it("renames the Space and its folder", async () => {
    const { adapter, strip, core, work } = await twoSpaces();

    strip.changed!(work.containerId, { name: "Office" });

    await expect.poll(() => core.spaces.list().find((s) => s.id === work.id)?.name).toBe("Office");
    expect(adapter.browser.nodes.get(work.folderId)?.title).toBe("Office");
  });

  it("recolours the Space, grey included", async () => {
    const { strip, core, work } = await twoSpaces();

    strip.changed!(work.containerId, { color: "toolbar" });

    await expect.poll(() => core.spaces.list().find((s) => s.id === work.id)?.color).toBe("toolbar");
  });

  it("leaves a Space whose name and colour are the group's as it is", async () => {
    const { adapter, strip, core, work } = await twoSpaces();
    const renamed: string[] = [];
    const renameFolder = adapter.bookmarks.renameFolder.bind(adapter.bookmarks);
    adapter.bookmarks.renameFolder = async (id, name) => {
      renamed.push(name);
      await renameFolder(id, name);
    };

    strip.changed!(work.containerId, { name: "Work", color: "green" });
    await new Promise((done) => setTimeout(done, 10));

    expect(renamed).toEqual([]);
    expect(core.spaces.list().find((s) => s.id === work.id)).toMatchObject({ name: "Work", color: "green" });
  });

  it("takes no empty name", async () => {
    const { strip, core, work } = await twoSpaces();

    strip.changed!(work.containerId, { name: "  " });
    await new Promise((done) => setTimeout(done, 10));

    expect(core.spaces.list().find((s) => s.id === work.id)?.name).toBe("Work");
  });
});

describe("a bound tab dragged into another group", () => {
  it("loses its binding, and its entry shows as closed", async () => {
    const { adapter, strip } = withStrip();
    const { pinned, browser, add, spaces } = await pinnedStarted(adapter);
    const other = await spaces.create({ name: "Other", color: "red" });
    const docs = add("Docs", "https://docs.example/");
    await pinned.open(docs);
    const [tabId] = browser.tabs.open.keys();
    const tab = browser.tabs.open.get(tabId!)!;

    strip.moved!({ ...tab, containerId: other.containerId });

    await expect
      .poll(async () => (await pinned.tree())?.children.find((node) => node.id === docs))
      .toMatchObject({ open: false });
    expect(browser.children(spaces.active()!.folderId)).toEqual([expect.objectContaining({ id: docs, title: "Docs" })]);
  });

  it("stays bound when the report names its own Space's container", async () => {
    const { adapter, strip } = withStrip();
    const { pinned, browser, add } = await pinnedStarted(adapter);
    const docs = add("Docs", "https://docs.example/");
    await pinned.open(docs);
    const [tabId] = browser.tabs.open.keys();

    strip.moved!(browser.tabs.open.get(tabId!)!);
    await new Promise((done) => setTimeout(done, 10));

    expect((await pinned.tree())?.children.find((node) => node.id === docs)).toMatchObject({ open: true });
  });
});
