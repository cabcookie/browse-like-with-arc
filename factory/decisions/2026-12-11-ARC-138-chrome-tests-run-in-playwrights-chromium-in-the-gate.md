# 2026-12-11 · ARC-138 · The Chrome tests run in the pinned Playwright's Chromium, headless, as the gate's last step

- Decided by: coding agent (ARC-138)
- Why: Chrome's new headless mode (`channel: "chromium"`) loads extensions, so CI needs no display; Playwright reaches the service worker and `chrome://extensions`, where developer mode keeps the extension's errors (docs/spikes/chrome.md, §6); pinning `playwright` pins the Chrome version, as ci.yml pins Firefox's
- Instead of: a WebDriver BiDi harness like Firefox's, or Chrome tests outside the gate
- Topics: chrome, testing, ci
