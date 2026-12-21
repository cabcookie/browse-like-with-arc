# 2026-12-21 · ARC-142 · Adoption moves a tab into the active Space through an optional `tabList.join` where the adapter has one, and reopens it only where it has none

- Decided by: coding agent (ARC-142)
- Why: Chrome can put an open tab in a tab group without a reload, so a new tab joins the Space at once, whatever page it shows (also `chrome://newtab/`, which cannot be reopened). Firefox has no such call and keeps its reopening unchanged, since its adapter does not implement `join`
- Instead of: a second adoption in the Chrome adapter, which would read the core's setting and active Space on its own, or a required adapter method that Firefox would have to fake
- Topics: chrome, adapters, tabs, adoption
