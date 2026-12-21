// The command bar over a web page (ARC-94; choices 28, 30 and 34;
// docs/spikes/command-bar.md). The adapter injects this script into the tab
// with `scripting`: it dims the page and centres the extension's bar page in
// an iframe over it, in a closed shadow root, so the page can see that an
// overlay is there but cannot read what is typed into it. Esc in the bar, a
// click on the dimmed page and an opened result close it; the page then gets
// the keyboard back where it had it, and the bar forgets what was typed.

import { isCloseOverlayMessage, OVERLAY_HOST, OVERLAY_PAGE } from "./command-bar-overlay-names";
import { webExtension } from "./browser";

/** The scrim of the confirmations and the bar's card, after docs/design/sidebar.html (frame 27). */
const STYLE = `
  .scrim { position: fixed; inset: 0; background: rgb(21 20 26 / 0.28); }
  @media (prefers-color-scheme: dark) { .scrim { background: rgb(0 0 0 / 0.45); } }
  iframe {
    position: fixed; top: max(56px, 15vh); left: 50%; transform: translateX(-50%);
    width: 640px; max-width: calc(100vw - 32px); height: 420px;
    border: 0; color-scheme: normal; background: transparent;
  }
`;

/** The overlay showing in this page, if any; scripts the adapter injects again share this world. */
interface Shown {
  frame: HTMLIFrameElement;
  close(): void;
}

const state = globalThis as typeof globalThis & { browseLikeWithArcOverlay?: Shown; browseLikeWithArcListens?: boolean };

/** Events of a click on the dimmed page, which the page never gets. */
const POINTER_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "auxclick", "dblclick", "contextmenu"];

/** Gives the bar's field the keyboard, and answers whether it got it: not while Firefox's address bar holds it. */
function focusBar(frame: HTMLIFrameElement): boolean {
  // Only frame.focus(), never window.focus(): after that, the page reports
  // the focus although the keys still go to the address bar (ARC-6).
  frame.focus();
  return document.hasFocus();
}

/**
 * Shows the bar over the page, or gives the shown one the keyboard, and
 * resolves with whether its field has the keyboard. Without it, nothing stays.
 */
export function showOverlay(): Promise<boolean> {
  closeOnRequest();
  const shown = state.browseLikeWithArcOverlay;
  if (shown) return Promise.resolve(focusBar(shown.frame));

  const previous = document.activeElement;
  const host = document.createElement("div");
  host.id = OVERLAY_HOST;
  host.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  const frame = document.createElement("iframe");
  frame.src = webExtension.runtime.getURL(OVERLAY_PAGE);
  frame.title = "Command bar";
  root.append(style, scrim, frame);

  const close = () => {
    if (state.browseLikeWithArcOverlay !== current) return;
    state.browseLikeWithArcOverlay = undefined;
    host.remove();
    if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
  };
  const current: Shown = { frame, close };
  // A click on the dimmed page closes the bar and reaches nothing on the page;
  // the mouse button going down does not move the page's focus either.
  const swallow = (event: Event) => {
    if (event.composedPath()[0] === frame) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "click") close();
  };
  for (const type of POINTER_EVENTS) host.addEventListener(type, swallow, true);

  state.browseLikeWithArcOverlay = current;
  document.documentElement.append(host);
  return new Promise((answer) => {
    frame.addEventListener(
      "load",
      () => {
        const focused = focusBar(frame);
        if (!focused) close();
        answer(focused);
      },
      { once: true },
    );
  });
}

/** Closes the bar when its page asks, after Esc, a click outside the card or an opened result. */
function closeOnRequest(): void {
  if (state.browseLikeWithArcListens) return;
  state.browseLikeWithArcListens = true;
  webExtension.runtime.onMessage.addListener((message) => {
    if (!isCloseOverlayMessage(message)) return undefined;
    state.browseLikeWithArcOverlay?.close();
    return Promise.resolve();
  });
}
