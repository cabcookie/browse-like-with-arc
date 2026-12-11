// The Chrome adapter (ARC-138): the Firefox adapter, whose browser.* calls
// Chrome 158 mostly has (docs/spikes/chrome.md, §6), with the parts the core
// calls at its start replaced where Chrome differs. It makes the core start
// in Chrome; the Chrome design's adapters make it work there.

import { FirefoxAdapter } from "../firefox/adapter";
import { FirefoxTabList } from "../firefox/tab-list";
import { FirefoxTabs } from "../firefox/tabs";
import { FirefoxVisits } from "../firefox/visits";
import { ChromeBookmarks } from "./bookmarks";
import { ChromeCommandBar, ChromeCommands, ChromeSpaceIds, ChromeTabVisibility } from "./stand-ins";
import { chromeTabUpdates } from "./tab-updates";

export class ChromeAdapter extends FirefoxAdapter {
  override readonly containers = new ChromeSpaceIds();
  override readonly bookmarks = new ChromeBookmarks();
  override readonly tabs = new FirefoxTabs(chromeTabUpdates);
  override readonly tabList = new FirefoxTabList(chromeTabUpdates);
  override readonly visits = new FirefoxVisits(chromeTabUpdates);
  override readonly tabVisibility = new ChromeTabVisibility();
  override readonly commands = new ChromeCommands();
  override readonly commandBar = new ChromeCommandBar();
}
