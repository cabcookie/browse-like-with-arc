// The address the command bar opens with on ⌘L and ⌘⇧L (ARC-124, choice 28):
// the page's whole address, as Firefox's address bar shows it, selected, so
// the first key typed replaces it.

/** Addresses with nothing to show: Firefox's own pages and the extension's pages, its new tab page among them. */
const NO_ADDRESS = /^(about|moz-extension):/i;

/** The address the bar shows for a page at the URL, or undefined where it opens empty. */
export function barAddress(url: string | undefined): string | undefined {
  return url && !NO_ADDRESS.test(url) ? url : undefined;
}
