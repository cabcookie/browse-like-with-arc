// The Space keys while a web page has the keyboard (ARC-123). A field in the
// page gets a key before Firefox does, so Firefox never fires the extension's
// command: on macOS a field takes Control+1…9, and Option with a letter or
// digit types a character there; a page can also swallow a key. The script in
// every web page (ARC-94) therefore takes the Space keys, as the user set
// them, cancels them before the field gets them, and asks the core to switch
// the Space. It takes the command bar's keys only while the command bar is on.
// Copy URL's key stays Firefox's command: a page cannot write the clipboard
// after the key in Firefox ESR 140, and the permission that would let the
// background script do it waits for the owner (ARC-127). The core keeps what
// the script needs in one storage.local key.

import type { CommandAdapter, StorageAdapter } from "./adapter";
import type { CommandBarAdapter } from "./command-bar/adapter";
import { type CommandKeyPress, matchesShortcut } from "./command-bar/command-key";
import { COMMAND_BAR_COMMAND } from "./command-bar/popup";
import { COPY_URL_COMMAND } from "./copy-url/copy-url";
import { COMMAND_BAR_FEATURE } from "./experimental/features";
import type { ExperimentalFlags } from "./experimental/flags";
import { ofType } from "./messages";

/** The storage.local key that holds the keys the script in pages takes. */
export const PAGE_KEYS = "pageKeys";

/** What PAGE_KEYS holds. */
export interface StoredPageKeys {
  version: 1;
  /** Whether the script takes the command bar's keys: while the command bar is on. */
  commandBar: boolean;
  /** Each Space key as the browser names it, by the command's name; a command without a key is left out. */
  commands: Record<string, string>;
}

/** The command whose key was pressed, or undefined for every other key and before the keys are known. */
export function pageKeyCommand(press: CommandKeyPress, keys: StoredPageKeys | undefined, mac: boolean): string | undefined {
  if (!keys) return undefined;
  return Object.keys(keys.commands).find((name) => matchesShortcut(press, keys.commands[name], mac));
}

/** The script in a page tells the core that the user pressed a command's key there. */
export type PageCommandMessage = { type: "pageCommand"; command: string };

export function isPageCommandMessage(message: unknown): message is PageCommandMessage {
  return ofType(message, "pageCommand") && typeof (message as { command?: unknown }).command === "string";
}

/** The commands the script never takes as page commands: they have paths of their own. */
const OWN_PATHS = new Set([COMMAND_BAR_COMMAND, COPY_URL_COMMAND]);

/**
 * Keeps the keys the script in pages takes in storage.local, now and whenever
 * the user changes a key or turns the command bar on or off. Resolves once
 * they are stored the first time.
 */
export function followPageKeys(commands: CommandAdapter, flags: ExperimentalFlags, storage: StorageAdapter): Promise<void> {
  const update = async () => {
    const shortcuts = await commands.shortcuts();
    const stored: StoredPageKeys = {
      version: 1,
      commandBar: flags.isOn(COMMAND_BAR_FEATURE),
      commands: Object.fromEntries(
        shortcuts
          .filter(({ name, shortcut }) => !OWN_PATHS.has(name) && shortcut !== "")
          .map(({ name, shortcut }) => [name, shortcut]),
      ),
    };
    await storage.set(PAGE_KEYS, stored);
  };
  const run = () =>
    update().catch((error: unknown) => {
      console.error("Browse-like-with-Arc: the keys for web pages could not be stored", error);
    });
  commands.onShortcutChange(() => void run());
  flags.onChange(() => void run());
  return run();
}

/** Runs the script that takes the keys in every web page, whether the command bar is on or off. */
export async function watchPageKeys(adapter: CommandBarAdapter): Promise<void> {
  await adapter.watchCommandKey(true).catch((error: unknown) => {
    console.error("Browse-like-with-Arc: the keys could not be watched in pages", error);
  });
}
