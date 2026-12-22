# 2026-12-22 · ARC-166 · The store's screenshots come from a script, with demo pages under .example hosts

- Decided by: coding agent (ARC-166)
- Why: screenshots taken by hand go stale with every change to the side panel, so `pnpm store:screenshots` takes them again from the current Chrome build. It is a vitest file of its own config (`vitest.store.config.ts`), so it reuses the Chrome harness, and no gate runs it. The harness gains two options for it: `windowSize`, a headed window at the screen's top left with no fixed viewport, and `args`, more Chrome switches. Demo pages come from a local server under made-up `.example` hosts, which `--host-resolver-rules` maps to it, so the screenshots show no real site, no brand and no network. `import -window root` takes the whole X screen, the only way to get Chrome's tab strip and side panel, which a page screenshot leaves out
- Instead of: screenshots of real sites, which show other people's brands and change on their own; or Playwright's page screenshots, which show neither the tab strip with the Spaces' groups nor the side panel
- Topics: chrome, store, tests
