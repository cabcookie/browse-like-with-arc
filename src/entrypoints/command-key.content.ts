// The script that takes ⌘L in web pages for the command bar (ARC-94). WXT
// builds it to content-scripts/command-key.js and leaves it out of the
// manifest: the core registers it at run time, only while the flag
// "command-bar" is on.

import { defineContentScript } from "wxt/utils/define-content-script";
import { watchCommandKey } from "../adapters/shared/command-key";

export default defineContentScript({
  matches: ["<all_urls>"],
  registration: "runtime",
  main: () => watchCommandKey(),
});
