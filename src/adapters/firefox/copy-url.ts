// Copying the current URL (ARC-38): the tab the user looks at, and the
// clipboard. Firefox lets the extension write the clipboard without the
// clipboardWrite permission right after the user pressed the command's key
// (spikes/copy-url/).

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
