# 2026-12-21 · ARC-149 · Chrome's setup steps are a list of their own, and the core answers which keys the step lists

- Decided by: coding agent (ARC-149)
- Why: Chrome's steps name no Firefox versions and have no drawing, so they get their own type (`chrome-steps.ts`) instead of loosening Firefox's, whose tests check versions on every place. The setup page picks the list by the build's browser, as the panel's words do (principle 5). "Bind your keys" asks the core (`setupKeys`), which reads `commands.shortcuts()` and the experimental switch and applies the design's rules for which commands to list; the page holds only the words. The button asks the core (`openShortcutsPage`) to open `chrome://extensions/shortcuts` through the Chrome adapter's `PageAdapter.openShortcutsPage`, since only `tabs.create` opens a chrome:// page
- Instead of: reading `commands.getAll()` in the setup page, which would put a browser call outside `src/adapters/`; or one step type with optional versions and pictures, which would change Firefox's tests
- Topics: chrome, setup, shortcuts, wording
