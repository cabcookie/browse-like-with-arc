// The extension's keyboard commands in Chrome (ARC-147, docs/design/chrome.md
// "Keys"): Chrome has no commands.update and no commands.onChanged, so only
// the user sets a key, on chrome://extensions/shortcuts, and a changed key is
// not heard. Each command carries the manifest's description, the words that
// page shows, so a settings import can name the keys to bind there.

import type { CommandAdapter, CommandShortcut } from "../../core/adapter";
import { COMMAND_BAR_COMMAND } from "../../core/command-bar/popup";
import { isPageCommandMessage } from "../../core/page-keys";
import { chromeApi } from "./chrome";

/** The manifest's platform names for what runtime.getPlatformInfo() reports. */
const MANIFEST_PLATFORM: Record<string, string> = {
  mac: "mac",
  win: "windows",
  linux: "linux",
  cros: "chromeos",
  android: "android",
};

export class ChromeCommands implements CommandAdapter {
  /** The only page where a key is set. */
  readonly shortcutsPage = "chrome://extensions/shortcuts";

  /**
   * The command bar's key comes with its tab through the command bar
   * (ARC-151), so it is not a command here too, and the bar opens once.
   */
  onCommand(listener: (name: string) => Promise<void> | void): void {
    chromeApi.commands.onCommand.addListener((name) => {
      if (name === COMMAND_BAR_COMMAND) return;
      void Promise.resolve(listener(name)).catch((error: unknown) => {
        console.error(`Browse-like-with-Arc: the command ${name} failed`, error);
      });
    });
  }

  /** Hears the script in a web page that took a command's key there (ARC-123). */
  onPageCommand(listener: (name: string, tabId: number) => Promise<void> | void): void {
    chromeApi.runtime.onMessage.addListener((message, sender) => {
      if (!isPageCommandMessage(message)) return undefined;
      const id = sender.tab?.id;
      if (id === undefined) return Promise.resolve();
      return Promise.resolve(listener(message.command, id)).then(() => undefined);
    });
  }

  /** Chrome has no commands.onChanged: a changed key is not heard. */
  onShortcutChange(): void {}

  async shortcuts(): Promise<CommandShortcut[]> {
    const [commands, { os }] = await Promise.all([chromeApi.commands.getAll(), chromeApi.runtime.getPlatformInfo()]);
    const declared = chromeApi.runtime.getManifest().commands ?? {};
    const platform = MANIFEST_PLATFORM[os];
    return commands
      .filter((command) => command.name !== undefined)
      .map((command) => {
        const keys = declared[command.name!]?.suggested_key ?? {};
        const suggested = (platform && keys[platform]) ?? keys.default ?? "";
        const shortcut = command.shortcut ?? "";
        const description = command.description ?? command.name!;
        return { name: command.name!, shortcut, changed: shortcut !== suggested, description };
      });
  }

  /** Chrome lets only the user set a key; the core asks shortcutsPage first. */
  async setShortcut(name: string): Promise<void> {
    throw new Error(`Chrome lets only the user set the key of ${name}, on ${this.shortcutsPage}`);
  }
}
