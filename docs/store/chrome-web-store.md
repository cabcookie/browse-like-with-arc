# Chrome Web Store listing

**Status: approved by the owner on 2026-12-22 (ARC-165).** The listing text is the owner's (GENESIS.md, "Reserved for the owner"). An agent drafted it from GENESIS.md and `docs/design/chrome.md`, and the owner approved it as it stands. The owner pastes it into the Chrome Web Store Developer Console; nothing here is published by the factory. A change to this text needs the owner's approval again.

Every field below names the Developer Console tab it belongs to. The limits are the store's as of December 2026.

## Store listing tab

### Name

Browse-like-with-Arc

The store takes the name from the manifest (`name`, at most 75 characters). The stable package carries exactly this (ARC-164).

### Summary

The store takes the summary from the manifest's `description`, at most 132 characters. Today's description is 51 characters:

> Brings the Arc browser's sidebar workflow to Chrome.

The owner kept today's description. A longer alternative (111 characters) stays on file; using it would mean changing `description` in `wxt.config.ts`'s Chrome manifest, in a ticket of its own:

> Arc-style Spaces and a sidebar that keeps pinned pages and open tabs in one list, built on Chrome's tab groups.

### Description

> Browse-like-with-Arc brings the Arc browser's way of working to Chrome: a sidebar that merges your pinned pages and your open tabs into one list, and Spaces that keep your areas of life apart.
>
> **Spaces.** Each Space has its own pinned pages and its own tabs. In Chrome, a Space is a tab group: switching Space opens its group and collapses the others, so the tab strip shows only what belongs together. Switch with the Space icons at the bottom of the sidebar, or with keys you choose.
>
> **Pinned pages.** Pin a page and it stays in its Space's list, open or closed. Clicking it brings back its tab, or opens it again. When a pinned tab wanders off to another page, the sidebar marks it, and one click takes it back.
>
> **Temporary tabs.** Every other tab of the Space is listed below the pinned pages, newest first. Pin one with Chrome's bookmark star or Ctrl+D (⌘D on a Mac), and it moves up without reloading. To unpin it, use the star again.
>
> **The sidebar.** Chrome's side panel shows the current address, a copy button and a reload button. Type an address or a search into the field to go there.
>
> **Copy the URL** of the current tab with one key.
>
> **Your bookmarks are the storage.** Each Space is a folder under "Spaces" in Other bookmarks, so your pinned pages stay ordinary Chrome bookmarks, and they sync if you use Chrome Sync. Bookmarks outside that folder are never touched.
>
> **Experimental features**, off until you turn them on in the settings: a command bar that searches the active Space's pinned pages, open tabs and visited pages, and a clean-up that closes temporary tabs you have not used for a while.
>
> **A guided setup** opens after install and walks you through Chrome's own settings, step by step. It changes no setting itself.
>
> **Good to know**
> - The Spaces of one Chrome profile share your logins. To keep logins apart, for example work and private, use one Chrome profile for each.
> - Chrome lets you choose an extension's keys yourself. The setup lists the keys to set on chrome://extensions/shortcuts.
> - Chrome's tab strip and address bar stay visible: no extension can hide them.
>
> **Private by design.** Nothing leaves your computer. The extension has no server, no account, no analytics and no ads. What it keeps, it keeps in your Chrome profile.
>
> Browse-like-with-Arc is an independent open-source project. It is not affiliated with or endorsed by The Browser Company, the maker of Arc.
>
> Source code and documentation: https://github.com/cabcookie/browse-like-with-arc

### Category, language, links

- Category: Productivity (Workflow & Planning).
- Language: English.
- Homepage URL: https://cabcookie.github.io/browse-like-with-arc
- Support URL: https://github.com/cabcookie/browse-like-with-arc/issues
- Graphics: see "Graphics" below.

### Graphics

The screenshots are in `docs/store/images/`, at the store's 1280 × 800 (ARC-166). The owner chooses which ones go into the listing, and in which order:

| File | What it shows |
| --- | --- |
| `1-side-panel.png` | The side panel with the Work Space: pinned pages, a folder, temporary tabs; the other Spaces' groups collapsed in the tab strip |
| `2-command-bar.png` | The command bar over a page, with a pinned page found by "ro" |
| `3-another-space.png` | The Personal Space after a switch: its own pinned pages and its own group |
| `4-setup.png` | The guided setup's first step |

