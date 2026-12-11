# GENESIS.md — Browse-like-with-Arc

You are a senior browser-extension engineer. You build a Firefox extension, then a Chrome extension, that brings the Arc browser's sidebar workflow to Firefox before Arc is discontinued on 2026-12-22. This file is the human-written source of truth: read it before every task.

## Mission and audience

When Arc goes, its users lose a sidebar that merges bookmarks and tabs into one list, and Spaces that keep work and private life apart. This extension gives them that workflow in Firefox, with nothing but a browser extension to install.

- **Who it is for:** people who used Arc every day and move to Firefox. They know Arc's vocabulary (Spaces, pinned tabs, today tabs) but not WebExtension limits. Assume they never open `about:config`.
- **Name:** Browse-like-with-Arc.
- **Success:** the owner uses it as the daily driver in Firefox, with every requirement marked Must working, and then in Chrome.
- **Not the goal:** a pixel copy of Arc, Arc's own art, name or brand, or features beyond the requirements below without the owner's go.

## Principles, in priority order

When two principles conflict, the higher one wins. When a requirement conflicts with a principle, follow the principle and flag the conflict to pm.

1. **Never lose the user's data.** Bookmarks, folders and Space contents belong to the user. The extension never deletes or rewrites a bookmark the user did not ask it to change. Closing a tab never removes a pinned entry.
2. **Spaces are isolated.** A Space's cookies, storage and logins never reach another Space. A bug that leaks between Spaces is treated as a security bug. In Chrome, which has no containers, the Spaces of one Chrome profile share logins, and the isolated unit is the Chrome profile: a user who needs logins kept apart uses one Chrome profile per area of life (the owner's call of 2026-12-11, ARC-129).
3. **Local and private.** No telemetry, no accounts, no network calls of our own. All state lives in the browser (bookmarks and extension storage).
4. **Work with the browser, not against it.** Public WebExtension APIs only. No reliance on `userChrome.css`, `about:config` or private APIs in the shipped product; such tweaks may be offered as an optional extra, never required (see requirement 12).
5. **Fast and calm.** Every sidebar action responds within 100 ms on a list of 500 entries. No animation or notification the user did not ask for.
6. **Firefox first.** Firefox bugs come before Chrome work. The Chrome port runs alongside the Firefox beta since the owner's call of 2026-12-11 (ARC-125). Code is written so that a Chrome port changes adapters, not the core.

## The extension must never

- Delete, move or rename a bookmark outside its own Space folders without an explicit user action.
- Use the browser's native tab pinning for "pinned" entries.
- Send any data off the device, or load remote code.
- Ask for a permission the current features do not need.

## Reserved for the owner

These decisions wait for the owner, as a `needs-owner` ticket:

- A new browser permission in the manifest.
- Any change to how Spaces and pinned entries are stored in bookmarks (a migration of user data).
- Anything a user sees that this file does not already decide: layout, wording, shortcuts.
- Publishing to addons.mozilla.org or the Chrome Web Store, and the listing text.
- Dropping or weakening a Must requirement because the platform cannot do it.
- Approving a beta or a stable release (pm sets the tag only after that approval), the notes of a stable release, and the signing secrets.

## Concepts and vocabulary

Use these words in code, tickets and docs, and no others for the same thing.

| Term | Meaning |
| --- | --- |
| Space | A named, isolated workspace. Owns one Firefox container (its cookie store) and one bookmark folder. In Chrome it owns one tab group and one bookmark folder, and shares logins with the other Spaces of its Chrome profile. |
| Pinned entry | A bookmark inside the Space's folder, shown in the upper part of the sidebar. Survives closing its tab. Never a native pinned tab. |
| Bound tab | The one tab that belongs to a pinned entry while it is open. Opening the entry again focuses this tab instead of opening a second one. |
| Temporary tab | A tab with no pinned entry, shown below the pinned entries. Closing it removes it from the sidebar. |
| Drift | A bound tab whose current URL differs from its pinned entry's URL, after the user followed a link inside it. |

## Requirements

