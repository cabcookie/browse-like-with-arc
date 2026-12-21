// The Chrome adapter (ARC-138, ARC-140): the shared parts
// (src/adapters/shared/), Chrome's own parts, and stand-ins where the Chrome
// design's adapters (docs/design/chrome.md, "Adapter plan") are still to be
// built. It makes the core start in Chrome; those adapters make it work there.

import { SharedAdapter } from "../shared/adapter";
import { ChromeBookmarks } from "./bookmarks";
import {
  ChromeCommandBar,
  ChromeCommands,
  ChromeCopyUrl,
  ChromeSearch,
  ChromeSpaceIds,
  ChromeTabList,
  ChromeTabs,
  ChromeTabVisibility,
  ChromeVisits,
} from "./stand-ins";

export class ChromeAdapter extends SharedAdapter {
  readonly containers = new ChromeSpaceIds();
  readonly bookmarks = new ChromeBookmarks();
  readonly tabs = new ChromeTabs();
  readonly tabList = new ChromeTabList();
  readonly commands = new ChromeCommands();
  readonly copyUrl = new ChromeCopyUrl();
  readonly tabVisibility = new ChromeTabVisibility();
  readonly search = new ChromeSearch();
  readonly visits = new ChromeVisits();
  readonly commandBar = new ChromeCommandBar();
}
