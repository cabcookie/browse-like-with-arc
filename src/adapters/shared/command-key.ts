// The script that takes the extension's keys in every web page. While the
// flag "command-bar" is on, it takes the command bar's keys (ARC-94, choice
// 28): ⌘L (Ctrl+L on Windows and Linux) and the command bar's own key, ⌘⇧L
// unless the user set another. Always, it takes the keys of the other
// commands, Copy URL and the Space keys, as the user set them (ARC-123), so
// that they work while a field in the page has the keyboard, which on macOS
// takes them first or types a character. The core stores the keys for it. It
// cancels the key before the page and Firefox see it, so Firefox fires no
// command, and tells the background script, which shows the command bar over
// the page or runs the command. It listens in the extension's isolated
// world, so the page cannot see it, and reads nothing from the page. The core
// registers it at every start; in Firefox's address bar, its own pages and
// the sidebar, no page has the key: ⌘L stays Firefox's, and the other keys
// fire their commands.

import {
  COMMAND_BAR_KEY,
  isCommandKey,
  matchesShortcut,
  type CommandKeyMessage,
  type StoredCommandBarKey,
} from "../../core/command-bar/command-key";
import { PAGE_KEYS, pageKeyCommand, type PageCommandMessage, type StoredPageKeys } from "../../core/page-keys";
import { webExtension } from "./browser";

const shortcutOf = (value: unknown): string | undefined =>
  typeof value === "object" && value !== null ? (value as Partial<StoredCommandBarKey>).shortcut : undefined;

/**
 * Answers whether a key is one of the command bar's: ⌘L, or its own key as
 * stored now, followed as the user changes it.
 */
export function commandBarKeys(): (event: KeyboardEvent) => boolean {
  const mac = /Mac/i.test(navigator.platform);
  let shortcut: string | undefined;
  webExtension.storage.local.get(COMMAND_BAR_KEY).then(
    (stored) => (shortcut = shortcutOf(stored[COMMAND_BAR_KEY])),
    () => undefined,
  );
  webExtension.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && COMMAND_BAR_KEY in changes) shortcut = shortcutOf(changes[COMMAND_BAR_KEY]?.newValue);
  });
  return (event) => isCommandKey(event, mac) || matchesShortcut(event, shortcut, mac);
}

/** The keys the core stored for pages, followed as they change; undefined until they are read. */
function pageKeys(): () => StoredPageKeys | undefined {
  let keys: StoredPageKeys | undefined;
  webExtension.storage.local.get(PAGE_KEYS).then(
    (stored) => (keys = stored[PAGE_KEYS] as StoredPageKeys | undefined),
    () => undefined,
  );
  webExtension.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && PAGE_KEYS in changes) keys = changes[PAGE_KEYS]?.newValue as StoredPageKeys | undefined;
  });
  return () => keys;
}

/** Listens in the capture phase of the window, before the page's own handlers. */
export function watchCommandKey(): void {
  const mac = /Mac/i.test(navigator.platform);
  const isBarKey = commandBarKeys();
  const keys = pageKeys();
  window.addEventListener(
    "keydown",
    (event) => {
      if (!event.isTrusted) return;
      const barKey = keys()?.commandBar === true && isBarKey(event);
      const command = barKey ? undefined : pageKeyCommand(event, keys(), mac);
      if (!barKey && command === undefined) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const message: CommandKeyMessage | PageCommandMessage = barKey ? { type: "commandKey" } : { type: "pageCommand", command: command! };
      webExtension.runtime.sendMessage(message).catch(() => undefined);
    },
    true,
  );
}
