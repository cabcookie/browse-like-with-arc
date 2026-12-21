# 2026-12-21 · ARC-146 · The Chrome adapter reports every tab's favicon as a data: image from `_favicon`, and Chrome's default globe as no favicon

- Decided by: coding agent (ARC-146)
- Why: Chrome hands a tab's favicon on as the icon's address on the web, which the side panel does not load and the core does not keep (ARC-68, principles 2 and 3), so Chrome showed no favicon anywhere. `_favicon` gives the icon Chrome already has, from the extension's own pages, without a request to the web. For a page it has no icon for, it gives its globe, which the adapter takes as no icon, so the panel shows the letter as for any tab without one and asks again later. Icons are kept per page and icon address, at most 200
- Instead of: converting only a closed pinned entry's icon, which would leave open tabs, the command bar and the visited pages without favicons, or letting the panel load icons from the web
- Topics: chrome, adapters, favicons
