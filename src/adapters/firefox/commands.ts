// The extension's keyboard commands (ARC-36), and their keys as the user set
// them in Manage Extension Shortcuts (ARC-114).

import type { CommandAdapter, CommandShortcut } from "../../core/adapter";
import { isPageCommandMessage } from "../../core/page-keys";
import { firefox } from "./firefox";

/** A manifest command's suggested keys, by platform. */
type SuggestedKeys = Partial<Record<"default" | "mac" | "windows" | "linux" | "chromeos" | "android", string>>;

/** The manifest's platform names for what runtime.getPlatformInfo() reports. */
const MANIFEST_PLATFORM: Record<string, keyof SuggestedKeys> = {
  mac: "mac",
  win: "windows",
  linux: "linux",
  cros: "chromeos",
  android: "android",
};

export class FirefoxCommands implements CommandAdapter {
  onCommand(listener: (name: string) => Promise<void> | void): void {
    firefox.commands.onCommand.addListener((name) => {
      void Promise.resolve(listener(name)).catch((error: unknown) => {
        console.error(`Browse-like-with-Arc: the command ${name} failed`, error);
      });
    });
  }

  /** Hears the script in a web page that took a command's key there (ARC-123). */
  onPageCommand(listener: (name: string, tabId: number) => Promise<void> | void): void {
    firefox.runtime.onMessage.addListener((message, sender) => {
      if (!isPageCommandMessage(message)) return undefined;
      const id = sender.tab?.id;
      if (id === undefined) return Promise.resolve();
      return Promise.resolve(listener(message.command, id)).then(() => undefined);
    });
  }

  onShortcutChange(listener: () => void): void {
    firefox.commands.onChanged.addListener(() => listener());
  }

  async shortcuts(): Promise<CommandShortcut[]> {
    const [commands, { os }] = await Promise.all([firefox.commands.getAll(), firefox.runtime.getPlatformInfo()]);
    const declared: Record<string, { suggested_key?: SuggestedKeys }> = firefox.runtime.getManifest().commands ?? {};
    const platform = MANIFEST_PLATFORM[os];
    return commands
      .filter((command) => command.name !== undefined)
      .map((command) => {
        const keys = declared[command.name!]?.suggested_key ?? {};
        const suggested = (platform && keys[platform]) ?? keys.default ?? "";
        const shortcut = command.shortcut ?? "";
        return { name: command.name!, shortcut, changed: shortcut !== suggested };
      });
  }

  async setShortcut(name: string, shortcut: string): Promise<void> {
    await firefox.commands.update({ name, shortcut });
  }
}
