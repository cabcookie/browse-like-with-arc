# 2026-12-21 · ARC-147 · Chrome's commands name their shortcut page, and a settings import there sets no key and names the keys to bind

- Decided by: coding agent (ARC-147); the options page's words, option A, chosen by Carsten on 2026-12-21 (ARC-158)
- Why: Chrome has no `commands.update()` (spike §4), so the import cannot set a key. `CommandAdapter.shortcutsPage` says where only the user sets keys; when it is there, the core calls no `setShortcut` and the import's result carries the file's keys that differ from the ones set, with the descriptions Chrome's shortcut page shows (`commands.getAll()`), so the options page can name them. The keys move from the Firefox stand-in to `src/adapters/chrome/commands.ts`
- Instead of: a `setShortcut` that does nothing in Chrome, which would report an import of keys that did not happen; or a boolean "can set keys", which would leave the options page without the page to name
- Topics: chrome, adapters, shortcuts, settings-file
