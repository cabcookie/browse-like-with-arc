# Chrome design: Spaces as tab groups, the side panel, the keys

The spike (ARC-125, [`docs/spikes/chrome.md`](../spikes/chrome.md), "the spike" below) found what Chrome allows. On 2026-12-11 the owner decided its four questions:

- **ARC-129, B.** Spaces of one Chrome profile share logins. Users who need separation use one Chrome profile per area of life; the setup page explains it.
- **ARC-130, A.** One tab group per Space; the other Spaces' groups are collapsed.
- **ARC-131, A.** The manifest suggests at most four keys that Chrome leaves free, one of them opens the side panel. A setup step "Bind your keys" opens `chrome://extensions/shortcuts` for the rest. Requirement 8's recent order is dropped in Chrome.
- **ARC-132, A.** The Chrome manifest adds `sidePanel`, `tabGroups`, `offscreen` and `favicon`.

This design turns those answers into a plan for the build, and the owner approved it on 2026-12-11 with all six of its choices (ARC-137). It writes no product code. Each Chrome fact names the part of the spike it comes from, as "spike §2" for the spike's question 2. A fact the spike did not check, and that cannot be checked here (developer.chrome.com is not reachable from the cloud environment), is marked **to verify in the build**; the build ticket that needs it checks it first. What a user sees that the four answers left open is settled in the six choices at the end, each with its options and its reasons.

The frames are in [`chrome.html`](chrome.html): static HTML and CSS, like [`sidebar.html`](sidebar.html). Where this design says nothing, Chrome does what `docs/design/sidebar.md` and `docs/design/setup.md` say for Firefox.

## Spaces as tab groups

A Space in Chrome is a bookmark folder under "Spaces", as in Firefox, and one tab group per window that holds the Space's open tabs. It has no container: every Space of a Chrome profile shares one cookie store (spike §1, owner's answer ARC-129).

**Name and colour.** The group's title is the Space's name, and its colour the Space's colour. Chrome has nine group colours (`tabGroups.Color`, from Chrome's API docs as `@types/chrome` 0.3.10 carries them, the spike's own source for the docs: spike, "How it was tested"): blue, cyan, green, grey, orange, pink, purple, red, yellow. Firefox's container colours map onto them one to one, so a Space keeps its colour when its settings move between the two browsers:

| Space colour (Firefox's name) | Chrome group colour |
| --- | --- |
| blue, green, yellow, orange, red, pink, purple | the same name |
| turquoise | cyan |
| toolbar | grey |

The side panel draws each Space's dot in the Chrome colour of its group, so the dot and the chip in the tab strip look alike.

**A switch** takes three steps, in this order: expand the arriving Space's group, activate its tab last used (by `lastAccessed`, ARC-39), collapse every other Space's group. The spike measured this sequence at 4 ms, at most 8 ms (spike §2). It runs in every window, as Firefox hides the other Spaces' tabs in every window. Collapsing a group while its tab is still active is allowed (spike §2), so the order cannot strand the user on a hidden tab. A Space with no open tab has no group, because Chrome removes a group "automatically because it contained zero tabs" (`tabGroups.onRemoved`, API docs); switching to it opens a new tab in it (ARC-39), which creates its group.

**New tabs.** A tab the user opens with Ctrl+T or ⌘T lands outside every group (spike §2, "Ctrl+T by the user"). The extension moves it into the active Space's group in its window at once (`tabs.onCreated`, `tabs.group`), creating that group if the window has none. That is the Chrome form of the adoption of outside tabs (requirement 9, ARC-43): the tab is moved, not reopened, so nothing reloads. The adoption setting on the options page turns it off, as in Firefox; a tab left outside every group is then not listed, as a tab in Firefox's default container is not. A link opened from a grouped tab joins its opener's group on its own (verified in the build, ARC-142: Chromium 158 puts it there with adoption off); the extension leaves such a tab where Chrome put it.

**Tabs the extension leaves alone.** A tab natively pinned by the user, a tab in an incognito window, and a tab in a group the user made (a group no Space owns) are outside every Space: not listed, not moved. `tabs.group` does not refuse a natively pinned tab: it unpins it and groups it (verified in the build, ARC-142). So the adapter never asks: such a tab, and an incognito one, has a container no Space owns. The product itself never pins natively (GENESIS.md, "The extension must never").

**Bound tabs and pinned entries.** A pinned entry's bound tab lives in its Space's group like any other tab of the Space; the group does not separate pinned and temporary tabs, and the extension does not reorder tabs inside it. Pinned entries are bookmarks, so they do not depend on groups at all: a Space whose group is gone still shows every pinned entry, closed.

**The user acts on groups in Chrome's own tab strip.** Chrome lets the user click a chip, drag tabs between groups, rename, recolour, ungroup or close a group. The spike showed only the chip click (spike §2: a click on a chip expands that Space's tabs); the rest is Chrome's ordinary behaviour, **to verify in the build**. What the extension does with each is settled in choices 1 to 3 below.

