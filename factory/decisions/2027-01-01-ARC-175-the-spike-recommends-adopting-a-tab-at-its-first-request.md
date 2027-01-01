# 2027-01-01 · ARC-175 · The spike recommends adopting a tab at its first request, with webRequest and webRequestBlocking

- Decided by: coding agent (ARC-175 spike); the build and its permissions wait for the owner
- Why: run against the real build, a link from another app that sets a cookie and redirects opens in the Space without the cookie, as reported. A prototype that catches the tab's first top-level request in the default container, cancels it and opens that address in the Space keeps the cookie and requests the address once, also when the link wakes the suspended background script. The whole Firefox suite passed with it. Firefox lists both permissions as asking no prompt (`OptionalPermissionNoPrompt`), and the host permission they need is already in the manifest
- Instead of: leaving listed sign-in hosts outside the Space, which asks the user to know each host; or keeping today's reopening at the first page with the workaround of turning adoption off
- Topics: tabs, adoption, permissions, spikes
