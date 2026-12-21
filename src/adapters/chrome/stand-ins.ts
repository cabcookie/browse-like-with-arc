// Stand-ins in the Chrome adapter (ARC-138, ARC-140): the parts the Chrome
// design's adapters (docs/design/chrome.md, "Adapter plan") replace. Some
// have no Chrome API yet: containers, hidden tabs and changed keys, enough
// for the core to start. The others borrow the Firefox adapter's parts, the
// only file in src/adapters/chrome/ that may, until their tickets replace
// them: tabs and the tab list (C4, C5), visits, Copy URL (C8), keys (C10)
// and the search in the command bar (C14).

import type { ContainerAdapter } from "../../core/adapter";
import { SharedCommandBar } from "../shared/command-bar";
import { FirefoxCommands } from "../firefox/commands";
import { FirefoxCopyUrl } from "../firefox/copy-url";
import { FirefoxSearch } from "../firefox/search";
import { FirefoxTabList } from "../firefox/tab-list";
import { FirefoxTabs } from "../firefox/tabs";
import { FirefoxTabVisibility } from "../firefox/tab-visibility";
import { FirefoxVisits } from "../firefox/visits";
import { chromeTabUpdates } from "./tab-updates";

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
export class ChromeCommandBar extends SharedCommandBar {
  onShortcutChange(): void {}
}

/** Firefox's tabs, listening to tabs.onUpdated without a filter. */
export class ChromeTabs extends FirefoxTabs {
  constructor() {
    super(chromeTabUpdates);
  }
}

/** Firefox's tab list, listening to tabs.onUpdated without a filter. */
export class ChromeTabList extends FirefoxTabList {
  constructor() {
    super(chromeTabUpdates);
  }
}

/** Firefox's visited pages, listening to tabs.onUpdated without a filter. */
export class ChromeVisits extends FirefoxVisits {
  constructor() {
    super(chromeTabUpdates);
  }
}

/** Firefox's Copy URL, until the offscreen document (C8). */
export class ChromeCopyUrl extends FirefoxCopyUrl {}

/** Firefox's search, until Chrome's (C14). */
export class ChromeSearch extends FirefoxSearch {}
