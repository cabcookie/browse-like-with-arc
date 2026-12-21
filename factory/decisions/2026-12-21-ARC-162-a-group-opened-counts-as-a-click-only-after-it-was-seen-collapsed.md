# 2026-12-21 · ARC-162 · A group opened counts as a click on its chip only after the adapter saw it collapsed

- Decided by: coding agent (ARC-162)
- Why: Chrome's tabGroups.onUpdated does not say who opened a group. At a restart Chrome restores groups open, before the core collapses them, and the adapter reported them as the user's click, so the core switched Spaces and opened a tab in a fourth group (CI, PR 127 and 131). A click on a chip opens a group that was collapsed, so the adapter reports a change from collapsed to open only. It keeps each group's last collapsed state in storage.session (`chromeGroupsCollapsed`), since the service worker may stop between the core's collapse and the user's click, and a restart empties it, as a restart gives the groups new ids
- Instead of: ignoring the reports until the core's first switch, which would miss a click while the core starts; or keeping the states in memory only, which loses the click after an idle service worker stopped
- Topics: chrome, spaces, restart
