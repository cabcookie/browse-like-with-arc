# 2026-12-21 · ARC-140 · The sidebar panel's channel to the core (src/adapters/shared/sidebar.ts) is shared between Firefox and Chrome; only how the panel opens is each browser's

- Decided by: coding agent (ARC-140)
- Why: the channel uses only runtime ports and messages, windows.getCurrent and the page's clipboard, which Chrome's side panel has too (spike §6); `sidebarAction` is not called in the code, the panel comes from the manifest
- Instead of: a Chrome copy of the channel, as the design's adapter table lists `sidebar.ts` among the files Chrome gets new
- Topics: chrome, adapters, sidebar
