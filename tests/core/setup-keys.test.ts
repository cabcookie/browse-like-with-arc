import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import { FakeAdapter } from "./fake-browser";

// The setup step "Bind your keys" in Chrome (ARC-149, docs/design/chrome.md
// "What the user binds"): the core answers which commands the step lists and
// whether each has a key yet. The Space keys are always listed; Copy URL and
// Open the sidebar only while they have no key; the command bar only while
// the experimental features are on.

/** A fake Chrome: its commands, as the manifest declares them, with the keys set. */
function chrome(keys: Record<string, string> = {}) {
  const adapter = new FakeAdapter();
  adapter.browser.shortcuts = new Map([
    ...Array.from({ length: 9 }, (_, i) => [`switch-space-${i + 1}`, { shortcut: "", suggested: "" }] as const),
    ["copy-url", { shortcut: "Alt+Shift+Y", suggested: "Alt+Shift+Y" }],
    ["open-side-panel", { shortcut: "Ctrl+Shift+Y", suggested: "Ctrl+Shift+Y" }],
    ["open-command-bar", { shortcut: "", suggested: "" }],
  ]);
  for (const [name, shortcut] of Object.entries(keys)) adapter.browser.shortcuts.get(name)!.shortcut = shortcut;
  return adapter;
}

const spaceKeys = (set: number[] = []) =>
  Array.from({ length: 9 }, (_, i) => ({ name: `switch-space-${i + 1}`, set: set.includes(i + 1) }));

describe("the keys the setup asks the user to bind", () => {
  it("lists the nine Space keys, each with whether it has a key", async () => {
    const adapter = chrome({ "switch-space-2": "Ctrl+2" });
    await startCore(adapter);

    await expect(adapter.send({ type: "setupKeys" })).resolves.toEqual(spaceKeys([2]));
  });

  it("lists Copy URL and Open the sidebar while they have no key", async () => {
    const adapter = chrome({ "copy-url": "", "open-side-panel": "" });
    await startCore(adapter);

    await expect(adapter.send({ type: "setupKeys" })).resolves.toEqual([
      ...spaceKeys(),
      { name: "copy-url", set: false },
      { name: "open-side-panel", set: false },
    ]);
  });

  it("lists the command bar while the experimental features are on", async () => {
    const adapter = chrome();
    await startCore(adapter);
    await adapter.send({ type: "setExperimental", on: true });

    await expect(adapter.send({ type: "setupKeys" })).resolves.toEqual([
      ...spaceKeys(),
      { name: "open-command-bar", set: false },
    ]);
  });
});

describe("the button to Chrome's shortcut page", () => {
  it("asks the browser to open its shortcut page", async () => {
    const adapter = chrome();
    let opened = 0;
    Object.assign(adapter.pages, { openShortcutsPage: async () => void (opened += 1) });
    await startCore(adapter);

    await adapter.send({ type: "openShortcutsPage" });

    expect(opened).toBe(1);
  });

  it("is not answered where the browser has no such page", async () => {
    const adapter = new FakeAdapter();
    await startCore(adapter);

    expect(adapter.send({ type: "openShortcutsPage" })).toBeUndefined();
  });
});