- Activating a tab of another Space, by a click in the strip or by any other way, switches to that Space (ARC-107's rule), and the leaving Space's group collapses.
- Closing a group closes its tabs: bound entries show as closed, temporary tabs leave the list, as when the user closes them one by one.

**Chrome restart.** Group ids are "unique within a browser session" (API docs), so the extension cannot keep a group by its id. With Chrome's "Continue where you left off", Chrome reopens the tabs and their groups with title, colour and collapsed state, under new ids (verified in the build, ARC-143). At start the adapter matches each group to the Space whose name is the group's title, and when two Spaces share a name, to the one whose colour matches too; a group no Space matches stays the user's own. A matched group whose colour differs from its Space's takes the Space's colour again: Chrome may have saved it before the adapter coloured it (ARC-160). Bindings come back as today: by URL within the Space (ARC-32), here within the Space's group. Without "Continue where you left off", Chrome opens a new tab page alone; it joins the active Space, and every pinned entry shows as closed. Chrome's saved tab groups, which keep a closed group for later, are **to verify by hand**: the extension API cannot open them and the headless Chrome has no tab strip to try them in (ARC-143). The adapter is ready for them: a group Chrome creates with a title, as a reopened group comes, joins the Space of that name when the Space has no group in its window yet; a group the user makes comes without a title and stays the user's. Chrome restores groups open, which is no click on a chip: the adapter reports a group as opened only after it saw the group collapsed (ARC-162).

## Logins

Spaces of one Chrome profile share logins (owner's answer ARC-129). The spike's runs show why: every normal tab shares one cookie store and one `localStorage`, there is no extension API for profiles, and a cookie swap misses site storage and leaks into open tabs (spike §1). So the extension says so plainly, once where Spaces are made and once in the setup, and does not promise what Firefox promises.

What changes in the side panel, against `docs/design/sidebar.md`'s words:

| Words | Where | Notes |
| --- | --- | --- |
| Spaces in Chrome share your logins. To keep logins apart, use a separate Chrome profile. | New Space and Edit Space cards: grey line under the colour dots (frame `new-space`) | Chrome only |
| Its tabs close. | Delete Space confirmation: first line, in place of Firefox's "Its tabs close, and you are logged out of every site you used in it." (frame `confirm-delete-space`) | Chrome only: deleting a Space deletes no container, so no login goes |

What the setup page says is step 5 of the guided setup below.

The website's install page for Chrome repeats the setup step's two sentences when Chrome has a release; until then the website shows Firefox only (GENESIS.md, "Releases and website").

## The side panel

The sidebar becomes Chrome's side panel (`side_panel.default_path`, permission `sidePanel`): the same Svelte page, with the same state from the core over the same port. `wxt build -b chrome` already maps the `sidepanel` entrypoint to `side_panel` (spike §6).

**What it shows.** Everything the Firefox sidebar shows: the header with address field, copy and reload, the Space's name, the pinned tree, the temporary tabs, the Space icons at the bottom. Chrome opens it 360 px wide, on the right, and only the user changes its width or side (spike §3); the panel's layout already fits 288 px, so it only gets wider. The frames draw it at 360 px.

**How it opens.**

- **The key** of the suggested command "Open the sidebar" (Keys, below). A keyboard command counts as the user action that `sidePanel.open()` needs (spike §3: "Open with a key").
- **The toolbar button.** `sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` makes a click on the extension's button toggle the panel (verified in the build, ARC-144: a real click on the pinned button opens the panel, and a second click closes it). Chrome keeps extension buttons in its Extensions menu until the user pins one to the toolbar, so the setup's first step asks for that.
- **Never by itself.** `sidePanel.open()` without a user action is refused (spike §3), so the panel cannot open at Chrome's start or in a new window.

**Across tabs and windows.** The panel stays open, without reloading, while the user switches tabs (spike §3), and also across a Space switch. It belongs to one window: a second window has no panel until the user opens it there, with the same key or button (spike §3, "Every window"; frame `second-window`). A panel in the second window shows the same active Space, since the active Space is one for the whole browser, as in Firefox.

**The keyboard.** When the panel opens, its page has the focus but no field in it does (spike §3). The panel keeps that: no field takes the keyboard on opening, as Firefox's sidebar does today.

**Who closes it.** The user, with Chrome's close button on the panel, the same key or the toolbar button. All state stays in the service worker and in storage, so a closed panel loses nothing (GENESIS.md, platform constraints; spike §6, the service worker).

## Keys

Chrome refuses to load an extension that suggests more than four keys (spike §4). From the manifest, Chrome assigned only keys it does not use itself: in the spike's runs only Ctrl+Shift+Y and Alt+Shift+Y were assigned, and every product key stayed empty, Alt+Shift+C (Firefox's copy key) and Ctrl+Shift+L (the command bar's) included (spike §4, "Chrome does not assign a suggested key it uses itself"). A key the user binds on `chrome://extensions/shortcuts` beats Chrome's own action, even ⌘D, ⌘T and ⌘L, and the extension cannot set a key itself: Chrome has no `commands.update()` (spike §4). Ctrl+Tab cannot be bound at all (spike §4), so requirement 8's recent order is dropped in Chrome (owner's answer ARC-131).

### The suggested keys

The manifest suggests two keys, the two the spike saw Chrome assign. The other two places stay empty (choice 4).

| Command | Description in Chrome's shortcut page | Windows and Linux | macOS | Why this command | Spike evidence |
| --- | --- | --- | --- | --- | --- |
| `open-side-panel` | Open the sidebar | Ctrl+Shift+Y | ⌘⇧Y (`Command+Shift+Y`) | The panel cannot open itself (spike §3); without a key, only the toolbar button opens it | Ctrl+Shift+Y assigned from the manifest on Linux, and `sidePanel.open()` works from its command (spike §3, §4). macOS **to verify in the build** |
| `copy-url` | Copy the current URL | Alt+Shift+Y | ⌥⇧Y (`Alt+Shift+Y`) | Requirement 7 is a Must, and Firefox's Alt+Shift+C stayed empty in Chrome | Alt+Shift+Y assigned from the manifest on Linux (spike §4). macOS and Windows **to verify in the build** |

On macOS a manifest's `Ctrl` stands for ⌘ and `Alt` for ⌥, as in Firefox; the spike did not check that mapping on macOS (spike §4), so it is **to verify in the build** too. Where Chrome leaves a suggested key empty on some system, nothing breaks: the command stays, with no key, and the setup step lists it with the keys to bind.

Copy URL keeps ⌥⇧C as its key in the setup's list, for users who want Firefox's key: the shortcut page accepts Alt+Shift+C, and bound, the press goes to the extension (spike §4).

### What the user binds

Every other product key waits for the user. ⌘D is not on the list: pinning works with Chrome's own bookmark star, as in Firefox, because Chrome put the ⌘D bookmark into a Space folder in the run and the extension can react to `bookmarks.onCreated` (spike §4, "What it means for each key"). Binding ⌘D would take Chrome's star away and with it the panel in which the user unpins (ARC-13), so the setup does not ask for it.

| Command | Description | macOS | Windows | Linux | When the setup lists it |
| --- | --- | --- | --- | --- | --- |
| `switch-space-1` … `switch-space-9` | Switch to Space 1 … 9 | ⌃1 … ⌃9 (Control) | Alt+1 … Alt+9 | Ctrl+1 … Ctrl+9 | Always |
| `copy-url` | Copy the current URL | ⌥⇧Y, or ⌥⇧C as in Firefox | Alt+Shift+Y, or Alt+Shift+C | Alt+Shift+Y, or Alt+Shift+C | Only while it has no key |
| `open-side-panel` | Open the sidebar | ⌘⇧Y | Ctrl+Shift+Y | Ctrl+Shift+Y | Only while it has no key |
| `open-command-bar` | Open the command bar | ⌘L | Ctrl+L | Ctrl+L | Only while the experimental feature "command-bar" is on |

The Space keys are Firefox's per system (ARC-15), so a user of both browsers keeps them. Bound, they replace Chrome's own Ctrl+1…9 tab selection (spike §4), which collapsed groups break anyway: Ctrl+5 on a collapsed tab does nothing (spike §2). In Chrome, ⌘L bound to the command bar replaces the address bar's key everywhere, not only in web pages as in Firefox (ARC-82, ARC-94); the address bar stays one click away, and the command bar shows the current address (ARC-124). The command bar is experimental, so only users who turned it on are asked.

The setup step reads `commands.getAll()` and shows next to each command whether it has a key yet, so the user sees what is left. Its words are step 4 of the guided setup below.

## Copy URL

**An offscreen document writes the clipboard** (permission `offscreen`, reason `CLIPBOARD`). On the copy key the worker reads the active tab's URL, opens the offscreen document if it is not open, and sends it the URL; the document writes it and stays open for the next copy (ARC-145). The side panel shows "Link copied" under its copy button when it is open (sidebar.md, frame 6).

Why not the other ways:

- **The worker cannot:** `navigator.clipboard.writeText()` there fails with "Write permission denied" (spike §6).
- **The side panel can only while it is open,** and only in its own window (spike §3). The copy key is a Must (requirement 7) and must work with the panel closed. So the panel writes only for its own copy button, as the Firefox sidebar does today (ARC-38), and the key goes through the offscreen document.

How the offscreen page writes, as seen in the build (ARC-145): `navigator.clipboard.writeText()` fails there with "Document is not focused", and `document.execCommand("copy")` on a text field, as Chrome's docs show for this case, works only with the `clipboardWrite` permission, which the owner approved on 2026-12-21 (ARC-157). The document opens on the first copy and stays open while Chrome keeps it, so later copies wait for no new document; the PR measures the time from key press to clipboard against principle 5's 100 ms.

## The guided setup for Chrome

The setup page opens once after install and again from the options page, as in Firefox (requirement 12, `docs/design/setup.md`). It changes no setting itself. Firefox's steps 1 to 4 and 6 do not apply: Chrome has no vertical tabs setting to point at (none found by the spike, spike §6's list of Chrome's APIs has nothing for it), no recent-order setting for Ctrl+Tab (spike §4), and, by choice 5, no new tab page of the extension's. Chrome's names in the steps are **to verify in the build** against a Chrome stable in English; the spike ran Chrome for Testing 158 on Linux only (spike, "How it was tested").

| # | Step | Shown in |
| --- | --- | --- |
| 1 | Pin the extension's button | Every build |
| 2 | Open the sidebar | Every build |
| 3 | Put the sidebar on the left | Every build |
| 4 | Bind your keys | Every build |
| 5 | Spaces share your logins | Every build |
| 6 | Pin a tab with Chrome's bookmark star | Every build |
| 7 | Keep your tabs when Chrome restarts | Every build |
| 8 | One channel per Chrome profile | Alpha and beta only |

Every word of the steps; the heading, intro, buttons and closing words are setup.md's with "Firefox" read as "Chrome":

| Words | Where | Notes |
| --- | --- | --- |
| Set up Chrome for Browse-like-with-Arc | Heading on every screen | |
| A few of Chrome's own settings give it Arc's layout. This page changes none of them: you make each change yourself, and you can skip any step. | Under the heading | |
| To open this guide again, type chrome://extensions in the address bar, click Details under Browse-like-with-Arc, then Extension options, and click “Open the setup guide”. You can close this tab now. | Under "You're all set" and "Setup skipped" | Chrome's names **to verify in the build** |
| Pin the extension's button | Step 1: title | |
| A click on it opens and closes your sidebar. | Step 1: why | |
| Toolbar → Extensions (the puzzle piece) → the pin next to Browse-like-with-Arc | Step 1: place | |
| Open the sidebar | Step 2: title | |
| Your Spaces, pinned tabs and temporary tabs live in the sidebar. Chrome opens it once per window, when you ask. | Step 2: why | spike §3: the panel cannot open itself, and is per window |
| Keyboard → ⌘⇧Y on macOS, Ctrl+Shift+Y on Windows and Linux | Step 2: place | The suggested key |
| Toolbar → the extension's button | Step 2: place | |
| In a new window, open it the same way. | Step 2: note | |
| Put the sidebar on the left | Step 3: title | |
| Arc keeps its sidebar on the left. Chrome puts it on the right unless you change it. | Step 3: why | spike §3: the extension cannot move the panel |
| Settings → Appearance → Side panel position → Show on left | Step 3: place | Chrome's names **to verify in the build** |
| Bind your keys | Step 4: title | The owner's name for the step (ARC-131) |
| Chrome lets an extension suggest only a few keys. Give the others their keys on Chrome's shortcut page. | Step 4: why | spike §4 |
| Open Chrome's shortcut page | Step 4: the button that opens `chrome://extensions/shortcuts` | spike §4: `tabs.create` opens it |
| On the page, find Browse-like-with-Arc. Click the pencil next to each command below and press its keys. | Step 4: note | Chrome's pencil button **to verify in the build** |
| The table of what the user binds (Keys, above), for the user's system: the command's description, its keys, and “Done” or “Not set yet” | Step 4: the list | Read from `commands.getAll()` each time the page gets the focus |
| Done | Step 4: next to a command that has a key | |
| Not set yet | Step 4: next to a command that has none | |
| A key you give a command here replaces what Chrome does with it. | Step 4: note | spike §4: a bound key beats Chrome |
| Spaces share your logins | Step 5: title | Owner's answer ARC-129 |
| In Chrome, all Spaces of a profile share your logins: sign in to a site in one Space and you are signed in to it in every Space. | Step 5: why | |
| To keep work and private life apart, give each its own Chrome profile and install Browse-like-with-Arc in each. | Step 5: why, second line | |
| Toolbar → your profile picture → Add Chrome profile | Step 5: place | Chrome's names **to verify in the build** |
| Each profile has its own window, its own Spaces and pinned tabs, and its own settings. The sidebar's Space icons switch only between the Spaces of one profile. | Step 5: note | spike §1, option B |
| Pin a tab with Chrome's bookmark star | Step 6: title | |
| Bookmark a tab and it becomes a pinned tab of the active Space. | Step 6: why | |
| Keyboard → ⌘D on macOS, Ctrl+D on Windows and Linux | Step 6: place | |
| Address bar → the star | Step 6: place | |
| Chrome's bubble names the folder it saves to, but the bookmark lands in the Space's folder. To unpin, click the star on a pinned tab and choose “Remove”. | Step 6: note | spike §4; Chrome's words **to verify in the build** |
| Keep your tabs when Chrome restarts | Step 7: title | |
| With this, Chrome reopens your tabs and their Spaces after a restart, as Arc did. | Step 7: why | Groups restored: **to verify in the build** |
| Settings → On startup → Continue where you left off | Step 7: place | |
| Run one channel per Chrome profile | Step 8: title | Alpha and beta only |
| Alpha, beta and the stable version all use the same “Spaces” bookmark folder, so only one of them may run in a Chrome profile. | Step 8: why | As in Firefox |
| Address bar → chrome://extensions | Step 8: place | |
| Keep one Browse-like-with-Arc on there, and turn off or remove the others. | Step 8: note | |

Built (ARC-149): the steps are `src/entrypoints/setup/chrome-steps.ts`, the key list `chrome-keys.ts` and `KeyList.svelte`; the core answers `setupKeys` with the commands to list. Chrome's names in the steps were checked only in Chrome for Testing 158 on Linux; a stable Chrome in English is **to verify by hand** in the alpha.

## The Chrome manifest

The Chrome build is the same WXT project built with `-b chrome` (spike §6), with a manifest of its own where the browsers differ. The four new permissions are the owner's (ARC-132); every other one is the Firefox build's, approved in ARC-11, ARC-34 and ARC-75. Firefox's `contextualIdentities` and `tabHide` are unknown to Chrome (spike §6), and `cookies` only opened tabs in a container, which Chrome has not, so all three are left out.

```json
{
  "manifest_version": 3,
  "name": "Browse-like-with-Arc",
  "description": "Brings the Arc browser's sidebar workflow to Chrome.",
  "minimum_chrome_version": "134",
  "background": { "service_worker": "background.js" },
  "side_panel": { "default_path": "sidepanel.html" },
  "action": { "default_title": "Browse-like-with-Arc" },
  "options_ui": { "page": "options.html" },
  "permissions": ["bookmarks", "tabs", "tabGroups", "storage", "scripting", "search", "sidePanel", "offscreen", "favicon"],
  "host_permissions": ["<all_urls>"],
  "web_accessible_resources": [{ "resources": ["overlay.html"], "matches": ["<all_urls>"] }],
  "commands": {
    "open-side-panel": {
      "description": "Open the sidebar",
      "suggested_key": { "default": "Ctrl+Shift+Y", "mac": "Command+Shift+Y" }
    },
    "copy-url": {
      "description": "Copy the current URL",
      "suggested_key": { "default": "Alt+Shift+Y" }
    },
    "open-command-bar": { "description": "Open the command bar" },
    "switch-space-1": { "description": "Switch to Space 1" },
    "switch-space-9": { "description": "Switch to Space 9" }
  }
}
```

`switch-space-2` to `switch-space-8` are written like 1 and 9 and left out above for length. No `chrome_url_overrides`: see choice 5.

| Permission | What needs it | Approved |
| --- | --- | --- |
| `bookmarks` | The Spaces' folders and pinned entries (requirements 1, 3, 9); "Other bookmarks" found by `folderType: "other"` (spike §5) | ARC-11 |
| `tabs` | Tabs' URLs, titles and favicons, to list temporary tabs, find bound tabs and follow drift (requirements 2, 4); `lastAccessed` for the clean-up (requirement 11) | ARC-11 |
| `tabGroups` | One group per Space: create, name, colour, collapse, expand (spike §2, option A) | ARC-132 |
| `storage` | `storage.local` for Spaces, bindings, settings; `storage.session` for the map of groups to Spaces, which survives a stopped worker (spike §6) | ARC-11 |
| `scripting` | The command bar's overlay and its ⌘L script (ARC-94), and a pinned tab's name as the page title (ARC-76); Chrome has `scripting.registerContentScripts` (spike §6) | ARC-75 |
| `search` | The address field's search with the default engine: Chrome's `search.query` (spike §6) | ARC-34 |
| `sidePanel` | The sidebar (requirement 1; spike §3) | ARC-132 |
| `offscreen` | Copy URL's clipboard write (requirement 7; spike §6) | ARC-132 |
| `clipboardWrite` | The offscreen document's `execCommand("copy")` for Copy URL: without a user action in the document, Chrome copies only with it (seen in the build, ARC-145) | ARC-157 |
| `favicon` | A closed pinned entry's and a visited page's favicon through `_favicon/` (spike §5), turned into a small data: image as ARC-68 and ARC-100 keep them | ARC-132 |

`host_permissions: <all_urls>` is the Firefox build's, for `scripting` (ARC-75). `minimum_chrome_version` 134 is the oldest Chrome that has everything the plan uses: `bookmarks` `folderType` (134, spike §5), `action.openPopup` (127, API docs), `tabs.lastAccessed` (121, API docs), `sidePanel.open` (116, spike §3). Only Chrome 158 was run (spike, "How it was tested"); older versions are **to verify in the build** if the owner wants them tested.

## Requirements in Chrome

| # | Requirement | In Chrome | How, or why |
| --- | --- | --- | --- |
| 1 | Bookmark sidebar | Changed | Chrome's side panel instead of Firefox's sidebar: 360 px, on the right unless the user moves it, opened by key or button, per window (spike §3) |
| 2 | Temporary tabs | Changed | A Space's tabs are its group's tabs; new tabs join the active Space's group (spike §2). ⌘T is Chrome's own new tab, moved into the Space (choice 5) |
| 3 | Pin with ⌘D | As in Firefox | Chrome's star, then the extension moves the bookmark into the Space's folder (spike §4) |
| 4 | Drift | As in Firefox | `tabs.onUpdated` filtered in the listener, since Chrome's takes no filter (spike §6) |
| 5 | Split pair | Dropped | Dropped in both browsers by the owner on 2026-12-02 (ARC-121) |
| 6 | Sidebar header | As in Firefox | No limit found (spike, requirements table); other extensions' buttons stay in Chrome's toolbar |
| 7 | Copy URL | Changed | Suggested key Alt+Shift+Y (⌥⇧Y), the user may bind Alt+Shift+C; written through an offscreen document (spike §4, §6) |
| 8 | Recent-use switching | Dropped in part | Ctrl+Tab cannot be taken and Chrome has no recent-order setting (spike §4); dropped by the owner (ARC-131). Chrome's Ctrl+Tab goes in strip order and stays in the active Space, because it skips collapsed groups (spike §2) |
| 9 | Spaces | Changed | One tab group per Space (ARC-130). Logins are shared between the Spaces of a profile; separation through Chrome profiles (ARC-129, spike §1). Ctrl+1…9 are bound by the user (spike §4) |
| 10 | Command bar | Changed | The overlay as in Firefox (spike §6); ⌘L only once the user binds it (spike §4); no new tab page (choice 5) |
| 11 | Temporary tab clean-up | As in Firefox | `tabs.lastAccessed` exists since Chrome 121 (API docs); the spike did not test it (spike, requirements table): **to verify in the build** |
| 12 | Guided setup | Changed | Chrome's own steps, above; Firefox's layout steps do not apply (spike §3, §4) |
| 13 | Experimental features | As in Firefox | No limit found (spike, requirements table) |

## Adapter plan

The core stays shared; only adapters differ (principle 6). Chrome 158 has the `browser` namespace (spike §6) and WXT's `browser` import covers older versions, so most of `src/adapters/firefox/` runs in Chrome unchanged. The plan moves those files to `src/adapters/shared/`, keeps the Firefox-only ones in `src/adapters/firefox/`, and adds `src/adapters/chrome/` with the Chrome counterparts. The lint rule that keeps `browser` inside `src/adapters/` already covers all three.

| Firefox adapter | Chrome | What the Chrome one does |
| --- | --- | --- |
| `containers.ts` (`contextualIdentities`) | New: `space-groups.ts` | Implements `ContainerAdapter` for groups: `create` returns a stable id of its own (`space:<uuid>`) and makes no group yet; `update` renames and recolours the Space's open groups; `remove` forgets the id; `exists` is true while the id is known. Keeps the map of group id to Space id per window in `storage.session` (spike §6) and rebuilds it at browser start by title and colour |
| `tabs.ts`, `tab-list.ts` | New | `open(url, spaceId)` creates the tab and groups it into the Space's group in that window, creating the group with name and colour; a tab's `containerId` is its group's Space id, or `chrome-ungrouped`, Chrome's counterpart of `firefox-default`. `onUpdated` without a filter (spike §6), and also fires when a tab's `groupId` changes |
| `tab-visibility.ts` (`tabs.hide`, `tabs.show`) | New | `hide` collapses the groups of the given tabs, `show` expands them; a tab is `hidden` while its group is collapsed (spike §2) |
| `visits.ts` | New, small | The same listeners without `tabs.onUpdated`'s filter (spike §6) |
| `copy-url.ts` | New | The offscreen document (Copy URL, above) |
| `sidebar.ts` (`sidebarAction`) | New | `sidePanel`: the panel's port, and `setPanelBehavior` for the toolbar button (spike §3) |
| `commands.ts` (`commands.update`, `onChanged`) | New | `shortcuts()` from `commands.getAll()`; `setShortcut` cannot exist (spike §4), see core change 3 |
| `search.ts` (`search.get`, `search.search`) | New | `search.query({ text, tabId })`; `defaultEngine()` returns undefined, since Chrome has no `search.get` (spike §6) |
| `command-bar-page.ts` (the toolbar popup where the overlay cannot run) | New | The toolbar button opens the panel, so the popup opens through `action.setPopup` and `action.openPopup()` (spike §6 lists `action.openPopup`; that it opens on demand while the button's own click toggles the panel is **to verify in the build**) |
| `bookmarks.ts` | Shared, one change | `otherBookmarksId()` finds the folder by `folderType: "other"`, not by id (spike §5): see core change 4 |
| `images.ts` | Shared, one addition | A favicon through `_favicon/?pageUrl=…&size=32` (spike §5) when no data: image is kept, scaled with `OffscreenCanvas` in the worker (spike §6) |
| `storage.ts`, `lifecycle.ts`, `pages.ts`, `options.ts`, `build.ts`, `page-title.ts`, `tab-titles.ts`, `command-bar.ts`, `command-bar-overlay.ts`, `command-key.ts`, `command-bar-overlay-names.ts` | Shared | Same calls in both browsers (spike §6 found them in Chrome 158) |

**Core changes the spike found**, each small and each tested in both browsers:

1. **Adoption moves, or reopens.** The core reopens an outside tab in the Space's container (ARC-43). A new adapter call `adopt(tabId, spaceContainerId)` does that in Firefox and groups the tab in Chrome, with no reload (spike §2: new tabs land outside every group). The core's rules for which tab is adopted stay; Chrome adopts only at a tab's creation and at start, never a tab the user took out of a group (choice 3).
2. **A tab can change Space.** In Firefox a tab's container never changes; in Chrome a drag moves a tab to another group. The core treats a tab whose `containerId` changed as closed in its old Space and opened in its new one; a bound tab keeps its binding only within its Space (choice 3).
3. **Keys only the user can set.** `CommandAdapter` says whether keys can be set. Where they cannot (Chrome, spike §4), a settings import (ARC-112) leaves keys as they are and its report names the keys to bind on Chrome's shortcut page. Built (ARC-147): `CommandAdapter.shortcutsPage` names the page; the import's result then carries `keysToBind`, each with the description `commands.getAll()` gives, in Chrome's order of the commands. The options page's words for it are option A of ARC-158, which the owner chose on 2026-12-21.
4. **"Other bookmarks" by folder type.** `otherBookmarksId()` looks for `folderType: "other"` (spike §5). When an account copy and a local copy both exist (spike §5: "zero, one or multiple nodes of each folder type"), the one that already holds "Spaces" wins, else the account copy (`syncing: true`), so the Spaces follow the user's Chrome sync as they follow Firefox Sync.
5. **Words per browser.** The few sentences that differ (Logins, above) come from the build's browser (WXT's `import.meta.env.BROWSER`), as the channel's words do (ARC-41).
6. **Colours.** The core keeps Firefox's colour names; the Chrome adapter maps them (Spaces as tab groups, above). The side panel draws the dot in the Chrome colour.

## Build and tests

**Build.** `pnpm build:chrome` runs `wxt build -b chrome` and writes `.output/chrome-mv3` (spike §6). `wxt.config.ts` gives the Chrome manifest its own commands and permissions where the browsers differ, so Chrome loads it (spike §6: as built today, Chrome refuses eleven suggested keys). The release scripts gain a Chrome zip for each channel; signing and the Chrome Web Store listing are the owner's (GENESIS.md, "Reserved for the owner") and come after the build tickets.

**Tests.**

- **Unit tests** stay as they are: the core is tested without a browser. The Chrome adapter's own logic (group-to-Space map, colour map, matching at start) gets unit tests with a fake `chrome` namespace.
- **Browser tests in Chrome:** a harness of its own under `tests/chrome/`, with Playwright's `chromium.launchPersistentContext()` and `--load-extension`, in Chrome's new headless mode (`channel: "chromium", headless: true`), which loads extensions where Playwright's default headless shell does not (spike §6, Tests). `serviceWorker.evaluate()` reaches the worker; pages reach the side panel by its URL (spike §6). `pnpm test:chrome` runs them.
- **Keys and the side panel's user action** need a headed Chrome with real key presses (Xvfb, a window manager and `xdotool`, as the spike ran: spike, "How it was tested"). Those few tests run in CI under Xvfb in a job of their own, or by hand with `docs/testing.md`'s steps; ticket C2 below decides which after measuring their time.
- **Playwright** becomes a pinned dev dependency, and CI caches its Chromium download (spike §6). Chrome for Testing is close to Chrome stable but not it (spike, "How it was tested").
- **`pnpm gates`** adds `build:chrome` and `test:chrome` once the harness lands, so no PR breaks either browser.
- **CI** builds both browsers on every PR and runs both browser suites; the alpha release attaches the Chrome zip next to the Firefox file.

## Build tickets

Proposed for pm to file, in this order; each is small and ends with the gate green. Tickets 3 to 9 depend on 1 and 2; the rest may run side by side where they touch different files.

| # | Ticket | Acceptance |
| --- | --- | --- |
| C1 | Chrome build that loads | `pnpm build:chrome` makes a package that Chrome 158 loads without errors: its own manifest (above), at most four suggested keys, no Firefox-only permission; the core starts (no filter on `tabs.onUpdated`, spike §6) |
| C2 | Chrome test harness | `pnpm test:chrome` runs a first test in new headless Chrome (spike §6) in CI; `docs/testing.md` says how to run it; the headed key tests' place decided |
| C3 | Adapters split | `src/adapters/shared/` holds the calls both browsers have; Firefox's tests still pass; no behaviour changes |
| C4 | Spaces as tab groups | A Space's tabs live in its group, named and coloured as the Space; a switch expands, activates, collapses in under 100 ms on 500 entries; tests in Chrome |
| C5 | New tabs join the active Space | A tab opened outside every group moves into the active Space's group without a reload; the adoption setting turns it off; natively pinned, incognito and user-made groups are left alone |
| C6 | Groups after a restart | After a Chrome restart with "Continue where you left off", groups are matched to Spaces by title and colour and bound tabs come back; checks the restored-groups fact |
| C7 | The side panel | The sidebar opens as Chrome's side panel by key and by toolbar button, in every window, with the same state |
| C8 | Copy URL in Chrome | Alt+Shift+Y copies the active tab's URL through an offscreen document within 100 ms; the panel shows "Link copied" when open |
| C9 | "Other bookmarks" and favicons in Chrome | "Spaces" is made under the folder of type "other", account copy first; a closed entry's favicon comes from `_favicon` as a data: image |
| C10 | Keys only the user sets | The settings import in Chrome leaves keys alone and names the keys to bind |
| C11 | Chrome's words | The New Space, Edit Space and Delete Space words of Logins, above, in the Chrome build only |
| C12 | Guided setup for Chrome | The eight steps above, with "Bind your keys" reading `commands.getAll()`; checks Chrome's names on a stable Chrome |
| C13 | The user's moves in the tab strip | What choices 1 to 3 decide: a chip opened, a tab dragged between groups, a group renamed |
| C14 | Command bar in Chrome | The overlay on ⌘L once bound; the popup where the page refuses the overlay; behind the same flag |
| C15 | Chrome alpha | Each product-changing merge attaches a Chrome zip to the alpha release; the website lists it once the owner wants it shown |

## Frames

The frames in [`chrome.html`](chrome.html) draw what is new in Chrome. Everything else in the panel looks as `sidebar.html` draws it, at 360 px instead of 288 px. Facts behind each frame: the tab strip with collapsed groups (spike §2, screenshots `linux-chrome-158-groups-*.png`), the side panel on the right (spike §3, `linux-chrome-158-side-panel.png`), per-window panels (spike §3).

| Frame | What it shows |
| --- | --- |
| `tab-strip-groups` | Chrome's tab strip: the active Space "Work" open, the Spaces "Personal" and "Reading" as collapsed chips in their colours, and a tab outside every group about to join "Work" |
| `side-panel` | A Chrome window: the tab strip and the side panel on the right, 360 px, with the active Space, its pinned tabs and temporary tabs, and the Space dots in the groups' colours |
| `second-window` | A second window: the same tab strip, no panel, and the toolbar button that opens it there |
| `confirm-delete-space` | Deleting a Space in Chrome: "Its tabs close." with the red line on pinned tabs |
| `new-space` | The New Space card with Chrome's nine colours and the grey line on shared logins |
| `setup-keys` | The setup step "Bind your keys": the button to Chrome's shortcut page and the list with Done and Not set yet |

## Choices the owner decided

Each is something a user sees that the four answers of 2026-12-11 left open. The owner chose A in each on 2026-12-11 (ARC-137); the other options stay here with the reasons against them.

### 1. A click on another Space's chip in the tab strip

The chip expands that Space's tabs in the strip (spike §2). The panel still shows the active Space.

- **A.** The click switches to that Space, as a click on its dot in the panel does: its last used tab becomes active and the leaving Space's group collapses.
- **B.** The group stays open and nothing else happens until the user clicks one of its tabs; that click switches Space (ARC-107).
- **C.** The extension collapses the group again at once.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). It keeps one rule, only the active Space's group is open, which also keeps Ctrl+Tab inside the active Space (spike §2), and it makes the chips a second Space switcher, which is how a user will read them. B leaves two groups open and Ctrl+Tab then runs through both. C fights the user's click.

