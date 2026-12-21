// The extension's pages in Chrome (ARC-149): the shared ones, and Chrome's
// shortcut page, which the setup step "Bind your keys" opens. Only
// tabs.create opens a chrome:// page from an extension (spike §4).

import { webExtension } from "../shared/browser";
import { SharedPages } from "../shared/pages";

export const SHORTCUTS_PAGE = "chrome://extensions/shortcuts";

export class ChromePages extends SharedPages {
  async openShortcutsPage(): Promise<void> {
    await webExtension.tabs.create({ url: SHORTCUTS_PAGE, active: true });
  }
}
