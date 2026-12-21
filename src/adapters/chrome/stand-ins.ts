// What the core calls at its start that Chrome has no API for (ARC-138):
// containers, hidden tabs and changed keys. They let the core start; Spaces
// as tab groups (docs/design/chrome.md, "Adapter plan") replace them.

import type { ContainerAdapter } from "../../core/adapter";
import { FirefoxCommandBar } from "../firefox/command-bar";
import { FirefoxCommands } from "../firefox/commands";
import { FirefoxTabVisibility } from "../firefox/tab-visibility";

/** The prefix of a Space's id in Chrome, which has no containers. */
const SPACE_ID = "space:";

/** Gives each Space an id of its own; a tab group will carry it. */
export class ChromeSpaceIds implements ContainerAdapter {
  async create(): Promise<string> {
    return `${SPACE_ID}${crypto.randomUUID()}`;
  }

  async update(): Promise<void> {}

  async remove(): Promise<void> {}

  async exists(id: string): Promise<boolean> {
    return id.startsWith(SPACE_ID);
  }
}

/** Chrome has no tabs.hide and tabs.show: every tab stays shown. */
export class ChromeTabVisibility extends FirefoxTabVisibility {
  override async hide(): Promise<void> {}

  override async show(): Promise<void> {}
}

/** Chrome has no commands.onChanged: a changed key is not heard. */
export class ChromeCommands extends FirefoxCommands {
  override onShortcutChange(): void {}
}

/** Chrome has no commands.onChanged: a changed key is not heard. */
export class ChromeCommandBar extends FirefoxCommandBar {
  override onShortcutChange(): void {}
}