### 2. A group renamed or recoloured in Chrome's tab strip

- **A.** The Space follows: it takes the group's new name or colour, as if edited in the panel; the Space's bookmark folder takes the name too.
- **B.** The extension sets the group back to the Space's name and colour.
- **C.** Nothing: the group and the Space differ until the next change in the panel.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). The group's title is what the extension matches after a restart (Spaces as tab groups, above), so a Space and its group that keep one name survive restarts; B fights the user, and C breaks the match after a restart.

### 3. A tab dragged out of its Space's group

- **A.** Into another Space's group: it becomes that Space's tab. A temporary tab is listed there; a bound tab loses its binding, its pinned entry stays in its own Space and shows as closed, and the tab is a temporary tab of the new Space. Out of every group: the tab is outside every Space and not listed, and the extension does not move it back.
- **B.** The extension moves the tab back into its Space's group.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). The user moved the tab on purpose; no bookmark is touched (principle 1), and adoption never undoes the user's move (core change 1).

Built (ARC-150): choices 1 to 3 through `ContainerAdapter.onOpened` and `onChanged` and `TabAdapter.onContainerChanged`. A selected tab dragged into another Space's group brings that Space along, as any selected tab of another Space does (ARC-107). The Chrome tests make each change through the tabGroups and tabs API, since a test cannot click Chrome's tab strip; a real chip click and drag are **to verify by hand** in the alpha.

