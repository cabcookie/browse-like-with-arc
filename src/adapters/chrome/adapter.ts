// The Chrome adapter (ARC-138, ARC-140, ARC-141, ARC-144, ARC-145): the shared
// parts (src/adapters/shared/), Spaces as tab groups, the side panel, Copy URL
// through an offscreen document, and stand-ins where the Chrome design's
// adapters (docs/design/chrome.md, "Adapter plan") are still to be built.

import { SharedAdapter } from "../shared/adapter";
import { ChromeBookmarks } from "./bookmarks";
import { ChromeCopyUrl } from "./copy-url";
import { ChromePages } from "./pages";
import { ChromeSidePanel } from "./side-panel";
import { SpaceGroups } from "./space-groups";
import { ChromeFavicons } from "./favicons";
import { ChromeCommandBar } from "./command-bar";
import { ChromeSearch } from "./search";
import { ChromeCommands } from "./stand-ins";
import { ChromeTabs } from "./tabs";
import { ChromeTabList } from "./tab-list";
import { ChromeTabVisibility } from "./tab-visibility";
import { ChromeVisits } from "./visits";

export class ChromeAdapter extends SharedAdapter {
  override readonly pages = new ChromePages();
  readonly containers = new SpaceGroups();
  readonly bookmarks = new ChromeBookmarks();
  readonly tabs = new ChromeTabs(this.containers);
  private readonly favicons = new ChromeFavicons();
  readonly tabList = new ChromeTabList(this.containers, this.favicons);
  readonly commands = new ChromeCommands();
  readonly copyUrl = new ChromeCopyUrl();
  readonly tabVisibility = new ChromeTabVisibility(this.containers);
  readonly search = new ChromeSearch();
  readonly visits = new ChromeVisits(this.containers, this.favicons);
  readonly commandBar = new ChromeCommandBar();
  /** Opens and closes the side panel on the toolbar button and its key; the core does not call it. */
  readonly sidePanel = new ChromeSidePanel();
}
