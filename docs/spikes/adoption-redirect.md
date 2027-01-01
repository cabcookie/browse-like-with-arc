# Spike: adopt a tab at its first request, so a sign-in that sets a cookie and redirects keeps its cookie (ARC-175)

The bug: with adoption on, a link from another app that first sets a cookie and then redirects, as a sign-in does, opens in the active Space without that cookie. The sign-in page then answers that its cookie is missing.

**Recommendation:** build fix A. Adoption catches the tab's first top-level request in the default container before Firefox sends it, cancels it, and opens that original address in the active Space's container. It needs two new permissions, `webRequest` and `webRequestBlocking`. Firefox shows no prompt for either, neither at install nor on update, and the host permission they need (`<all_urls>`) is already in the Firefox manifest. The prototype fixes the bug, also when the link wakes the suspended background script, and the whole Firefox suite stays green with it. The owner decides, because the permissions are new (GENESIS.md, "Reserved for the owner") and the change is to Firefox.

Evidence comes from three sources:

- **Run:** a Firefox test with the real build, against Firefox 162.0.1, headless, on Linux (`spikes/adoption-redirect/adoption-redirect.firefox.test.ts`). A local server stands in for the sign-in: `/start` sets a cookie and answers 302 to `/page`, and `/page` tells in its title whether the cookie came back. The test opens `/start` the way a link from another app does (`gBrowser.addTab` with the system principal, in the default container), once with the background script running and once while it is suspended. The prototype is `spikes/adoption-redirect/prototype.patch`, about 40 lines. It is not product code; a build ticket writes the fix with its own tests.
- **Source:** the files inside Firefox 162's `omni.ja` (`schemas/web_request.json`, `parent/ext-backgroundPage.js`, `extensions.ftl`).
- **CI:** the prototype as a draft pull request (PR 144, closed unmerged), so CI ran the Firefox tests on Firefox ESR 140.17.0esr too: 53 files and 111 tests passed, the new test included.

## 1. The cause is what the report says

Run against `main` at 4bbd561, both cases fail the same way (`firefox-container-7 no cookie` where `with cookie` is expected):

1. The tab opens as `about:blank` in the default container, so `Adoption.opened()` puts it in `waiting` (`src/core/tabs/adoption.ts`).
2. Firefox requests `/start` in the default container. The server sets the cookie there and redirects.
3. `tabs.onUpdated` reports only `/page`, where the redirect landed. The 302 is not reported (docs/spikes/command-bar.md, section 3).
4. `Adoption.adopt()` opens `/page` in the Space's container and closes the original tab. The cookie stays in the default container, so `/page` in the Space has none.

The decision "A tab in the default container is adopted by its first page" (2026-11-30, ARC-21) rests on reopening losing nothing yet. That holds for a plain page, but not for an address that sets state and redirects, or one that works only once, because the original tab has already loaded it.

## 2. Fix A works

The prototype adds one listener to the Firefox adapter: `webRequest.onBeforeRequest` for `main_frame` requests with `["blocking"]`, filtered to the default container (`details.cookieStoreId === "firefox-default"`). It asks adoption whether the request's tab is one that opened blank and is still waiting for its first page. If it is, adoption opens the request's address in the Space and the request is cancelled. For any other tab, with adoption off, or without an active Space, the request goes on untouched.

| Case | `main` | Prototype |
| --- | --- | --- |
| Background script running | Page in the Space, no cookie | Page in the Space, with the cookie; `/start` requested once |
| Link wakes the suspended background script (ARC-108) | Page in the Space, no cookie | Page in the Space, with the cookie; `/start` requested once |

The prototype passed three runs in a row. With the prototype, the whole Firefox suite passed on Firefox 162 and on ESR 140: 53 files, 111 tests. That includes `adoption.firefox.test.ts` (new tabs, Cmd+T, blank tabs, addons.mozilla.org, adoption off) and `adoption-waking.firefox.test.ts`.

**Waking works because the listener may answer later.** When the link wakes the background script, the request comes before adoption has read its settings. The listener returns a promise, and Firefox holds the request until the promise settles, so adoption finishes starting first, then decides. In the run, the test waits until Firefox has suspended the background script before the link opens, and the request was still caught and cancelled. Which event woke the script first, the tab's `onCreated` or the request, the run did not tell apart. Either way the request waited for the answer.

## 3. The permissions ask nothing of the user

`schemas/web_request.json` puts `webRequest` and `webRequestBlocking` under `OptionalPermissionNoPrompt`. `extensions.ftl` has no `webext-perms-description-webRequest*` string, so Firefox names neither in the install prompt, and adding them in an update asks existing users nothing. The blocking listener needs the host permission for the request's address. The Firefox manifest already has `<all_urls>` for a pinned tab's name (ARC-76). A user who withheld that for a site keeps that site's sign-in as it is today.

Chrome is not touched. It moves the tab into the Space's group without reloading it (ARC-142), so it has no bug here. Chrome's Manifest V3 has no blocking `webRequest` for listed extensions anyway.

## 4. What the fix must still settle

- **The original tab.** The cancelled request may leave the original tab on an error page for a moment, until adoption closes it once the adopted tab exists, as today. The run did not look at the original tab, so a build should check that nothing visible flashes.
- **Tabs that open with a URL at once.** A tab whose first `onCreated` already carries its address, not `about:blank`, is adopted at `onCreated` as today and is not covered. The links in the run all opened blank. A real desktop app's link should be checked in a build (the reporter's app).
- **A first request with a body.** A form that posts into a new tab is cancelled and opened again as a GET, as today's reopening does. Nothing changes here; it is named so the build does not claim to fix it.
- **The settings and the privacy page.** The privacy page and the install documentation list the Firefox permissions. Both gain `webRequest` and `webRequestBlocking`, in plain words: "to see the first address a link from another app opens, so the extension can open it in your Space before the page loads". That wording is the owner's.
- **The decision of ARC-21** gets a successor: a tab is adopted at its first request, and at its first page only where no request was seen.

## 5. Options for the owner

- **A (recommended): adopt at the first request,** as above. Two new permissions without a prompt; the privacy page and the install documentation change.
- **B: leave listed hosts alone.** No new permission, but the user must know each sign-in host and add it, and those pages stay outside the Space.
- **C: leave it as it is,** with the workaround: clear "Move tabs from outside a Space into the active Space" in the settings.

## What was not run

- macOS and Windows.
- The reporter's desktop app and its real sign-in server: this session's network does not reach them.
