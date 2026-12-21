// The names the overlay's three parts share (ARC-94): the script the adapter
// injects into the page, the bar page in its iframe, and the adapter.

/** The overlay's script in the build, which the adapter injects into the page. */
export const OVERLAY_SCRIPT = "/content-scripts/command-bar-overlay.js";

/** The bar page in the overlay's iframe; the manifest lets web pages load it. */
export const OVERLAY_PAGE = "/overlay.html";

/** The id of the element the overlay puts into the page. */
export const OVERLAY_HOST = "browse-like-with-arc-command-bar";

/** The bar page asks the overlay's script in its tab to close it. */
export type CloseOverlayMessage = { type: "closeCommandBarOverlay" };

export function isCloseOverlayMessage(message: unknown): message is CloseOverlayMessage {
  return typeof message === "object" && message !== null && (message as { type?: unknown }).type === "closeCommandBarOverlay";
}
