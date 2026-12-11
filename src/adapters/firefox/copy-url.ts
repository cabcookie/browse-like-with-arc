// Copying the current URL (ARC-38): the tab the user looks at, and the
// clipboard. With the clipboardWrite permission (ARC-127), Firefox lets the
// background script write the clipboard also when the key reached it as the
// page script's message, not as Firefox's command (ARC-123).

import type { CopyUrlAdapter, FocusedTab } from "../../core/copy-url/adapter";
import { firefox } from "./firefox";

export class FirefoxCopyUrl implements CopyUrlAdapter {
  async focusedTab(): Promise<FocusedTab | undefined> {
    const [tab] = await firefox.tabs.query({ active: true, lastFocusedWindow: true });
    return tab && { url: tab.url, private: tab.incognito ?? false };
  }

  async writeText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
  }
}