### 4. The two free places for suggested keys

The spike saw Chrome assign only Ctrl+Shift+Y and Alt+Shift+Y (spike §4); this design uses both.

- **A.** Leave the third and fourth places empty; every other key goes to "Bind your keys".
- **B.** Suggest Ctrl+Shift+L for the command bar, as in Firefox (ARC-82), though Chrome left it empty on Linux; it may be assigned on macOS or Windows (**to verify in the build**).
- **C.** Suggest two Space keys on keys Chrome may leave free, such as Alt+Shift+1 and Alt+Shift+2 (**to verify in the build**); they differ from Firefox's Space keys.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). A suggested key Chrome leaves empty helps nobody, and Space keys that differ from Firefox's confuse users of both browsers. The setup step makes binding the rest one page away.

### 5. ⌘T: Chrome's new tab page or the extension's

In Firefox, ⌘T opens the extension's new tab page, which is the command bar when the experimental feature is on (ARC-82, ARC-95). In Chrome, a new tab page of the extension's keeps the keyboard in the address bar, not in the page's field, and Chrome adds a footer with the extension's name and "Customize Chrome"; installing it shows the warning "Replace the page you see when opening a new tab" (spike §5). The manifest declares it for every user, so a flag cannot turn it off.

- **A.** No new tab page of the extension's in Chrome: ⌘T opens Chrome's own new tab page, which joins the active Space (Spaces as tab groups, above). The command bar opens on ⌘L once bound.
- **B.** The extension's new tab page, as in Firefox, for every Chrome user, with the warning at install and the address bar keeping the keyboard.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). It asks for nothing at install, keeps Chrome's page and search as the user knows them, and the command bar, a Could and experimental, stays reachable on ⌘L.

### 6. The Space dots' colours

Chrome's group colours are close to Firefox's container colours but not the same (cyan for turquoise, grey for toolbar).

- **A.** The panel draws each Space's dot in its group's Chrome colour, so the dot and the chip match.
- **B.** The panel keeps Firefox's container colours in both browsers.

**Decided:** A, by Carsten on 2026-12-11 (ARC-137). In Chrome the user sees the chips and the dots side by side; they should match. Built (ARC-148): the dots take Chrome's group colours in its light and dark scheme (CSS `light-dark()`); the Space card offers all nine with Chrome's names, grey ("toolbar") last, which the Chrome adapter's `pickableColors` lets the core accept.
