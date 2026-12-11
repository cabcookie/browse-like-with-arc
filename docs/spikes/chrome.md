# Spike: Chrome's limits for Spaces, the sidebar and the keys (ARC-125)

The owner wants the extension in Chrome too, alongside the Firefox beta. Two Firefox APIs the product rests on do not exist in Chrome: containers (`contextualIdentities`), which keep each Space's logins apart, and `tabs.hide`, which shows only the active Space's tabs. This spike collects the facts for the owner's decision on what a Space means in Chrome. It changes no product code.

## Summary

- **Isolation (question 1).** Chrome gives an extension no way to keep one Space's logins apart from another's within a profile. All normal tabs share one cookie store and one `localStorage`. There is no extension API for profiles. Incognito adds exactly one more store, shared by every incognito window. Swapping cookies on a Space switch misses `localStorage` and IndexedDB, leaks into tabs of other Spaces that are open at the time, and takes 3.9 s with 3,000 cookies. Only a Chrome profile per Space keeps principle 2, and the extension can neither create nor switch profiles.
- **One Space's tabs (question 2).** Tab groups work best: one group per Space, the other Spaces' groups collapsed. Ctrl+Tab and Ctrl+Page Down skip collapsed groups, so they stay in the active Space. A switch takes 4 ms. The other Spaces' group names stay visible in the tab strip, and a tab the user opens with Ctrl+T lands outside every group. One window per Space is the other workable option (3 ms per switch). Closing and restoring tabs loses typed text and, without `sessions`, the tab's history.
- **The sidebar (question 3).** `sidePanel` fits. A keyboard command counts as the user action that `sidePanel.open()` needs. The panel stays open, without reloading, while the user switches tabs. It is 360 px wide and on the right. Only the user can resize it, and the extension cannot move it. It is per window: a new window has no panel until the user opens it there.
- **Keys (question 4).** Chrome refuses to load an extension with more than four suggested keys, and the product declares eleven. From the manifest, Chrome assigned none of the product's keys. Once the user binds a key on `chrome://extensions/shortcuts`, the extension gets it, even ⌘D, ⌘T and ⌘L, and Chrome's own action does not run. Ctrl+Tab cannot be bound at all.
- **New tab page, bookmarks, favicons (question 5).** The new tab override works, but the address bar keeps the keyboard. "Other bookmarks" has id `2` and `folderType: "other"`. `_favicon` with the `favicon` permission replaces `chrome://favicon/`, which MV3 refuses.
- **Build and tests (question 6).** `wxt build -b chrome` builds an MV3 package with a service worker and a `side_panel` from the existing entrypoints. As built, Chrome refuses it (too many suggested keys). With the keys removed, it loads, but the core does not start: `tabs.onUpdated` with a filter is Firefox-only. State already follows the rule that survives a stopped worker (ARC-87). Tests can run in Chrome's new headless mode with Playwright.

What waits for the owner is listed at the end.

## How it was tested

Evidence comes from three sources, named at each answer:

