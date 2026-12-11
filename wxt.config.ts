import { defineConfig } from "wxt";
import { CHANNELS, NAME } from "./scripts/release/channels.mjs";
import { parseTag } from "./scripts/release/version.mjs";
import { COMMAND_BAR_COMMAND } from "./src/core/command-bar/popup";
import { COPY_URL_COMMAND } from "./src/core/copy-url/copy-url";
import { SPACE_KEY_COUNT, spaceKeyCommand } from "./src/core/spaces/keys";

/**
 * The release a build is for: the tag in ARC_RELEASE (v0.1.0-alpha.4), or
 * none for a development build, which has no add-on id and the version in
 * package.json.
 */
const release = () => {
  const tag = process.env.ARC_RELEASE;
  if (!tag) return null;
  const parsed = parseTag(tag);
  if (!parsed) {
    throw new Error(`ARC_RELEASE="${tag}" is no release tag such as v0.1.0-alpha.4`);
  }
  return parsed;
};

/**
 * One command per Space position, with the owner's default keys (ARC-15):
 * Control+n on macOS, Alt+n on Windows, where Firefox keeps Ctrl+n for its
 * tabs, and Ctrl+n on Linux. The user changes them in Firefox's Manage
 * Extension Shortcuts page, which shows the descriptions.
 */
const spaceKeyCommands = () =>
  Object.fromEntries(
    Array.from({ length: SPACE_KEY_COUNT }, (_, i) => i + 1).map((n) => [
      spaceKeyCommand(n),
      {
        description: `Switch to Space ${n}`,
        suggested_key: { default: `Ctrl+${n}`, mac: `MacCtrl+${n}`, windows: `Alt+${n}`, linux: `Ctrl+${n}` },
      },
    ]),
  );

// The Firefox build, Manifest V3 (factory/decisions, ARC-1).
export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-svelte"],
  browser: "firefox",
  manifestVersion: 3,
  // No auto-imports: every use of `browser` must be an explicit import, so the
  // lint rule that keeps it inside src/adapters/ can see it.
  imports: false,
  // The setup page shows the one-channel step only in alpha and beta (ARC-41).
  vite: () => ({
    define: { __ARC_CHANNEL__: JSON.stringify(release()?.channel ?? "development") },
  }),
  manifest: () => {
    const current = release();
    const channel = current && CHANNELS[current.channel];
    return {
      name: channel ? channel.name : NAME,
      description: "Brings the Arc browser's sidebar workflow to Firefox.",
      ...(current && { version: current.version }),
      // The keyboard commands: the Space keys (ARC-36), declared with
      // spaceKeyCommands() above, copying the current URL, and the command bar.
      commands: {
        ...spaceKeyCommands(),
        // Requirement 7 (ARC-38), with the owner's default key (ARC-14):
        // Option+Shift+C on macOS, where a manifest's Alt is Option, and
        // Alt+Shift+C on Windows and Linux.
        [COPY_URL_COMMAND]: {
          description: "Copy the current URL",
          suggested_key: { default: "Alt+Shift+C" },
        },
        // The command bar's popup (ARC-91, choice 28): ⌘⇧L on macOS, where a
        // manifest's Ctrl is Command, and Ctrl+Shift+L on Windows and Linux.
        // A command of its own, not _execute_action, so the key does nothing
        // while the experimental feature is off.
        [COMMAND_BAR_COMMAND]: {
          description: "Open the command bar",
          suggested_key: { default: "Ctrl+Shift+L" },
        },
      },
      // Approved by the owner in ARC-11; each feature adds only what it needs.
      // Spaces (ARC-19): their bookmark folders, their containers, their layout.
      // Pinned entries and temporary tabs (ARC-20, ARC-21): `cookies` opens a
      // tab in its Space's container; `tabs` reads tabs' URLs, titles and
      // favicons, to find bound tabs after a restart and list temporary tabs.
      // Recent-use switching (ARC-39): `tabHide` hides the other Spaces' tabs,
      // so Firefox's Ctrl+Tab stays in the active Space; approved in ARC-16.
      // The address field (ARC-50): `search` runs a search with the user's
      // default engine for text that is no address; approved in ARC-34.
      // A pinned tab's name (ARC-76): `scripting` with the host permission
      // `<all_urls>`, granted at install, let a script in a bound tab show its
      // entry's name as the page's title; approved by the owner in ARC-75.
      // Copy URL in a text field (ARC-123): `clipboardWrite` lets the
      // background script write the clipboard after the script in the page
      // took the key, which Firefox ESR 140 refuses without it; approved by
      // the owner in ARC-127.
      permissions: [
        "bookmarks",
        "clipboardWrite",
        "contextualIdentities",
        "cookies",
        "scripting",
        "search",
        "storage",
        "tabHide",
        "tabs",
      ],
      host_permissions: ["<all_urls>"],
      // The command bar over a web page (ARC-94): the page loads the bar's page
      // in the overlay's iframe. No permission; each install's address is random.
      web_accessible_resources: [{ resources: ["overlay.html"], matches: ["<all_urls>"] }],
      browser_specific_settings: {
        gecko: {
          // Each channel is its own add-on (scripts/release/channels.mjs).
          ...(channel && { id: channel.id }),
          ...(channel?.update_url && { update_url: channel.update_url }),
          strict_min_version: "140.0",
          // Nothing leaves the device (GENESIS.md, principle 3).
          data_collection_permissions: { required: ["none"] },
        },
      },
    };
  },
  hooks: {
    "build:manifestGenerated": (_wxt, manifest) => {
      // WXT takes the sidebar's title from its page's <title>; it carries the
      // add-on's name, with the stage in alpha and beta (ARC-29).
      if (manifest.sidebar_action) manifest.sidebar_action.default_title = manifest.name;
      // WXT drops version_name for Firefox; the build keeps it for the Chrome
      // port, though Firefox ignores it (docs/releases.md).
      const current = release();
      if (current && current.versionName !== current.version) {
        manifest.version_name = current.versionName;
      }
    },
  },
});
