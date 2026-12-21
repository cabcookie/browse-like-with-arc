// The setup page's own words (ARC-41); the steps carry theirs in steps.ts.
// Every word is listed in docs/design/setup.md; Chrome's, which read "Chrome"
// for "Firefox", in docs/design/chrome.md (ARC-149).

export const WORDS = {
  title: "Set up Firefox for Browse-like-with-Arc",
  intro:
    "A few of Firefox's own settings give it Arc's layout. This page changes none of them: you make each change yourself, and you can skip any step.",
  stepCount: "Step {n} of {total}",
  next: "Next",
  skip: "Skip setup",
  done: "You're all set",
  skipped: "Setup skipped",
  reopen:
    "To open this guide again, type about:addons in the address bar, choose Browse-like-with-Arc, then Preferences (Options on Windows), and click “Open the setup guide”. You can close this tab now.",
} as const;

/** Chrome's heading, intro and closing words; the rest are Firefox's. */
export const CHROME_WORDS = {
  ...WORDS,
  title: "Set up Chrome for Browse-like-with-Arc",
  intro:
    "A few of Chrome's own settings give it Arc's layout. This page changes none of them: you make each change yourself, and you can skip any step.",
  reopen:
    "To open this guide again, type chrome://extensions in the address bar, click Details under Browse-like-with-Arc, then Extension options, and click “Open the setup guide”. You can close this tab now.",
} as const;

/** The page's words in the build's browser. */
export const pageWords = (browser = import.meta.env.BROWSER): typeof WORDS | typeof CHROME_WORDS =>
  browser === "chrome" ? CHROME_WORDS : WORDS;

/** "Step 2 of 5". */
export const stepCount = (n: number, total: number): string =>
  WORDS.stepCount.replace("{n}", String(n)).replace("{total}", String(total));
