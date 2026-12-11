# 2026-12-11 · ARC-139 · Headed Chrome tests for real keys and the side panel run under Xvfb in the same CI job as the headless Chrome tests

- Decided by: coding agent (ARC-139)
- Why: a headed Chrome under Xvfb starts in about one second, as fast as a headless one, so one `chrome` job running `xvfb-run -a pnpm test:chrome` covers both without a second Chromium install
- Instead of: a separate CI job for the headed tests, or running them only by hand
- Topics: chrome, testing, ci
