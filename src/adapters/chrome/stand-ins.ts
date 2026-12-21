// Stand-ins in the Chrome adapter (ARC-138, ARC-140): the parts the Chrome
// design's adapters (docs/design/chrome.md, "Adapter plan") are still to
// replace. Changed keys have no Chrome API, so they are not heard. The others
// borrow the Firefox adapter's parts, the only file in src/adapters/chrome/
// that may, until their tickets replace them: Copy URL (C8), keys (C10) and
// the search in the command bar (C14).

import { SharedCommandBar } from "../shared/command-bar";
import { FirefoxCommands } from "../firefox/commands";
import { FirefoxCopyUrl } from "../firefox/copy-url";
import { FirefoxSearch } from "../firefox/search";

/** Chrome has no commands.onChanged: a changed key is not heard. */
export class ChromeCommands extends FirefoxCommands {
  override onShortcutChange(): void {}
}

/** Chrome has no commands.onChanged: a changed key is not heard. */
export class ChromeCommandBar extends SharedCommandBar {
  onShortcutChange(): void {}
}

/** Firefox's Copy URL, until the offscreen document (C8). */
export class ChromeCopyUrl extends FirefoxCopyUrl {}

/** Firefox's search, until Chrome's (C14). */
export class ChromeSearch extends FirefoxSearch {}
