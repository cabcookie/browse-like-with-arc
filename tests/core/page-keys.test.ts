import { describe, expect, it } from "vitest";
import { startCore } from "../../src/core/core";
import { PAGE_KEYS, pageKeyCommand, type StoredPageKeys } from "../../src/core/page-keys";
import { FakeAdapter } from "./fake-browser";

// The Space keys while a web page has the keyboard (ARC-123): a field in the
// page gets a key before Firefox, so Firefox never fires the command; on
// macOS, Option with a letter or digit even types a character there. The
// script in every web page takes the Space keys first, as the user set them,
// and the core switches the Space. Copy URL's key stays Firefox's command
// until the owner decides how the extension may write the clipboard (ARC-127).

const settled = () => new Promise((done) => setTimeout(done, 0));

const press = (
  key: string,
  code: string,
  held: { meta?: boolean; ctrl?: boolean; shift?: boolean; alt?: boolean } = {},
) => ({
  key,
  code,
  metaKey: held.meta ?? false,
  ctrlKey: held.ctrl ?? false,
  shiftKey: held.shift ?? false,
  altKey: held.alt ?? false,
});

const KEYS: StoredPageKeys = {
  version: 1,
  commandBar: false,
  commands: { "switch-space-1": "MacCtrl+1", "switch-space-2": "MacCtrl+2", "switch-space-3": "Alt+Shift+3" },
};

describe("which command a key in a web page is", () => {
  it("is a Space key for its key, by place", () => {
    expect(pageKeyCommand(press("2", "Digit2", { ctrl: true }), KEYS, true)).toBe("switch-space-2");
  });

  it("is a Space key the user set with Option on a Mac, though the key types a character", () => {
    expect(pageKeyCommand(press("‹", "Digit3", { alt: true, shift: true }), KEYS, true)).toBe("switch-space-3");
  });

  it("follows the key the user set", () => {
    const keys = { ...KEYS, commands: { "switch-space-1": "Alt+Shift+K" } };

    expect(pageKeyCommand(press("1", "Digit1", { ctrl: true }), keys, true)).toBeUndefined();
    expect(pageKeyCommand(press("˚", "KeyK", { alt: true, shift: true }), keys, true)).toBe("switch-space-1");
  });

  it("is none for the keys a field needs: ⌘C, ⌘V, ⌘Z, arrows, Option+arrows, plain letters and digits", () => {
    for (const key of [
      press("c", "KeyC", { meta: true }),
      press("v", "KeyV", { meta: true }),
      press("z", "KeyZ", { meta: true }),
      press("ArrowLeft", "ArrowLeft"),
      press("ArrowLeft", "ArrowLeft", { alt: true }),
      press("c", "KeyC"),
      press("1", "Digit1"),
    ]) {
      expect(pageKeyCommand(key, KEYS, true)).toBeUndefined();
    }
  });

  it("is none before the keys are known", () => {
    expect(pageKeyCommand(press("1", "Digit1", { ctrl: true }), undefined, true)).toBeUndefined();
  });
});

async function started({ experimental = false } = {}) {
  const adapter = new FakeAdapter();
  const core = await startCore(adapter);
  if (experimental) await adapter.send({ type: "setExperimental", on: true });
  await settled();
  return { adapter, core, browser: adapter.browser };
}

const stored = (adapter: FakeAdapter) => adapter.browser.storage.get(PAGE_KEYS) as StoredPageKeys | undefined;

describe("the keys the script in pages takes", () => {
  it("are the Space keys, as the user set them, without Copy URL's and the command bar's", async () => {
    const { adapter } = await started();

    expect(stored(adapter)).toEqual({
      version: 1,
      commandBar: false,
      commands: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`switch-space-${i + 1}`, `Ctrl+${i + 1}`])),
    });
  });

  it("follow a key the user changes or removes", async () => {
    const { adapter, browser } = await started();

    browser.changeShortcut("switch-space-3", "Alt+Shift+3");
    browser.changeShortcut("switch-space-9", "");
    await settled();

    expect(stored(adapter)?.commands["switch-space-3"]).toBe("Alt+Shift+3");
    expect(stored(adapter)?.commands).not.toHaveProperty("switch-space-9");
  });

  it("include the command bar's keys while the command bar is on, and only then", async () => {
    const { adapter } = await started({ experimental: true });
    expect(stored(adapter)?.commandBar).toBe(true);

    await adapter.send({ type: "setExperimental", on: false });
    await settled();

    expect(stored(adapter)?.commandBar).toBe(false);
  });
});

describe("a Space key that the script took in a web page", () => {
  it("switches to the Space at the key's position", async () => {
    const { browser, core } = await started();
    const home = await core.spaces.create({ name: "Home", color: "green" });

    await browser.pressCommandInPage("switch-space-2", 7);

    expect(core.spaces.active()?.id).toBe(home.id);
  });

  it("runs no other command: Copy URL's key and the command bar's keys take their own paths", async () => {
    const { browser } = await started({ experimental: true });
    browser.focusedTab = { url: "https://example.com/notes", private: false };
    browser.clipboard = "copied before";

    await browser.pressCommandInPage("copy-url", 7);
    await browser.pressCommandInPage("open-command-bar", 7);

    expect(browser.clipboard).toBe("copied before");
    expect(browser.commandBar.popupsOpened).toBe(0);
    expect(browser.commandBar.overlays).toEqual([]);
  });
});
