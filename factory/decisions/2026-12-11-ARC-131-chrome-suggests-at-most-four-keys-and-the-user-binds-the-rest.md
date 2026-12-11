# 2026-12-11 · ARC-131 · The Chrome manifest suggests at most four keys Chrome leaves free; a setup step has the user bind the rest

- Decided by: Carsten
- Why: Chrome refuses a manifest with more than four suggested keys, assigns none it uses itself, has no `commands.update`, and lets no extension take Ctrl+Tab (`docs/spikes/chrome.md`); requirement 8's recent order is dropped in Chrome
- Instead of: suggesting no keys at all (option B)
- Topics: chrome, keyboard, shortcuts, genesis
