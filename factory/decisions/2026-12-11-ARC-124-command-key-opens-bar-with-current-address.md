# 2026-12-11 · ARC-124 · ⌘L and ⌘⇧L open the command bar with the current page's address, selected, and Enter on the unchanged address closes the bar (choice 28)

- Decided by: Carsten
- Why: Arc's ⌘L shows the current address, and the owner found the empty bar on ⌘L missing it; the address is selected, so typing still starts a search at once. The core reads the address from the tab the user is looking at when the bar asks for its state, and Firefox's own pages and the extension's pages, the new tab page among them, have none, so ⌘T still opens the empty bar
- Instead of: both keys opening the same empty bar, as choice 28 said on 2026-12-01
- Topics: command-bar, keyboard, shortcuts
