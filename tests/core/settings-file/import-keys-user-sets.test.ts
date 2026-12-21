import { describe, expect, it, vi } from "vitest";
import { startCore } from "../../../src/core/core";
import { FakeAdapter } from "../fake-browser";

// A settings import where only the user can set keys (ARC-147,
// docs/design/chrome.md "Adapter plan", item 3): Chrome has no
// commands.update, so the import leaves every key as it is and its report
// names the keys the file has that differ, for the user to bind on the
// browser's own page. A browser that sets keys (Firefox) imports them as
// before (import-settings.test.ts).

/** A fake browser whose keys only the user sets, on Chrome's shortcut page. */
function userSetsKeys() {
  const adapter = new FakeAdapter();
  const setShortcut = vi.spyOn(adapter.commands, "setShortcut");
  Object.assign(adapter.commands, { shortcutsPage: "chrome://extensions/shortcuts" });
  const shortcuts = adapter.commands.shortcuts.bind(adapter.commands);
  vi.spyOn(adapter.commands, "shortcuts").mockImplementation(async () =>
    (await shortcuts()).map((command) => ({ ...command, description: `Description of ${command.name}` })),
  );
  return { adapter, setShortcut };
}

async function exported(adapter: FakeAdapter, changes: Record<string, unknown>): Promise<string> {
  const { text } = (await adapter.send({ type: "exportSettings" })) as { text: string };
  return JSON.stringify({ ...JSON.parse(text), ...changes });
}

describe("importing the keys where only the user sets them", () => {
  it("sets no key, and names each key of the file that differs, with the page to bind it on", async () => {
    const { adapter, setShortcut } = userSetsKeys();
    await startCore(adapter);
    const text = await exported(adapter, {
      shortcuts: { "switch-space-1": "Ctrl+1", "switch-space-2": "Alt+2", "open-command-bar": "" },
    });

    const result = await adapter.send({ type: "importSettings", text });

    expect(setShortcut).not.toHaveBeenCalled();
    expect(adapter.browser.shortcuts.get("switch-space-2")!.shortcut).toBe("Ctrl+2");
    expect(result).toMatchObject({
      outcome: "imported",
      shortcutsPage: "chrome://extensions/shortcuts",
      keysToBind: [
        { description: "Description of switch-space-2", shortcut: "Alt+2" },
        { description: "Description of open-command-bar", shortcut: "" },
      ],
    });
  });

  it("names no key when the file's keys are the ones set", async () => {
    const { adapter } = userSetsKeys();
    await startCore(adapter);
    const text = await exported(adapter, { shortcuts: { "switch-space-1": "Ctrl+1" } });

    const result = await adapter.send({ type: "importSettings", text });

    expect(result).toMatchObject({ outcome: "imported", keysToBind: [] });
  });

  it("still imports the Spaces and the settings", async () => {
    const { adapter } = userSetsKeys();
    await startCore(adapter);
    const text = await exported(adapter, { settings: { adoptTabs: false }, shortcuts: { "switch-space-2": "Alt+2" } });

    await adapter.send({ type: "importSettings", text });

    await expect(adapter.send({ type: "adoptionSetting" })).resolves.toEqual({ on: false });
  });
});

describe("importing the keys where the extension sets them", () => {
  it("reports no keys to bind", async () => {
    const adapter = new FakeAdapter();
    await startCore(adapter);
    const text = await exported(adapter, { shortcuts: { "switch-space-2": "Alt+2" } });

    const result = await adapter.send({ type: "importSettings", text });

    expect(result).not.toHaveProperty("keysToBind");
    expect(result).not.toHaveProperty("shortcutsPage");
  });
});
