# 2026-12-21 · ARC-141 · The Chrome adapter keeps each Space's name and colour in storage.local (`chromeSpaces`) and which group is whose in storage.session (`chromeSpaceGroups`)

- Decided by: coding agent (ARC-141)
- Why: the adapter names and colours the groups it makes without asking the core; group ids last only one browser session (API docs) and the service worker may stop in between (spike §6), so the map of groups lives in storage.session, and C6 rebuilds it after a restart by title and colour
- Instead of: asking the core for a Space's name at every grouping, which would widen the container interface
- Topics: chrome, adapters, storage
