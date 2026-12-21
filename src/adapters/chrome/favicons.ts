// Favicons as data: images in Chrome (ARC-146, spike §5): Chrome hands a
// tab's favicon on as the icon's own address on the web, which the side panel
// does not load (principles 2 and 3) and the core does not keep (ARC-68).
// Chrome's `_favicon` (permission `favicon`) gives the extension the icon it
// already has for a page, so the adapter turns each tab's favicon into a
// small data: image without a request to the web. For a page it has no icon
// for, Chrome gives its default globe: the adapter leaves such a tab without a
// favicon, so the side panel shows the letter, as for any tab without one.

import { chromeApi } from "./chrome";

/** The side, in px, of the icons asked of `_favicon`: as the core keeps them (FAVICON_SIZE). */
const SIZE = 32;
/** A page Chrome never saw, whose icon is Chrome's default globe. */
const NO_ICON_PAGE = "https://no-icon.invalid/";
/** The most pages whose icons are remembered; the oldest goes first. */
const REMEMBERED = 200;

export class ChromeFavicons {
  private readonly icons = new Map<string, Promise<string | undefined>>();
  private globe: Promise<string | undefined> | undefined;

  /**
   * The tab's favicon as a data: image: as it is when it is one, else the icon
   * Chrome has for the page; undefined when the tab shows none or Chrome has
   * only its globe.
   */
  async dataImage(pageUrl: string | undefined, favIconUrl: string | undefined): Promise<string | undefined> {
    if (!favIconUrl) return undefined;
    if (favIconUrl.startsWith("data:image/")) return favIconUrl;
    if (!pageUrl) return undefined;
    // The tab's favicon address is in the key, so a page whose icon changed is read again.
    const key = `${favIconUrl} ${pageUrl}`;
    let icon = this.icons.get(key);
    if (!icon) {
      icon = this.iconOf(pageUrl);
      this.icons.set(key, icon);
      if (this.icons.size > REMEMBERED) this.icons.delete(this.icons.keys().next().value!);
    }
    const [found, globe] = await Promise.all([icon, (this.globe ??= this.iconOf(NO_ICON_PAGE))]);
    if (found === globe) {
      // Chrome may not have stored the page's icon yet: ask again next time.
      this.icons.delete(key);
      return undefined;
    }
    return found;
  }

  private async iconOf(pageUrl: string): Promise<string | undefined> {
    try {
      const address = `${chromeApi.runtime.getURL("/_favicon/")}?pageUrl=${encodeURIComponent(pageUrl)}&size=${SIZE}`;
      const response = await fetch(address);
      if (!response.ok) return undefined;
      return await dataUrl(await response.blob());
    } catch {
      return undefined;
    }
  }
}

async function dataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}
