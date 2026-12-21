// The guided setup's steps (requirement 12, ARC-41): Firefox's own settings,
// one step per screen. The page changes no setting: each step says where the
// user finds it, in Firefox 140 ESR and in current Firefox. Every word here is
// listed in docs/design/setup.md, for the owner to read in one place. The
// Chrome build shows Chrome's steps instead (chrome-steps.ts, ARC-149).

/** The kind of build: a release channel, or a development build without a release tag. */
export type BuildChannel = "alpha" | "beta" | "stable" | "development";

export type StepId =
  | "vertical-tabs"
  | "collapse-tabs"
  | "show-sidebar"
  | "ctrl-tab"
  | "pinning"
  | "new-tab"
  | "one-channel";

/** The Firefox versions a place is for. */
export const BOTH = "Firefox 140 ESR and current Firefox";
export const ESR = "Firefox 140 ESR";
export const CURRENT = "Current Firefox";

/** Where a setting is, as a path of Firefox's own names. */
export interface Place {
  versions: typeof BOTH | typeof ESR | typeof CURRENT;
  path: string;
}

export interface SetupStep {
  id: StepId;
  title: string;
  /** What the step gives the user, in one or two sentences. */
  why: string;
  places: Place[];
  /** Further lines, shown under the places. */
  notes: string[];
  /** The drawing shown with the step. */
  picture: StepId;
}

const STEPS: SetupStep[] = [
  {
    id: "vertical-tabs",
    title: "Turn on vertical tabs",
    why: "Arc keeps its tabs on the side. Firefox can do the same.",
    places: [
      { versions: ESR, path: "Settings → General → Browser Layout → Vertical tabs" },
      { versions: CURRENT, path: "Settings → Tabs and browsing → Browser layout → Vertical tabs" },
    ],
    notes: [
      "Open Settings from Firefox's menu, the ☰ button at the right of the toolbar.",
      "Or right-click the tab bar and choose “Turn on Vertical Tabs”.",
    ],
    picture: "vertical-tabs",
  },
  {
    id: "collapse-tabs",
    title: "Collapse Firefox's tab list",
    why: "Collapsed, Firefox's tab list shows only icons, and this extension's sidebar gets the room.",
    places: [{ versions: BOTH, path: "Toolbar → Sidebar button, at the left → Collapse sidebar" }],
    notes: [
      "To see the tab list when the pointer is over it, right-click the tab list, choose “Customize Sidebar”, and turn on “Expand sidebar on hover”.",
      "Firefox 140 ESR lists it under “Sidebar settings”, current Firefox under “Settings”.",
    ],
    picture: "collapse-tabs",
  },
  {
    id: "show-sidebar",
    title: "Show the extension in the sidebar",
    why: "Your Spaces, pinned tabs and temporary tabs live in this extension's sidebar.",
    places: [
      { versions: BOTH, path: "Sidebar → the extension's icon, below Firefox's own tools" },
      { versions: BOTH, path: "Menu bar → View → Sidebar → Browse-like-with-Arc" },
    ],
    notes: ["Firefox adds the icon when the extension is installed. Its panel opens next to your tabs."],
    picture: "show-sidebar",
  },
  {
    id: "ctrl-tab",
    title: "Switch tabs in recently used order",
    why: "Ctrl+Tab then goes back to the tab you used last, as in Arc, and stays inside the active Space.",
    places: [
      { versions: ESR, path: "Settings → General → Tabs → Ctrl+Tab cycles through tabs in recently used order" },
      {
        versions: CURRENT,
        path: "Settings → Tabs and browsing → Tabs → Interaction → Ctrl+Tab cycles through tabs in recently used order",
      },
    ],
    notes: [],
    picture: "ctrl-tab",
  },
  {
    id: "pinning",
    title: "Pin a tab with Firefox's bookmark",
    why: "Bookmark a tab and it becomes a pinned tab of the active Space.",
    places: [
      { versions: BOTH, path: "Keyboard → ⌘D on macOS, Ctrl+D on Windows and Linux" },
      { versions: BOTH, path: "Address bar → the star" },
      { versions: BOTH, path: "Menu bar → Bookmarks → Bookmark Current Tab…" },
    ],
    notes: [
      "Firefox's panel names the folder “Bookmarks Toolbar”, but the bookmark lands in the Space's folder.",
      "To unpin, bookmark a pinned tab again and click “Remove bookmark” in the panel.",
      "On a page another Space has pinned, ⌘D or Ctrl+D edits that Space's pinned tab. To pin the page here too, right-click its tab in the sidebar and choose “Pin tab”, or drag the tab up into the pinned tabs.",
      "To bookmark without the panel, untick “Show editor when saving” in it.",
    ],
    picture: "pinning",
  },
  {
    // The extension's new tab page (ARC-95, choice 29): Firefox asks once
    // whether to keep it, the first time a new tab opens.
    id: "new-tab",
    title: "Keep the new tab page",
    why: "⌘T and Ctrl+T open this extension's new tab page in the active Space. The first time, Firefox asks whether to keep it.",
    places: [{ versions: BOTH, path: "Firefox's notice “Your new tab has changed.” → Keep Changes" }],
    notes: [
      "Do not disable the extension to undo the change: that turns off its Spaces and sidebar too, not only its new tab page.",
      "To go back to Firefox's own new tab page, open Settings → Home → New tabs and choose “Firefox Home (Default)”. Current Firefox names Home “Home and startup”. The extension stays on.",
    ],
    picture: "new-tab",
  },
  {
    id: "one-channel",
    title: "Run one channel per Firefox profile",
    why: "Alpha, beta and the stable version all use the same “Spaces” bookmark folder, so only one of them may run in a Firefox profile.",
    places: [{ versions: BOTH, path: "Address bar → about:addons → Extensions" }],
    notes: ["Keep one Browse-like-with-Arc enabled there, and disable or remove the others."],
    picture: "one-channel",
  },
];

/** Whether a build shows the step "one channel per profile": only alpha and beta, which run beside stable. */
export const forChannel = (channel: BuildChannel) => (step: { id: string }) =>
  channel === "alpha" || channel === "beta" || step.id !== "one-channel";

/** The steps for a build: one channel per profile only in alpha and beta, which run beside stable. */
export const setupSteps = (channel: BuildChannel): SetupStep[] => STEPS.filter(forChannel(channel));