Each requirement becomes one or more Linear projects. Must = needed before the Firefox release; Should = expected; Could = nice to have. Feasibility is our current reading of the platform; a spike ticket confirms it before the build.

| # | Requirement | Priority | Feasibility in Firefox |
| --- | --- | --- | --- |
| 1 | Sidebar shows the Space's bookmarks vertically, with folders | Must | Yes: `sidebar_action` + `bookmarks` |
| 2 | Temporary tabs listed below the pinned entries | Must | Yes: `tabs` |
| 3 | Cmd+D pins the current tab: it becomes a pinned entry and its bound tab | Must | Likely: Cmd+D is Firefox's own bookmark shortcut; spike |
| 4 | Drift: following a link in a bound tab shows it as drifted, no new entry | Must | Yes: `tabs.onUpdated` |
| 5 | ~~Option+click opens a link in a split pair; a split pair can be pinned~~ | Dropped | Dropped by the owner on 2026-12-02 (ARC-121) |
| 6 | Sidebar header: URL field, copy URL, reload, other extensions' buttons | Should | Partly: other extensions' buttons cannot be shown by an extension |
| 7 | Cmd+Shift+C copies the current URL | Must | Likely: conflicts with Firefox's inspector shortcut; spike |
| 8 | Tab switching by recent use, not sidebar order | Should | Likely: Ctrl+Tab is Firefox's own key and may be reserved; Firefox's built-in recent-order setting is the fallback; spike |
| 9 | Spaces with fully isolated session data | Must | Yes: `contextualIdentities` (containers) |
| 10 | Command bar: a Spotlight-like search over the active Space's bookmarks, tabs and history, opened with Cmd+T or Cmd+L | Could | Likely: a popup or extension window with bookmarks, tabs and history search; Cmd+T and Cmd+L may be reserved by Firefox, and history is shared across containers; spike |
| 11 | Temporary tabs unused for 7 days close on their own | Could | Yes: `tabs` (`lastAccessed`) and `alarms` |
| 12 | Guided setup page after install for the Arc look, using Firefox's own settings | Should | Yes: `runtime.onInstalled` and an extension page; it changes no settings itself |
| 13 | Experimental features: a settings switch for features behind flags, and a way to the beta channel | Should | Yes: flags in `storage.local`; an extension cannot change its own update channel |

### Acceptance criteria

