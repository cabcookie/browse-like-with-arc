# 2026-12-21 · ARC-144 · The Chrome adapter opens and closes the side panel on its key, in the key's window, and keeps which panels are open in storage.session

- Decided by: coding agent (ARC-144)
- Why: Chrome opens the panel only in response to a user action, so `sidePanel.open()` must run in the command's listener before anything waits. The core's command path waits for the core to be ready, so the adapter handles the key itself, as a Chrome-only part the core does not see. The design says the same key closes the panel, and `sidePanel.onOpened` and `onClosed` say which windows have it open. storage.session keeps that across a stopped service worker
- Instead of: a new adapter interface for the core, which Firefox would have to fake, since Firefox's sidebar key is Firefox's own `_execute_sidebar_action`
- Topics: chrome, adapters, sidebar, shortcuts
