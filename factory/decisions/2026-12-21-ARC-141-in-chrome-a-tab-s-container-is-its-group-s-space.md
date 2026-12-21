# 2026-12-21 · ARC-141 · In Chrome a tab's container id is its group's Space id, `chrome-ungrouped` outside every group, and `chrome-group:<id>` in a group no Space owns

- Decided by: coding agent (ARC-141)
- Why: the core keeps working with container ids unchanged; a tab in the user's own group gets an id no Space has, so the core leaves it alone as it leaves a Firefox container no Space owns, and the tab list reports a tab outside every group as outside every container, as Firefox's default store
- Instead of: treating a tab in the user's own group as outside every Space, which adoption would then take
- Topics: chrome, adapters, tabs
