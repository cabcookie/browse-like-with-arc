# 2026-12-30 · ARC-167 · The website links to the Chrome Web Store entry

- Decided by: coding agent (ARC-167); the wording waits for the owner's approval in the pull request
- Why: the owner published 0.3.0 on the Chrome Web Store on 2026-12-30, so GENESIS's "until it has a release, the website shows Firefox only" no longer holds. The install page gets a Chrome section with the store link, and the install documentation gets "Install in Chrome": the version, Chrome's prompt, the guided setup and the shared logins. The login sentence is the one the side panel shows (ARC-148). The link drops the `utm_source` parameter the owner's copy carried, since the site tracks nothing
- Instead of: a page of its own for Chrome, which would repeat what the install page and its documentation already hold; or listing every line of Chrome's install prompt, which Chrome words itself and can change
- Topics: chrome, website
