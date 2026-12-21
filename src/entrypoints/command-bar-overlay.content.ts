// The command bar over a web page (ARC-94). WXT builds it to
// content-scripts/command-bar-overlay.js and leaves it out of the manifest:
// the core injects it into the tab its key was pressed in, and its answer,
// whether the bar's field got the keyboard, is the injection's result.

import { defineContentScript } from "wxt/utils/define-content-script";
import { showOverlay } from "../adapters/shared/command-bar-overlay";

export default defineContentScript({
  matches: ["<all_urls>"],
  registration: "runtime",
  main: () => showOverlay(),
});
