// Copying the current URL (ARC-38, ARC-123): the tab the user looks at, and the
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

  /**
   * Writes from the page whose script took the key (ARC-123): Firefox counts
   * the key press as the page's user activation, and the write runs in the
   * extension's isolated world there, which the page cannot see.
   */
  async writeTextIn(tabId: number, text: string): Promise<void> {
    const [injection] = await firefox.scripting.executeScript({
      target: { tabId },
      func: (copied: string) => navigator.clipboard.writeText(copied).then(() => true, () => false),
      args: [text],
    });
    if (injection?.result !== true) throw new Error("Firefox refused the clipboard write in the page");
  }
}