`pnpm store:screenshots` takes them again, from the current Chrome build: a headed Chrome under Xvfb with demo Spaces and demo pages that a local server serves under made-up `.example` hosts, so no screenshot shows a real site or anyone's data (`tests/store/screenshots.store.ts`). It needs `xvfb-run`, ImageMagick's `import`, `xdotool` and `openbox`, as the headed Chrome tests do.

**The icon and the promo tile.** `icon-128.png` is the store's 128 × 128 icon and `promo-440x280.png` the small promo tile, both from the extension's icon: the owner's choice D, "Space dots", of 2026-12-23 (ARC-170). `node scripts/icons.mjs` renders them, and the extension's own icons in `public/icon/`, from the SVG sources in `docs/design/icon/`.

## Privacy practices tab

### Single purpose

> Organize browsing into Spaces, with a sidebar that keeps each Space's pinned pages and open tabs in one list, as the Arc browser did.

### Permission justifications

The store asks for one justification per permission. Each line says which feature needs it.

| Permission | Justification |
| --- | --- |
| `bookmarks` | Each Space and its pinned pages are stored as a bookmark folder under "Spaces" in Other bookmarks. The extension creates, reads, moves and deletes bookmarks only inside that folder, and imports an existing folder only when the user asks. |
| `tabs` | The sidebar lists the active Space's open tabs with their titles and favicons, finds the open tab of a pinned page, notices when a pinned tab navigates elsewhere, shows the current URL in the sidebar, and copies it with a key. The optional clean-up uses the time a tab was last used. |
| `tabGroups` | Each Space is one tab group: the extension creates, names and colours the group, moves new tabs into the active Space's group, and collapses the other Spaces' groups on a switch. |
| `storage` | Stores the list of Spaces, which tab belongs to which pinned page, and the user's settings, locally in the browser. Nothing is synced or sent anywhere. |
| `scripting` | Shows a pinned page's name as its tab's title, and, when the user turns the command bar on, shows the command bar over the current page and listens for the user's own command bar key in the page. |
| `search` | Text typed in the sidebar's address field, or in the command bar, that is not an address is searched with the user's default search engine. |
| `sidePanel` | The extension's main interface, the list of pinned pages and tabs, is shown in Chrome's side panel. |
| `offscreen` | Copy URL writes the address to the clipboard. The service worker cannot write the clipboard, so an offscreen document with the reason CLIPBOARD does it. |
| `clipboardWrite` | The offscreen document writes the copied URL to the clipboard after the user presses the Copy URL key. Chrome allows that write only with this permission. |
| `favicon` | Shows the site icon of a closed pinned page, and of visited pages in the command bar, through Chrome's own favicon service. |
| Host permission `<all_urls>` | Needed by `scripting`: the scripts above run in any page the user opens. They read only the page's title and the user's key presses for the extension's own keys. They store nothing from the page and send nothing anywhere. |

### Remote code

> No, I am not using remote code. All code is in the package; the extension loads no script from the network.

### Data usage

The extension collects no user data: it has no server, and nothing it handles leaves the device. Proposed answers:

- **What user data do you plan to collect from users now or in the future?** None of the boxes.
- **Certifications:** all three, as they hold:
  - I do not sell or transfer user data to third parties, outside of the approved use cases.
  - I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
  - I do not use or transfer user data to determine creditworthiness or for lending purposes.

> [!NOTE]
> **For the owner to check:** the extension stores some data locally only: the URLs and titles of open tabs, and, with the experimental command bar on, a list of pages visited per Space. Before submitting, check the store's current definition of "collect" in the Developer Console's help. If it counts data kept only on the device, tick "Web history" and "Website content" and say "stored locally, never transmitted". The privacy policy (ARC-167) says the same either way.

### Privacy policy URL

https://cabcookie.github.io/browse-like-with-arc/privacy.html (to be published in ARC-167, before the submission).

## Distribution tab

- Visibility: Public, unless the owner first wants an Unlisted entry for testing.
- Regions: all regions.
- Price: free.

## Before submitting

- The stable package `browse-like-with-arc-X.Y.Z-chrome.zip` from the tag's release (ARC-164, `docs/releases.md`).
- The graphics from ARC-166.
- The privacy page from ARC-167, live on the website.
- The review may take longer because of the host permission `<all_urls>`. The justifications above say why it is needed.
