// The offscreen document's side of Copy URL (ARC-145): it writes the text the
// worker sends to the clipboard. The document never has the focus that
// navigator.clipboard asks for ("Document is not focused", seen in the build),
// so it copies from a text field with execCommand("copy"), as Chrome's docs
// show for this case. Without a user action in the document, Chrome copies
// only with the clipboardWrite permission (seen in the build).

import { webExtension } from "../shared/browser";
import { isOffscreenCopyRequest, type OffscreenCopyAnswer } from "./offscreen-copy";

/** Copies the text through a text field in the document; returns whether the browser copied it. */
function copy(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
  }
}

/** Answers the worker's requests to write the clipboard. Call once, when the document loads. */
export function answerCopyRequests(): void {
  webExtension.runtime.onMessage.addListener((message) => {
    if (!isOffscreenCopyRequest(message)) return undefined;
    const answer: OffscreenCopyAnswer = copy(message.text)
      ? { ok: true }
      : { ok: false, error: 'execCommand("copy") returned false' };
    return Promise.resolve(answer);
  });
}
