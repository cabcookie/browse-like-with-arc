# 2026-12-21 · ARC-140 · The Chrome adapter borrows Firefox adapter parts only through src/adapters/chrome/stand-ins.ts, and each Chrome ticket that replaces one removes it there

- Decided by: coding agent (ARC-140)
- Why: one file shows what of Chrome still runs on Firefox's parts (tabs, tab list, tab visibility, visits, Copy URL, keys, search), and `tests/adapters/adapter-split.test.ts` keeps every other Chrome file off `src/adapters/firefox/`
- Instead of: the Chrome adapter extending the Firefox adapter, which hid which parts Chrome still borrows
- Topics: chrome, adapters, architecture
