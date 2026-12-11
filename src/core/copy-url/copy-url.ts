// Copying the current URL (requirement 7, ARC-38): a key writes the URL of the
// focused window's active tab to the clipboard, and the core reports it to the
// sidebar, which confirms it to the user.

import type { BrowserAdapter } from "../adapter";
import type { Report } from "../sidebar/channel";
import type { FocusedTab } from "./adapter";

/** The command's name, as the manifest declares it. */
export const COPY_URL_COMMAND = "copy-url";

/** The core's report to the sidebar that a link was copied. */
export type LinkCopiedReport = { type: "linkCopied"; url: string };

export function isLinkCopiedReport(message: unknown): message is LinkCopiedReport {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === "linkCopied" &&
    typeof (message as { url?: unknown }).url === "string"
  );
}

/**
 * Firefox's empty pages: a new tab, the home page, a blank tab. Their URLs
 * mean nothing to the user, so there is nothing to paste.
 */
const EMPTY_PAGES = new Set(["about:blank", "about:newtab", "about:home", "about:privatebrowsing"]);

/** The URL to copy from the tab, or undefined when it has none worth pasting. */
function pasteableUrl(tab: FocusedTab | undefined): string | undefined {
  if (!tab || tab.private) return undefined;
  const { url } = tab;
  return url && !EMPTY_PAGES.has(url) ? url : undefined;
}

/**
 * Writes the focused tab's URL to the clipboard, reports it to the sidebar
 * and returns the URL. Leaves the clipboard as it was, reports nothing and
 * returns undefined in a private window, for an empty page, and when no
 * window has focus. With a tab, the key was pressed in that tab's web page,
 * and the page writes the clipboard: Firefox allows the write there after
 * the key press, but not in the background script (ARC-123).
 */
export async function copyUrl(adapter: BrowserAdapter, report: Report, tabId?: number): Promise<string | undefined> {
  const url = pasteableUrl(await adapter.copyUrl.focusedTab());
  if (url === undefined) return undefined;
  await (tabId === undefined ? adapter.copyUrl.writeText(url) : adapter.copyUrl.writeTextIn(tabId, url));
  report({ type: "linkCopied", url });
  return url;
}
