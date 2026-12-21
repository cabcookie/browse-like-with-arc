// The list in the setup step "Bind your keys" (ARC-149, docs/design/chrome.md
// "What the user binds" and step 4): each command the core lists, by the
// description Chrome's shortcut page shows, with the keys to give it on the
// user's system, and whether it has a key yet.

import type { SetupKey } from "../../core/setup-keys";

export type KeySystem = "mac" | "windows" | "linux";

export const KEY_WORDS = {
  button: "Open Chrome's shortcut page",
  set: "Done",
  unset: "Not set yet",
} as const;

/** The system the keys are for, from the page's platform. */
export function keySystem(platform: string): KeySystem {
  if (/Mac/i.test(platform)) return "mac";
  return /Win/i.test(platform) ? "windows" : "linux";
}

interface KeyWords {
  description: string;
  keys: Record<KeySystem, string>;
}

/** The Space keys are Firefox's on each system (ARC-15). */
const spaceKey = (n: number): KeyWords => ({
  description: `Switch to Space ${n}`,
  keys: { mac: `⌃${n} (Control)`, windows: `Alt+${n}`, linux: `Ctrl+${n}` },
});

const WORDS: Record<string, KeyWords> = {
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`switch-space-${i + 1}`, spaceKey(i + 1)])),
  "copy-url": {
    description: "Copy the current URL",
    keys: { mac: "⌥⇧Y, or ⌥⇧C as in Firefox", windows: "Alt+Shift+Y, or Alt+Shift+C", linux: "Alt+Shift+Y, or Alt+Shift+C" },
  },
  "open-side-panel": {
    description: "Open the sidebar",
    keys: { mac: "⌘⇧Y", windows: "Ctrl+Shift+Y", linux: "Ctrl+Shift+Y" },
  },
  "open-command-bar": {
    description: "Open the command bar",
    keys: { mac: "⌘L", windows: "Ctrl+L", linux: "Ctrl+L" },
  },
};

export interface KeyRow {
  name: string;
  description: string;
  keys: string;
  state: (typeof KEY_WORDS)["set" | "unset"];
}

/** The rows the step shows for the core's list; a command without words is left out. */
export const keyRows = (keys: SetupKey[], system: KeySystem): KeyRow[] =>
  keys.flatMap(({ name, set }) => {
    const words = WORDS[name];
    return words
      ? [{ name, description: words.description, keys: words.keys[system], state: set ? KEY_WORDS.set : KEY_WORDS.unset }]
      : [];
  });
