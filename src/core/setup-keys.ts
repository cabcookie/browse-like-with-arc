// The setup step "Bind your keys" in Chrome (ARC-149, docs/design/chrome.md
// "What the user binds"): Chrome lets an extension suggest only a few keys,
// so the step lists the commands the user is to bind on Chrome's shortcut
// page, each with whether it has a key yet. The Space keys are always listed;
// Copy URL and Open the sidebar only while they have no key, since Chrome
// usually assigns their suggested keys; the command bar only while the
// experimental features are on.

import type { CommandAdapter } from "./adapter";
import { COPY_URL_COMMAND } from "./copy-url/copy-url";
import { COMMAND_BAR_COMMAND } from "./command-bar/popup";
import { ofType } from "./messages";
import { SPACE_KEY_COUNT, spaceKeyCommand } from "./spaces/keys";

/** Asks which commands the step lists; the answer is a list of SetupKey. */
export type SetupKeysRequest = { type: "setupKeys" };

/** Asks the core to open the browser's shortcut page, where the browser has one. */
export type OpenShortcutsPageRequest = { type: "openShortcutsPage" };

export interface SetupKey {
  name: string;
  /** Whether the command has a key now. */
  set: boolean;
}

/** Chrome's command for the side panel's key (wxt.config.ts). */
const SIDE_PANEL_COMMAND = "open-side-panel";

export const isSetupKeysRequest = (message: unknown): message is SetupKeysRequest => ofType(message, "setupKeys");

export const isOpenShortcutsPageRequest = (message: unknown): message is OpenShortcutsPageRequest =>
  ofType(message, "openShortcutsPage");

export async function setupKeys(commands: CommandAdapter, commandBarOn: boolean): Promise<SetupKey[]> {
  const keys = new Map((await commands.shortcuts()).map((command) => [command.name, command.shortcut !== ""]));
  const listed = (name: string, when: (set: boolean) => boolean): SetupKey[] => {
    const set = keys.get(name);
    return set !== undefined && when(set) ? [{ name, set }] : [];
  };
  return [
    ...Array.from({ length: SPACE_KEY_COUNT }, (_, i) => listed(spaceKeyCommand(i + 1), () => true)).flat(),
    ...listed(COPY_URL_COMMAND, (set) => !set),
    ...listed(SIDE_PANEL_COMMAND, (set) => !set),
    ...listed(COMMAND_BAR_COMMAND, () => commandBarOn),
  ];
}
