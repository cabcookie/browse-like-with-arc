// The Firefox adapter: the shared parts (src/adapters/shared/) and the parts
// whose calls only Firefox has.

import { SharedAdapter } from "../shared/adapter";
import { FirefoxBookmarks } from "./bookmarks";
import { FirefoxCommandBar } from "./command-bar";
import { FirefoxCommands } from "./commands";
import { FirefoxContainers } from "./containers";
import { FirefoxCopyUrl } from "./copy-url";
import { FirefoxSearch } from "./search";
import { FirefoxTabs } from "./tabs";
import { FirefoxTabList } from "./tab-list";
import { FirefoxTabVisibility } from "./tab-visibility";
import { FirefoxVisits } from "./visits";

export class FirefoxAdapter extends SharedAdapter {
  readonly containers = new FirefoxContainers();
  readonly bookmarks = new FirefoxBookmarks();
  readonly tabs = new FirefoxTabs();
  readonly tabList = new FirefoxTabList();
  readonly commands = new FirefoxCommands();
  readonly copyUrl = new FirefoxCopyUrl();
  readonly tabVisibility = new FirefoxTabVisibility();
  readonly search = new FirefoxSearch();
  readonly visits = new FirefoxVisits();
  readonly commandBar = new FirefoxCommandBar();
}
