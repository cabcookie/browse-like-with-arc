// Stand-ins in the Chrome adapter (ARC-138, ARC-140): the parts the Chrome
// design's adapters (docs/design/chrome.md, "Adapter plan") are still to
// replace. Changed keys have no Chrome API, so they are not heard. The others
// borrow the Firefox adapter's parts, the only file in src/adapters/chrome/
// that may, until their tickets replace them: Copy URL (C8) and keys (C10).

import { COMMAND_BAR_COMMAND } from "../../core/command-bar/popup";
import { FirefoxCommands } from "../firefox/commands";
import { FirefoxCopyUrl } from "../firefox/copy-url";

/**
 * Chrome has no commands.onChanged: a changed key is not heard. The command
 * bar's key comes with its tab through the command bar (ARC-151), so it is
 * not a command here too, and the bar opens once.
 */
export class ChromeCommands extends FirefoxCommands {
  override onShortcutChange(): void {}

  override onCommand(listener: (name: string) => Promise<void> | void): void {
    super.onCommand((name) => (name === COMMAND_BAR_COMMAND ? undefined : listener(name)));
  }
}

/** Firefox's Copy URL, until the offscreen document (C8). */
export class ChromeCopyUrl extends FirefoxCopyUrl {}
