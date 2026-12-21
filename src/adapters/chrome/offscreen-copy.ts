// Copy URL through an offscreen document (ARC-145, docs/design/chrome.md
// "Copy URL"): Chrome's service worker cannot write the clipboard (spike §6),
// so the worker opens the extension's offscreen document, reason CLIPBOARD,
// and asks it to write. The document stays open while Chrome keeps it, so
// the next copy waits for no new document.

/** The worker's request to the offscreen document. */
export type OffscreenCopyRequest = { type: "offscreenCopy"; text: string };

/** The offscreen document's answer. */
export type OffscreenCopyAnswer = { ok: true } | { ok: false; error: string };

export function isOffscreenCopyRequest(message: unknown): message is OffscreenCopyRequest {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as { type?: unknown }).type === "offscreenCopy" &&
    typeof (message as { text?: unknown }).text === "string"
  );
}

/** The offscreen document's page, in the build (src/entrypoints/offscreen/). */
export const OFFSCREEN_PAGE = "offscreen.html";