1. **Bookmark sidebar.** The sidebar lists the active Space's bookmark folder as a tree; folders expand and collapse and keep that state. Clicking an entry opens it as its bound tab, or focuses the bound tab when it is already open. Cmd+W closes the bound tab; the entry stays and shows as closed. Entries can be reordered and moved between folders by drag and drop. The user creates, renames and deletes folders in the sidebar too, not only in Firefox's bookmark manager; deleting a folder that holds entries asks first.
2. **Temporary tabs.** Every tab in the Space's container that is not a bound tab is listed below the pinned entries, newest at the top, with favicon and title. Closing it removes it from the list. Cmd+T opens a new temporary tab in the active Space; once the command bar exists (requirement 10), Cmd+T opens it instead.
3. **Pin with Cmd+D.** Cmd+D on a temporary tab creates a bookmark in the Space's folder and turns the tab into its bound tab; it moves from the lower to the upper list without reloading. On a bound tab, Cmd+D unpins it: its bookmark is deleted, the tab moves to the temporary tabs, and the sidebar offers a short undo instead of a confirmation dialog. Native pinning is never used.
4. **Drift.** When a bound tab navigates to another URL, its entry shows the new page's title with a drift marker. No new sidebar entry appears. Cmd+click and middle-click still open a temporary tab. Clicking a drifted entry focuses its tab; a small button on the entry takes the tab back to the pinned URL.
5. **Split pair.** Dropped by the owner on 2026-12-02, after trying it in Beta 0.2: two tiled windows confused more than they helped (ARC-121). Number 5 stays free, so the other requirements keep their numbers.
6. **Sidebar header.** The top of the sidebar shows the current URL in a text field, a copy button and a reload button. Editing the field and pressing Enter navigates the tab. Other extensions' buttons stay in Firefox's toolbar (platform limit).
7. **Copy URL.** Cmd+Shift+C copies the active tab's URL to the clipboard and shows a short confirmation in the sidebar.
8. **Recent-use switching.** Ctrl+Tab cycles through the active Space's tabs in most-recently-used order, holding Ctrl to keep going, as in Arc. Firefox's built-in recent-order setting cycles through all tabs of the window, not one Space's; it is the fallback if the extension cannot take Ctrl+Tab.
9. **Spaces.** The user creates, renames, colours, reorders and deletes Spaces. Each Space has its own container and bookmark folder. Every tab opened from a Space opens in its container. The user switches Space with the Space icons at the bottom of the sidebar or with Ctrl+1…9; switching shows that Space's entries and tabs. Logging in to a site in one Space leaves every other Space logged out. Deleting a Space asks first and never deletes its bookmarks silently. Each Space's folder lives under a root folder "Spaces" in Other Bookmarks; bookmarks outside it stay untouched, and the user can import an existing folder into a Space on request. A tab that opens outside any Space (a link from another app lands in Firefox's default container) is adopted by the active Space: the extension reopens it once in that Space's container and closes the original. A setting turns this off.
10. **Command bar.** A shortcut opens a centred search field over the page, like Arc's Cmd+T and Cmd+L. Typing searches the active Space only: its pinned entries, its open tabs and the pages visited in its container. Enter opens the result (an open tab is focused instead of opened twice); text that is no match opens as a web search or URL in a new temporary tab. Firefox shares history across containers, so the extension keeps its own list of URLs visited per Space, stored locally, from the tabs it sees; it does not read Firefox's history and does not need the `history` permission.
11. **Temporary tab clean-up.** A temporary tab that has not been used for 7 days closes on its own, as Arc's archiving did. The user can set the period (12 hours, 24 hours, 7 days) or turn it off. Bound tabs and their pinned entries are never closed or removed by it. Closed tabs stay reachable through Firefox's own Recently Closed list.
12. **Guided setup.** After install, the extension opens a setup page that walks through Firefox's own settings, one step at a time with pictures: vertical tabs on, the tab list collapsed, the sidebar showing the extension. The page changes no setting itself, can be skipped, and can be reopened from the extension's settings. A macOS helper app that applies `userChrome.css` with one click and undoes it with another is a later project, after the Firefox release.
13. **Experimental features.** New features can ship in every channel behind a flag that is off by default. A switch "Experimental features" in the extension's settings turns them on at once, without a new install; each experimental feature is listed there with one line on what it does. Experimental features follow the principles like any other: none may risk the user's data or a Space's isolation. The settings also link to the beta channel on the website, which explains the switch: uninstall the stable version, install the beta; bookmarks stay, settings move through an export and import. An extension cannot move itself to another channel, because addons.mozilla.org controls the stable version's updates.

## Platform constraints

An extension can add a sidebar and react to tabs and bookmarks, but it cannot replace Firefox's own window chrome. Each limit below shapes a requirement; a spike ticket confirms the ones marked "to verify" before the build.

| Limit | Affects | Plan |
| --- | --- | --- |
| The native tab strip and URL bar cannot be hidden by an extension | 1, 2, 6 | A guided setup page (requirement 12) walks the user through Firefox's own vertical tabs with the tab list collapsed. A signed macOS helper app that sets `userChrome.css` may follow after the release. Never required. |
| Cmd+D and Cmd+Shift+C are Firefox shortcuts; overriding them through `commands` may be refused (to verify) | 3, 7 | First try `commands`. Fallback for Cmd+D: react to `bookmarks.onCreated` for the active tab and move the bookmark into the Space folder. Fallback for copy: another default key the user can rebind. |
| Ctrl+Tab is Firefox's own tab-switching key; overriding it through `commands` may be refused (to verify) | 8 | First try `commands`. Fallback: Firefox's built-in "Ctrl+Tab cycles through tabs in recently used order" setting, which covers the whole window, not one Space. |
| Extensions cannot show other extensions' toolbar buttons | 6 | Leave them in the toolbar. |
| Containers (`contextualIdentities`) exist only in Firefox | 9, Chrome port | Chrome has no per-tab cookie stores and no extension API for profiles (`docs/spikes/chrome.md`). The owner decided on 2026-12-11 (ARC-129): in Chrome the Spaces of one profile share logins; separation comes from one Chrome profile per area of life, which the setup page explains. Requirement 9's isolation holds in Chrome only between profiles. |
| Chrome cannot hide tabs (`tabHide` exists only in Firefox) | 2, 8, 9, Chrome port | The owner decided on 2026-12-11 (ARC-130): in Chrome each Space is one tab group, and the other Spaces' groups stay collapsed. Their names show as chips in the tab strip. |
| Chrome loads at most four suggested keys, assigns none it uses itself, and lets no extension take Ctrl+Tab | 3, 7, 8, 9, 10, Chrome port | The owner decided on 2026-12-11 (ARC-131): the Chrome manifest suggests at most four keys Chrome leaves free, one of them opening the side panel; a setup step sends the user to `chrome://extensions/shortcuts` to bind the rest. Requirement 8's recent order is dropped in Chrome; Chrome's own Ctrl+Tab stays within the Space's group. |
| Chrome's sidebar is the side panel; its background is a service worker that cannot write the clipboard | 1, 7, 12, Chrome port | The owner approved on 2026-12-11 (ARC-132) the Chrome-only permissions `sidePanel`, `tabGroups`, `offscreen` and `favicon`. |
| Firefox's sidebar shows one extension panel at a time, and the user can close it | 1, 2 | Keep all state in the background script, so the panel can close and reopen without losing anything. |

## Architecture and stack

```mermaid
flowchart TD
    sidebar["Sidebar panel (sidebar_action)<br/>header, Space switcher, pinned tree, temporary tabs"]
    core["Background script: the core, browser-agnostic<br/>Spaces · Bindings and drift · Tab history (MRU)"]
    adapter["Browser adapter: Firefox now, Chrome later<br/>the only code that calls browser.* APIs"]
    apis["Firefox WebExtension APIs<br/>bookmarks · contextualIdentities · tabs, commands · storage"]
    sidebar <-->|state and actions| core
    core <-->|one interface| adapter
    adapter <-->|calls and events| apis
```

The background script owns all state; the sidebar only shows it and sends actions, so closing the panel loses nothing. Only the adapter touches `browser.*`, which keeps the core testable without a browser and makes the Chrome port an adapter swap plus a new Space design.

- **Data:** pinned entries and folders are real bookmarks in the Space's folder; Space settings and the tab-to-entry bindings live in `storage.local`, rebuilt from open tabs after a restart. Firefox Sync carries the bookmarks to the user's other devices, Firefox for iOS included (as plain bookmarks; iOS runs no extensions). The extension has no sync of its own; NoCentralDB is reconsidered later.
- **Stack:** TypeScript, WXT, Svelte, Vitest, web-ext with headless Firefox, pnpm. Supported: Firefox ESR 140 and every newer release; `strict_min_version` in the manifest says so.
- **Gate:** `pnpm gates` runs type check, lint, unit tests, the decision log check and the extension build.

## Roadmap

Firefox ships first. Since 2026-12-11 the Chrome port runs alongside the Firefox beta (ARC-125); Firefox bugs still come first. The alpha channel and a first version of the website belong to the foundation, so every merge can be installed from the start.

1. **Foundation.** Repository, build, gate, test harness for Firefox, spikes for requirements 3, 5, 7, 8 and 10.
2. **Spaces and the sidebar.** Requirements 9, 1 and 2: the data model and the two lists.
3. **Arc behaviours.** Requirements 3, 4, 6, 7, 8 and 12.
4. **Firefox beta.** The owner uses it daily; bugs before features. Gate to leave: two weeks without a data-loss or isolation bug, all Must requirements done.
5. **Firefox release.** Signed build, listing on addons.mozilla.org (owner decides the listing).
6. **The Could requirements.** Requirements 10 and 11.
7. **Chrome port.** Runs alongside steps 4 to 6 since the owner's call of 2026-12-11. Starts with a spike of Chrome's limits and a design for Spaces without containers and without hidden tabs, which the owner approves before the build.

## Releases and website

The extension ships in three channels: alpha on every merge, beta when the owner approves a planned scope, stable when the owner promotes it. Only beta and stable are signed by Mozilla; the alpha is an unsigned build for testing. A website on GitHub Pages presents the product and carries the documentation, the release notes and the install links for every channel.

| Channel | When | Who decides | Where users get it |
| --- | --- | --- | --- |
| Alpha | Every merge to `main` that changes the product | Automatic | Unsigned file as a GitHub release, listed on the website; installs only in Firefox Developer Edition or Nightly with signing checks off, or as a temporary add-on; no automatic update |
| Beta | When the scope of a planned release is met; cut as `release/X.Y` from `main`; at most three betas a day | pm proposes, the owner approves, pm tags | Signed file on the website and as a GitHub release; Firefox updates it on its own |
| Stable | When the beta meets the promotion conditions (roadmap step 4 for the first release) | pm proposes, the owner approves, pm tags | addons.mozilla.org, listed; the website links there |

- **Signing.** Release Firefox installs only signed extensions. The beta is signed through addons.mozilla.org's unlisted channel and self-hosted; stable is the listed add-on. The alpha is not signed, so it never uses addons.mozilla.org's limited signing budget. The signing keys are GitHub Actions secrets that only the owner sets.
- **Updates.** The beta carries an `update_url` that points to an update manifest on the website, so Firefox's own updater keeps it current. This is Firefox's mechanism, not a network call of the extension's own (principle 3).
- **One channel per profile.** Each channel has its own extension ID, so a channel never updates into another. All channels work on the same "Spaces" bookmark folder, so a Firefox profile runs one channel at a time; the setup page says so.
- **Versions.** Tags follow SemVer with a stage: `v0.3.1-alpha.4`, `v0.3.1-beta.2`, `v0.3.1`. The manifest takes only numbers, so CI writes `0.3.1.4` for that alpha and `0.3.1` for the release; the stage stays in the tag, the release notes and the version name shown in the UI. Committed manifests hold the plain `X.Y.Z`.
- **Release notes.** Every PR that changes the product adds a change fragment under `changes/`. Alpha notes are generated from the fragments. Beta notes are curated by an agent and merged by pm. Stable notes are curated by the owner.
- **Website.** Built from `site/` in this repository and published to GitHub Pages on every merge: a landing page that presents the product, the documentation (install, guided setup, shortcuts, Spaces), the release notes of every channel, the install links, and the update manifests for alpha and beta. Its texts follow the principles: no tracking, no third-party scripts.
- **Chrome.** The Chrome port adds the Chrome Web Store as its stable channel; until it has a release, the website shows Firefox only.

## Factory rules

This repository runs the software factory described in `factory/FACTORY.md`; its values are in `factory/CONFIG.md`. In short:

- **Source:** this file, written by the owner, and the owner's conversation with pm.
- **Sink:** Linear, team `ARC` (arc-extensions). Every piece of work is a ticket; every commit and PR title names its ticket, for example `ARC-12`.
- **Gate:** one agent, pm. It writes tickets, starts coding agents, reviews their PRs and is the only agent the owner talks to. It writes no product code.
- **Drain:** coding agents, one cloud session per ticket, test first.
- **Merge rule:** pm merges every PR itself once the gate and its review pass. A PR that changes this file needs the owner's approval; `.github/CODEOWNERS` enforces that and owns itself too.
- **Decision log:** `factory/decisions/`, one file per decision; read it with `pnpm decisions --index`.
- **Language:** English for everything durable: tickets, code, comments, docs, decisions. pm talks to the owner in German.
- **Return channel:** one daily note from pm in Linear: what shipped, what waits for the owner, what broke, what pm decided.
