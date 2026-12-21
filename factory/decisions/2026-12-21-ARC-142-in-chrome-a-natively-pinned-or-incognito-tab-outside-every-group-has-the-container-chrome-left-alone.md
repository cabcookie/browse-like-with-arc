# 2026-12-21 · ARC-142 · In Chrome a natively pinned or incognito tab outside every group has the container id `chrome-left-alone`, so adoption never moves it

- Decided by: coding agent (ARC-142)
- Why: the design leaves these tabs alone (docs/design/chrome.md, "Tabs the extension leaves alone"), and the build showed that `tabs.group` unpins a natively pinned tab. With a container id no Space has, the core skips them, as it skips a Firefox private tab
- Instead of: a check for pinned and incognito tabs in the core's adoption, which knows nothing of Chrome's pinning
- Topics: chrome, adapters, tabs, adoption
