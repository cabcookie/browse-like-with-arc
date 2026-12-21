// Copying the current URL in Chrome (ARC-145): the active tab of the last
// focused window, and the clipboard through the offscreen document
// (offscreen-copy.ts). Chrome's new tab page counts as an empty page, as
// Firefox's does, so the key leaves the clipboard as it was there.

import type { CopyUrlAdapter, FocusedTab } from "../../core/copy-url/adapter";
import { chromeApi } from "./chrome";
import { OFFSCREEN_PAGE, type OffscreenCopyAnswer, type OffscreenCopyRequest } from "./offscreen-copy";

/** Chrome's empty pages, whose URLs mean nothing to paste. */
const EMPTY_PAGES = new Set(["chrome://newtab/", "chrome://new-tab-page/"]);

export class ChromeCopyUrl implements CopyUrlAdapter {
  /** The offscreen document being opened, so two copies at once open one. */
  private opening: Promise<void> | undefined;

  async focusedTab(): Promise<FocusedTab | undefined> {
    const [tab] = await chromeApi.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab) return undefined;
    return { url: tab.url && !EMPTY_PAGES.has(tab.url) ? tab.url : undefined, private: tab.incognito ?? false };
  }

  async writeText(text: string): Promise<void> {
    await this.offscreenDocument();
    const request: OffscreenCopyRequest = { type: "offscreenCopy", text };
    const answer = (await chromeApi.runtime.sendMessage(request)) as OffscreenCopyAnswer | undefined;
    if (!answer?.ok) throw new Error(`The offscreen document did not write the clipboard: ${answer?.error ?? "no answer"}`);
  }

  /** Opens the offscreen document unless it is open. */
  private offscreenDocument(): Promise<void> {
    this.opening ??= (async () => {
      const url = chromeApi.runtime.getURL(OFFSCREEN_PAGE);
      const open = await chromeApi.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
      if (open.some((context) => context.documentUrl === url)) return;
      await chromeApi.offscreen.createDocument({
        url: OFFSCREEN_PAGE,
        reasons: ["CLIPBOARD"],
        justification: "Writes the URL that the Copy URL key copies to the clipboard.",
      });
    })().finally(() => {
      this.opening = undefined;
    });
    return this.opening;
  }
}
