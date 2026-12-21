// The guided setup's steps in Chrome (ARC-149, docs/design/chrome.md "The
// guided setup for Chrome"): Chrome's own settings and pages, one step per
// screen. Firefox's layout steps do not apply in Chrome. Every word here is
// listed in that section of the design, for the owner to read in one place.
// Chrome's places name no versions: the design gives one place per setting.
// Chrome's steps have no drawing.

import { forChannel, type BuildChannel } from "./steps";

export type ChromeStepId =
  | "pin-button"
  | "open-sidebar"
  | "sidebar-left"
  | "bind-keys"
  | "logins"
  | "bookmark-star"
  | "keep-tabs"
  | "one-channel";

export interface ChromeSetupStep {
  id: ChromeStepId;
  title: string;
  /** What the step gives the user, in one or two lines. */
  why: string[];
  /** Where the setting is, as paths of Chrome's own names. */
  places: string[];
  /** Further lines, shown under the places. */
  notes: string[];
  /** The step lists the keys to bind, with the button to Chrome's shortcut page. */
  keys?: true;
}

const CHROME_STEPS: ChromeSetupStep[] = [
  {
    id: "pin-button",
    title: "Pin the extension's button",
    why: ["A click on it opens and closes your sidebar."],
    places: ["Toolbar → Extensions (the puzzle piece) → the pin next to Browse-like-with-Arc"],
    notes: [],
  },
  {
    id: "open-sidebar",
    title: "Open the sidebar",
    why: [
      "Your Spaces, pinned tabs and temporary tabs live in the sidebar. Chrome opens it once per window, when you ask.",
    ],
    places: ["Keyboard → ⌘⇧Y on macOS, Ctrl+Shift+Y on Windows and Linux", "Toolbar → the extension's button"],
    notes: ["In a new window, open it the same way."],
  },
  {
    id: "sidebar-left",
    title: "Put the sidebar on the left",
    why: ["Arc keeps its sidebar on the left. Chrome puts it on the right unless you change it."],
    places: ["Settings → Appearance → Side panel position → Show on left"],
    notes: [],
  },
  {
    id: "bind-keys",
    title: "Bind your keys",
    why: [
      "Chrome lets an extension suggest only a few keys. Give the others their keys on Chrome's shortcut page.",
    ],
    places: [],
    notes: [
      "On the page, find Browse-like-with-Arc. Click the pencil next to each command below and press its keys.",
      "A key you give a command here replaces what Chrome does with it.",
    ],
    keys: true,
  },
  {
    id: "logins",
    title: "Spaces share your logins",
    why: [
      "In Chrome, all Spaces of a profile share your logins: sign in to a site in one Space and you are signed in to it in every Space.",
      "To keep work and private life apart, give each its own Chrome profile and install Browse-like-with-Arc in each.",
    ],
    places: ["Toolbar → your profile picture → Add Chrome profile"],
    notes: [
      "Each profile has its own window, its own Spaces and pinned tabs, and its own settings. The sidebar's Space icons switch only between the Spaces of one profile.",
    ],
  },
  {
    id: "bookmark-star",
    title: "Pin a tab with Chrome's bookmark star",
    why: ["Bookmark a tab and it becomes a pinned tab of the active Space."],
    places: ["Keyboard → ⌘D on macOS, Ctrl+D on Windows and Linux", "Address bar → the star"],
    notes: [
      "Chrome's bubble names the folder it saves to, but the bookmark lands in the Space's folder. To unpin, click the star on a pinned tab and choose “Remove”.",
    ],
  },
  {
    id: "keep-tabs",
    title: "Keep your tabs when Chrome restarts",
    why: ["With this, Chrome reopens your tabs and their Spaces after a restart, as Arc did."],
    places: ["Settings → On startup → Continue where you left off"],
    notes: [],
  },
  {
    id: "one-channel",
    title: "Run one channel per Chrome profile",
    why: [
      "Alpha, beta and the stable version all use the same “Spaces” bookmark folder, so only one of them may run in a Chrome profile.",
    ],
    places: ["Address bar → chrome://extensions"],
    notes: ["Keep one Browse-like-with-Arc on there, and turn off or remove the others."],
  },
];

/** Chrome's steps for a build: one channel per profile only in alpha and beta. */
export const chromeSetupSteps = (channel: BuildChannel): ChromeSetupStep[] => CHROME_STEPS.filter(forChannel(channel));