- **Run:** `spikes/chrome/run.mjs` against Chrome for Testing 158.0.8127.88 (Playwright 1.63's Chromium) on Linux, under Xvfb (1600×1000) with the openbox window manager. A throwaway MV3 extension (`spikes/chrome/extension/`) records what happens; the runner presses real keys through the X server with `xdotool` and takes screenshots of the whole screen. Results and screenshots are in `spikes/chrome/results/`, `linux-chrome-158.json` and `linux-chrome-158-*.png`. Times come from a virtual display with software rendering; they compare options, they are no promise for real hardware.
- **Docs:** Chrome's API documentation, as carried in the doc comments of `@types/chrome` 0.3.10. developer.chrome.com is not reachable from the cloud environment, so the pages themselves were not read.
- **Not run:** macOS and Windows, Chrome's stable channel (158 is Chrome for Testing, close to it), and a signed-in Chrome profile with sync.

The run sets two things the way only Chrome's own pages can (`chrome.developerPrivate` on `chrome://extensions`): developer mode, and "Allow in incognito". A shipped extension cannot. A user does both by hand.

## 1. Isolation: what keeps one Space's logins apart?

### What was tried and what happened

| Test | Result | Source |
| --- | --- | --- |
| Is there an extension API for profiles? | No. None of the 22 namespaces the probe's worker sees names profiles (`isolation.namespaces`; `isolation.profileApi` is empty). In the docs, only `identity.getProfileUserInfo()` mentions a profile: it reads the signed-in account's email. No API lists, creates, opens or switches profiles. | Run, docs |
| Two normal tabs, a login in one | The other tab is logged in too: cookie and `localStorage` both say "alice" (`sharedStore.tabB`). `cookies.getAllCookieStores()` lists one store, `"0"`, with every tab. | Run |
| Incognito without the user's permission | `windows.create({ incognito: true })` opens the window but hands the extension `null` (`incognitoNotAllowed`). `extension.isAllowedIncognitoAccess()` is `false`. The user must switch on "Allow in incognito" on `chrome://extensions`. | Run |
| Incognito with permission, `"incognito": "split"` | The normal worker still gets `null` for the incognito windows it opens and sees only store `"0"`: split mode runs a second copy of the extension for incognito. | Run |
| Incognito with permission, `"incognito": "spanning"` | One worker sees both. Exactly two stores: `"0"` (normal) and `"1"` (incognito). A login in one incognito window is seen by a second incognito window, cookie and `localStorage` alike (`secondIncognitoWindowSees: carol`). | Run |
| Swapping cookies on a Space switch: read the leaving Space's cookies, remove them, set the arriving Space's cookies, median of 5 switches | 100 cookies: 23 ms. 1,000 cookies: 538 ms. 3,000 cookies: 3,880 ms. Removing is the slow part: one `cookies.remove()` call per cookie (`cookieSwap`). | Run |
| What a cookie swap misses | After the swap, the site's cookie is gone but `localStorage` still says "alice" (`afterCookieSwap`). `browsingData.remove()` can clear `localStorage` and IndexedDB per origin in 3 ms, but nothing can save them and put them back, so the leaving Space's site storage is lost, not swapped. | Run |
| A tab of another Space, open during the swap | It sees the arriving Space's login at once: cookie "bob", `localStorage` still "alice" (`liveTabOfOtherSpace`). The cookie jar belongs to the profile, not to a tab. | Run |

### Options

**Option A: Spaces share logins in Chrome.** A Space groups bookmarks and tabs; every Space of a Chrome profile sees the same logins.

- Pros: simple; uses only what Chrome has; no data at risk; every other requirement works as in Firefox.
- Cons: breaks principle 2 and requirement 9's "logging in to a site in one Space leaves every other Space logged out" for Chrome. Dropping or weakening a Must requirement is the owner's call (GENESIS.md, "Reserved for the owner").

**Option B: a Chrome profile per isolated part, Spaces inside it.** The user creates a Chrome profile for each part of life that must stay apart (work, private) and installs the extension in each. Within a profile, Spaces share logins (option A). Chrome's own isolation keeps the profiles apart.

- Pros: real isolation, Chrome's own, for logins, storage, history and extensions; nothing to build for it.
- Cons: the extension cannot create, open or switch profiles; each profile has its own window, its own copy of the extension, its own bookmarks and settings; the Space icons and Ctrl+1…9 switch only within one profile; the user sets it up by hand, so the setup page would explain it.

**Option C: swap cookies on each Space switch.** Not recommended.

- Pros: one profile, one window, looks like Firefox.
- Cons: still breaks principle 2. `localStorage`, IndexedDB and other site storage stay shared or get deleted. Tabs of other Spaces that stay open see the arriving Space's login. It takes seconds with a few thousand cookies, so it misses principle 5's 100 ms. A worker stopped in the middle of a swap leaves a half-swapped jar, which risks logging the user out everywhere (principle 1). It needs the `cookies` and `browsingData` permissions.

Incognito is no fourth option: it gives one more store, shared by every incognito window, emptied when the last incognito window closes, and only with the user's "Allow in incognito". At most, it could serve as one throwaway "private" Space.

**Recommendation for pm:** option A, with option B described on the setup page for users who need isolation. Only option B keeps principle 2, and only for what lies in different profiles.

## 2. One Space's tabs at a time

### What was tried and what happened

Six tabs in one window: A1–A3 in a group "Space A", B1–B3 in a group "Space B". Group B collapsed, A3 active (screenshot `linux-chrome-158-groups-b-collapsed.png`).

| Test | Result | Source |
| --- | --- | --- |
| `tabs.query()` | Lists all six tabs; a collapsed group hides tabs only in the strip. | Run |
| Ctrl+Tab from A3, the last tab of A | Goes to **A1**: it skips the collapsed group B and wraps. Group B stays collapsed. | Run |
| Ctrl+Page Down from A3 | **A1**, the same. | Run |
| Ctrl+Shift+Tab from A1 | **A3**: it skips group B backwards too. | Run |
| Ctrl+5 (the fifth tab is B2, in the collapsed group) | Nothing happens; A1 stays active. | Run |
| Ctrl+9 (the last tab is B3, collapsed) | Goes to **A3**, the last tab that is not collapsed. | Run |
| The extension activates B1, in the collapsed group | Chrome expands group B. | Run |
| The extension collapses group B while B1 is active | Allowed; B1 stays active and group B reads as collapsed (`collapseActive`). | Run |
| A Space switch: expand the arriving group, activate its tab, collapse the leaving group | Median 4 ms, at most 8 ms over 10 switches. | Run |
| Ctrl+T by the user | The new tab lands outside every group (`groupId: -1`). | Run |

The strip still shows the collapsed groups' names as chips (screenshots `-groups-b-collapsed.png` and `-groups-a-collapsed.png`). A click on a chip expands that Space's tabs into the strip.

One window per Space, three tabs each, window A minimized (screenshot `linux-chrome-158-windows.png`):

| Test | Result | Source |
| --- | --- | --- |
| Ctrl+Tab four times in window B | B2, B3, B1, B2: it stays in the window. | Run |
| A Space switch: focus and maximize the arriving window, minimize the leaving one | Median 3 ms until `windows.onFocusChanged`, at most 9 ms. | Run |

Closing a Space's three tabs on a switch and restoring them on the way back (each tab had a second page in its history and typed text in a field):

| Restore with | Time for 3 local pages | History | Typed text |
| --- | --- | --- | --- |
| `sessions.restore()` (Chrome's "reopen closed tab"; permission `sessions`; at most 25 entries, `sessions.MAX_SESSION_RESULTS`) | 78 ms | kept (2 entries) | lost |
| `tabs.create()` from saved URLs | 57 ms | lost (1 entry) | lost |

Both reload every page, and a restored tab gets a new id, so bindings must be rebuilt. Real pages load far slower than these local ones.

### Options

**Option A: one tab group per Space, the others collapsed** (permission `tabGroups`).

- Pros: one window. Ctrl+Tab, Ctrl+Page Up/Down and Ctrl+9 stay in the active Space. A switch takes 4 ms. The side panel stays open across the switch. Groups carry the Space's name and one of Chrome's nine colours.
- Cons: the other Spaces' names stay visible as chips in the tab strip, and a click shows their tabs. Ctrl+1…8 counts the collapsed tabs, so a number can do nothing. New tabs land outside every group; the extension must move each new tab into the active Space's group (`tabs.onCreated`, `tabs.group`). Every Space's tabs stay loaded. Groups belong to one window.

**Option B: one window per Space.**

- Pros: the tab strip shows only the active Space's tabs, and Ctrl+Tab and Ctrl+1…9 behave as Chrome's own keys always do, within the Space. A switch takes 3 ms.
- Cons: the side panel is per window. The user must open it in each Space's window, because `sidePanel.open()` needs a user action (question 3). Minimized windows stay in the OS window list (⌘\` on macOS, the taskbar on Windows). Each Space has its own window size and place.

**Option C: close a Space's tabs on a switch and reopen them on return.** Not recommended.

- Pros: Chrome shows only the active Space's tabs, everywhere.
- Cons: every switch reloads every page, which is slow on real pages and misses principle 5. Typed text is lost, and so is history unless `sessions.restore()` is used. `sessions` keeps only 25 closed entries, so a Space with more tabs cannot come back whole. Restored tabs get new ids.

**Recommendation for pm:** option A. It keeps one window and one side panel and keeps Chrome's tab keys within the Space. The visible chips are its cost.

## 3. The sidebar: does `sidePanel` fit?

| Check | Result | Source |
| --- | --- | --- |
| API in Chrome 158 | `open`, `close`, `getLayout`, `getOptions`, `setOptions`, `getPanelBehavior`, `setPanelBehavior`, `onOpened`, `onClosed`. `open()` since Chrome 116, `getLayout()` since 140, `close()` and `onOpened` since 141, `onClosed` since 142. | Run, docs |
| Open without a user action | Refused: "`sidePanel.open()` may only be called in response to a user gesture." | Run |
| Open with a key | Works: the extension's command (Ctrl+Shift+Y here) calls `sidePanel.open({ windowId })` from `commands.onCommand`, and the panel opens (screenshot `linux-chrome-158-side-panel.png`). | Run |
| Open with a click | `setPanelBehavior({ openPanelOnActionClick: true })` makes the toolbar button toggle the panel ("Whether clicking the extension's icon will toggle showing the extension's entry in the side panel"). Not clicked in the run. | Docs |
| Stays open across tabs | Yes. After switching to another tab and back, the same panel page is still open and was loaded once (`acrossTabs.loads: 1`). A panel set without `tabId` is global for the window. | Run, docs |
| Width | 360 px when Chrome opens it in a 1,600 px window. The extension has no call to set the width; the user drags it. | Run |
| Side | Right (`getLayout()` returns `side: "right"`). The side follows Chrome's own layout; the extension can read it but has no call to change it. | Run, docs |
| Every window | No. A new window had no panel (`newWindow.panels` still lists only the first window's). The same command opened a second panel there. `close({ windowId })` closed only that window's panel. | Run |
| Keyboard | The panel's document has the focus when it opens, but no field in it does; typed text went nowhere. A panel that wants typing must focus its field itself. | Run |

**What it means.** Requirement 1's sidebar and requirement 2's lists fit Chrome's side panel as they are. The panel cannot open itself at startup or in a new window, so it opens on the user's key or click. Like Firefox's sidebar, the user can close it. All state stays in the worker (GENESIS.md, platform constraints). `setOptions({ tabId, enabled: false })` would switch the panel off in one tab; nothing in the product needs that.

## 4. Keys

### What was tried and what happened

Each key was tried in its own launch, with one command that suggests that key. Then the key was pressed for real on a web page. "Baseline" is the same press with no extension key bound. Linux, so Chrome's `Ctrl` is the Ctrl key. On macOS a manifest's `Ctrl` stands for ⌘ and `MacCtrl` for the Control key, as in Firefox; neither macOS nor that mapping was checked here.

| Product key | Linux key tried | Chrome's own action (baseline) | Assigned from the manifest? | Shortcuts page accepts it? | Bound, the press goes to | Requirement |
| --- | --- | --- | --- | --- | --- | --- |
| ⌘L | Ctrl+L | address bar (not visible to the page) | No | Yes | the extension | 10 |
| ⌘⇧L | Ctrl+Shift+L | none visible | No | not tried | the extension | 10 (ARC-91) |
| ⌘D | Ctrl+D | bookmarks the page | No | Yes | the extension; no bookmark | 3 |
| ⌘T | Ctrl+T | opens a new tab | No | Yes | the extension; no new tab | 2, 10 |
| Option+Shift+C | Alt+Shift+C | none visible | No | Yes | the extension | 7 |
| ⌘⇧C (GENESIS) | Ctrl+Shift+C | opens DevTools' inspector | No | Yes | the extension; no DevTools | 7 |
| Control+1…9 | Ctrl+1, Ctrl+9 | selects tab 1 / the last tab | No | Yes (Ctrl+1) | the extension; no tab change | 9 |
| Alt+1…9 (ARC-15's Windows key) | Alt+1 | selects tab 1 (on Linux) | No | not tried | the extension | 9 |
| Ctrl+Tab | Ctrl+Tab | next tab | No | **No**: "Include either Ctrl or Alt" | n/a: the user cannot bind it | 8 |
| (control) | Ctrl+Shift+Y | none | **Yes** | Yes | the extension | — |
| (control) | Alt+Shift+Y | none | **Yes** | not tried | the extension | — |
| (control) | Alt+Shift+P | opens a new tab | No | not tried | the extension | — |

How a key was bound: the run called the backend that `chrome://extensions/shortcuts` uses (`developerPrivate.updateExtensionCommand`). Typing each key into that page's field for real showed the page's own check (the "accepts it" column): it shows Ctrl+L, Ctrl+D, Ctrl+T, Alt+Shift+C, Ctrl+Shift+C and Ctrl+1 as valid, and refuses Ctrl+Tab. The run did not see the page save a key it typed: under automation the binding stayed empty. That the page saves these keys for a real user is likely but not seen.

Further results:

- **More than four suggested keys: the extension does not load.** Six commands with a suggested key each: Chrome shows "Failed to load extension … Too many shortcuts specified for 'commands': The maximum is 4." (screenshot `linux-chrome-158-five-suggested-keys.png`). Twelve commands with four suggested keys load: the four get their keys and the other eight have none (`twelveCommandsFourKeys`).
- **Chrome does not assign a suggested key it uses itself.** From the manifest, only the control keys Ctrl+Shift+Y and Alt+Shift+Y were assigned. Every key that has a Chrome action in the baseline stayed empty. Ctrl+Shift+L and Alt+Shift+C stayed empty too, though no Chrome action was visible for them; Chrome may use them for something a page cannot see. The command still exists, with no key, for the user to bind.
- **A bound key beats Chrome.** When the user binds ⌘D, ⌘T, ⌘L, ⌘⇧C or Ctrl+1…9, Chrome's own action does not run and the page does not see the key: only the extension's command fires. This is the opposite of Firefox, where Firefox's own key always wins (`docs/spikes/shortcuts.md`).
- **No `commands.update()` in Chrome.** The extension cannot set or change a key; only the user can, on `chrome://extensions/shortcuts`. The extension can open that page: `tabs.create({ url: "chrome://extensions/shortcuts" })` works.

### What it means for each key

- **⌘D (requirement 3, Must):** works if the user binds it. Without that, ⌘D is Chrome's bookmark star. Chrome put that bookmark into the folder it last saved to, which in the run was a Space folder the extension had just made (`pages.bookmarks.ctrlD`). So the Firefox fallback (react to `bookmarks.onCreated` and move the bookmark) also works in Chrome.
- **⌘⇧C / Option+Shift+C (requirement 7, Must):** works if the user binds it. ⌘⇧C then replaces DevTools' inspector key.
- **Control+1…9 (requirement 9, Must):** nine keys, so they cannot all be suggested. The user binds them. Bound, they take the keys from Chrome's tab selection.
- **Ctrl+Tab (requirement 8, Should):** cannot be taken. Chrome's own Ctrl+Tab goes in tab strip order, not in recent order. With option A of question 2 it stays within the Space; with option B it stays within the window.
- **⌘T and ⌘L (requirement 10, Could):** work if the user binds them.

So the Chrome manifest suggests at most four keys, and every other product key waits for the user. Which four keys to suggest, and a setup step that sends the user to `chrome://extensions/shortcuts`, are owner decisions (shortcuts and what a user sees).

## 5. New tab page, bookmarks, favicons

| Check | Result | Source |
| --- | --- | --- |
| `chrome_url_overrides.newtab` | Ctrl+T and `tabs.create({})` both open the extension's page; the tab's URL reads `chrome://newtab/`. | Run |
| Keyboard on the new tab page | The page's field has the focus inside the page, but the address bar has the keyboard: typing "hello" went into the address bar and offered a Google search (screenshot `linux-chrome-158-newtab.png`). | Run |
| Chrome's footer on the page | Chrome adds a bar at the bottom of an overridden new tab page with the extension's name and "Customize Chrome". | Run (screenshot) |
| Permission warning | "Replace the page you see when opening a new tab". | Run (`product.extension.permissions`) |
| Top of the bookmarks tree | Root `0`; `1` "Bookmarks bar" (`folderType: "bookmarks-bar"`); `2` "Other bookmarks" (`folderType: "other"`), both `syncing: false` in this unsigned profile. Firefox's "Other Bookmarks" is `unfiled_____`. | Run |
| More than one of a folder type | "There may be zero, one or multiple nodes of each folder type." `syncing` tells an account copy from a local copy of the same type. `folderType` and `syncing` exist since Chrome 134. | Docs |
| Writing under the root | Refused: "Can't modify the root bookmark folders." A "Spaces" folder under "Other bookmarks" (`parentId: "2"`) works. | Run |
| Favicons with `_favicon` (permission `favicon`) | `chrome-extension://<id>/_favicon/?pageUrl=<page>&size=32` returned the page's red icon, 32×32, from an extension page. A page Chrome never saw gets the default globe. | Run |
| `chrome://favicon/` | Does not load in an MV3 extension page. | Run |
| `tab.favIconUrl` | Set, as in Firefox (needs `tabs`). | Run |

**What it means.** The new tab page (requirements 2 and 10) works, but the address bar keeps the keyboard when the page opens. That matters for ARC-95's "the address bar gets the keyboard" while the command bar is off, and against a command bar that opens on the new tab page. The bookmark adapter's `otherBookmarksId()` must find the folder by `folderType: "other"`, not by id, and choose between a local and an account copy when both exist. Showing a pinned entry's favicon when its tab is closed (ARC-68) can use `_favicon`, a new permission.

## 6. Build and tests

### The product built for Chrome

`pnpm exec wxt build -b chrome` builds `.output/chrome-mv3` from the existing entrypoints, with no change to the code. WXT writes `background.service_worker`, maps the `sidepanel` entrypoint to `side_panel` and keeps the new tab page as `chrome_url_overrides`. Loaded into Chrome (`probes/product.mjs`):

1. **As built, Chrome refuses it:** eleven suggested keys (Space 1–9, copy URL, command bar), "The maximum is 4" (screenshot `linux-chrome-158-product-as-built.png`).
2. **With the suggested keys removed** it loads, with two manifest warnings: "Permission 'contextualIdentities' is unknown." and "Permission 'tabHide' is unknown." Then the core does not start: "Browse-like-with-Arc: the core did not start TypeError: This event does not support filters". The Firefox adapter passes a filter to `tabs.onUpdated.addListener`, which only Firefox takes. The side panel stays empty ("Could not establish connection. Receiving end does not exist.").

The Firefox adapter's calls that Chrome 158 lacks: `contextualIdentities.*`, `tabs.hide`, `tabs.show`, `commands.update`, `commands.onChanged`, `search.get`, `sidebarAction.*`. Chrome has `action.openPopup`, `search.query`, `scripting.registerContentScripts`, `storage.session`, `tabGroups` and `offscreen`. Chrome 158 also has the `browser` namespace, so `browser.*` calls resolve.

Copying the URL needs a different path: in the worker, `navigator.clipboard.writeText()` fails with "Write permission denied." Chrome's way is an offscreen document (permission `offscreen`), or the write happens in an extension page such as the side panel.

### The service worker

| Check | Result | Source |
| --- | --- | --- |
| Chrome stops the worker (DevTools protocol `ServiceWorker.stopAllWorkers`), then a new tab | The `tabs.onCreated` listener woke a new worker: two starts, two different start times (`worker.afterWake`). | Run |
| In-memory state after the stop | Lost (`memory: null`). | Run |
| `storage.session` after the stop | Kept. | Run |
| Chrome's own idle stop | Not seen in 45 s, with Playwright attached to the worker; the documented idle timeout could not be measured here. | Run |
| What the worker has | No `document`, `DOMParser` or `localStorage`. `OffscreenCanvas`, `createImageBitmap` and `FileReader` exist, so the favicon scaling of ARC-71 can stay in the worker if it uses them. | Run |

**What it means.** The core already stores everything that must outlive a suspended background script, and keeps in memory only work shorter than Firefox's idle timeout (decision of ARC-87). That rule holds for Chrome's service worker too. Listeners must be registered at the top level of the worker on every start, as WXT's `defineBackground` already does.

### Tests

- The Firefox harness (`tests/firefox/harness.ts`) drives Firefox over WebDriver BiDi. Chrome needs a harness of its own. Playwright's `chromium.launchPersistentContext()` with `--load-extension` worked throughout this spike; `serviceWorker.evaluate()` reaches the worker, and pages reach the side panel and new tab pages by URL.
- **Headless:** Playwright's default headless shell does not load extensions (no worker starts). Chrome's new headless mode does: `launchPersistentContext(dir, { channel: "chromium", headless: true })` started the extension's worker (`HeadlessChrome/158`). CI can run Chrome tests without a display.
- **Keys and the side panel's user action** need a headed Chrome with real key events (Xvfb, a window manager and `xdotool`, as here). Unit tests and most browser tests do not.
- Playwright would be a new pinned dev dependency, with its Chromium download in CI.

## Requirements by Chrome limit

| # | Requirement | Chrome limit | What the port does | Owner decision? |
| --- | --- | --- | --- | --- |
| 1 | Sidebar with the Space's bookmarks | `sidePanel` instead of `sidebar_action`; opens only on a user action; per window; 360 px, user-resizable | Use `sidePanel`; open it on a key or the toolbar button | No |
| 2 | Temporary tabs | No containers: a Space's tabs are its tab group (or window). New tabs land outside every group. The new tab page does not get the keyboard. | Move each new tab into the active Space's group | No |
| 3 | ⌘D pins (Must) | Cannot be suggested (Chrome's bookmark key); works once the user binds it | Ask the user to bind it; fallback `bookmarks.onCreated` as in Firefox | Yes: the key setup (shortcuts) |
| 4 | Drift | `tabs.onUpdated` takes no filter | Filter in the listener | No |
| 6 | Sidebar header | none found | as in Firefox | No |
| 7 | Copy URL (Must) | Alt+Shift+C not assigned from the manifest; no clipboard in the worker | User binds the key; offscreen document or the side panel writes | Yes: the key |
| 8 | Recent-use switching (Should) | Ctrl+Tab cannot be taken; Chrome's Ctrl+Tab goes in strip order | With tab groups it at least stays in the Space | Yes: weakened |
| 9 | Spaces, isolated (Must) | No isolation within a profile; no API for profiles; no `tabs.hide`; Ctrl+1…9 not suggestible | Tab groups per Space; isolation only through Chrome profiles | **Yes: principle 2 and requirement 9** |
| 10 | Command bar (Could) | ⌘T, ⌘L only if the user binds them; new tab page has no keyboard | Overlay through `scripting` as in Firefox; `action.openPopup` exists | Yes: keys |
| 11 | Temporary tab clean-up | not tested | — | — |
| 12 | Guided setup | Chrome's settings differ; not tested | New steps: keys, side panel, profiles | Yes: wording |
| 13 | Experimental features | none found | as in Firefox | No |
| — | Manifest | at most four suggested keys, or Chrome refuses to load | Suggest four, leave the rest unbound | Yes: which four |
| — | Permissions | `contextualIdentities`, `tabHide` unknown; Chrome adds `sidePanel`, `tabGroups`, maybe `favicon`, `offscreen` | A Chrome manifest of its own | Yes: new permissions |

## What goes to the owner

1. **What a Space means in Chrome** (principle 2, requirement 9, a Must): shared logins within a profile (question 1, option A), isolation through Chrome profiles (option B), or both. Cookie swapping (option C) does not keep principle 2.
2. **How a Space shows its tabs** (requirements 2, 8, 9): a tab group per Space (question 2, option A) or a window per Space (option B).
3. **Keys:** which four keys the Chrome manifest suggests, and how the user is asked to bind the others on `chrome://extensions/shortcuts`. Ctrl+Tab's recent order (requirement 8) is not possible.
4. **Permissions for the Chrome manifest:** `sidePanel`, `tabGroups`, and if used `favicon` and `offscreen`.
