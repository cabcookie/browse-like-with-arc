# 2026-12-21 · ARC-161 · The setup page takes its tab title from its heading's words

- Decided by: coding agent (ARC-161)
- Why: the heading already picks Firefox's or Chrome's words by the build's browser (ARC-149), and both are approved words. `<svelte:head>` sets the tab's title from the same words, so the two cannot differ. Firefox's title stays the same string, also in index.html
- Instead of: a second index.html for Chrome, or WXT transforming the page per browser, which would keep two copies of the words
- Topics: chrome, setup, wording
