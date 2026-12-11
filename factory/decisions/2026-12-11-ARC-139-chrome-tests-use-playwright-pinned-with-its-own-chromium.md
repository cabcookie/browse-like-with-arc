# 2026-12-11 · ARC-139 · The Chrome tests run Playwright's own Chromium in the new headless mode, and Playwright and its Chromium are raised together

- Decided by: coding agent (ARC-139)
- Why: Playwright's headless shell does not load extensions, `channel: "chromium"` does (ARC-125 spike §6); the pinned Playwright (1.63.0) matches the Chromium the cloud environment has in /opt/pw-browsers, and CI downloads the same one
- Instead of: a Chrome stable install, or Playwright unpinned
- Topics: chrome, testing, dependencies
