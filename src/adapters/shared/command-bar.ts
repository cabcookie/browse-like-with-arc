// The command bar through the action, commands, scripting and runtime APIs
// Firefox and Chrome both have (ARC-91, ARC-94; choices 28 and 30). `action`
// and `commands` are manifest keys, not permissions; the overlay and the
// script that takes ⌘L run in pages with `scripting` and the host permission
// `<all_urls>` the manifest already has. How a changed key is heard differs,
// so each browser's adapter says (ARC-140).

import type { CommandBarAdapter, CommandTab } from "../../core/command-bar/adapter";
import { isCommandKeyMessage } from "../../core/command-bar/command-key";
import { COMMAND_BAR_COMMAND } from "../../core/command-bar/popup";
import { isCloseOverlayMessage, OVERLAY_SCRIPT } from "./command-bar-overlay-names";
import { webExtension } from "./browser";

const KEY_SCRIPT_ID = "command-key";
const KEY_SCRIPT_FILE = "content-scripts/command-key.js";

export abstract class SharedCommandBar implements CommandBarAdapter {
  abstract onShortcutChange(listener: () => void): void;

  async openPopup(): Promise<void> {
    await webExtension.action.openPopup();
  }

  async showOverlay(tabId: number): Promise<boolean> {
    try {
      const [injection] = await webExtension.scripting.executeScript({ target: { tabId }, files: [OVERLAY_SCRIPT] });
      return injection?.result === true;
    } catch {
      // Firefox keeps scripts from its own pages, the PDF viewer, reader
      // view, its restricted domains and sites the user withheld.
      return false;
    }
  }

  async watchCommandKey(on: boolean): Promise<void> {
    const registered = await webExtension.scripting.getRegisteredContentScripts({ ids: [KEY_SCRIPT_ID] });
    if (on && registered.length === 0) {
      // Not across sessions: the core registers it again at every start while the flag is on.
      await webExtension.scripting.registerContentScripts([
        { id: KEY_SCRIPT_ID, js: [KEY_SCRIPT_FILE], matches: ["<all_urls>"], runAt: "document_start", persistAcrossSessions: false },
      ]);
    } else if (!on && registered.length > 0) {
      await webExtension.scripting.unregisterContentScripts({ ids: [KEY_SCRIPT_ID] });
    }
  }

  /**
   * Hears the messages the command bar's scripts in a page send: ⌘L from the
   * script that takes it, and the overlay's bar page asking to close the
   * overlay, which it cannot do itself, since Firefox gives an extension page
   * in a web page's iframe no `tabs`: the request goes on to the overlay's
   * script in that tab.
   */
  onCommandKey(listener: (tab?: CommandTab) => Promise<void> | void): void {
    webExtension.runtime.onMessage.addListener((message, sender) => {
      const isKey = isCommandKeyMessage(message);
      if (!isKey && !isCloseOverlayMessage(message)) return undefined;
      const id = sender.tab?.id;
      if (id === undefined) return Promise.resolve();
      if (!isKey) return webExtension.tabs.sendMessage(id, message).then(() => undefined);
      return Promise.resolve(listener({ id, url: sender.tab?.url })).then(() => undefined);
    });
  }

  async shortcut(): Promise<string | undefined> {
    const command = (await webExtension.commands.getAll()).find((c) => c.name === COMMAND_BAR_COMMAND);
    // Firefox gives an empty shortcut once the user removed the key.
    return command?.shortcut || undefined;
  }

  async setTooltip(text: string): Promise<void> {
    await webExtension.action.setTitle({ title: text });
  }

  async mac(): Promise<boolean> {
    return (await webExtension.runtime.getPlatformInfo()).os === "mac";
  }

  newTabPage(): string | undefined {
    // WXT writes the newtab entrypoint as newtab.html, named in chrome_url_overrides.
    return webExtension.runtime.getURL("/newtab.html");
  }
}
