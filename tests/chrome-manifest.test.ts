import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "wxt";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Builds the extension for Chrome into a temporary folder and reads the
// manifest Chrome would read: the one docs/design/chrome.md, "The Chrome
// manifest", lists (ARC-138).
describe("the Chrome build", () => {
  const outDir = mkdtempSync(join(tmpdir(), "arc-chrome-build-"));
  let manifest: Record<string, unknown>;
  let commands: Record<string, { description?: string; suggested_key?: Record<string, string> }>;

  beforeAll(async () => {
    await build({ browser: "chrome", outDir });
    manifest = JSON.parse(readFileSync(join(outDir, "chrome-mv3", "manifest.json"), "utf8")) as Record<string, unknown>;
    commands = (manifest.commands ?? {}) as typeof commands;
  });

  afterAll(() => rmSync(outDir, { recursive: true, force: true }));

  it("is a Manifest V3 extension named Browse-like-with-Arc, for Chrome 134 and newer", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe("Browse-like-with-Arc");
    expect(manifest.description).toBe("Brings the Arc browser's sidebar workflow to Chrome.");
    expect(manifest.minimum_chrome_version).toBe("134");
  });

  it("asks for the Firefox build's permissions Chrome knows, the four the owner approved in ARC-132 and clipboardWrite (ARC-157), and no Firefox-only one", () => {
    expect([...((manifest.permissions as string[] | undefined) ?? [])].sort()).toEqual([
      "bookmarks",
      "clipboardWrite",
      "favicon",
      "offscreen",
      "scripting",
      "search",
      "sidePanel",
      "storage",
      "tabGroups",
      "tabs",
    ]);
    expect(manifest.host_permissions).toEqual(["<all_urls>"]);
  });

  it("has the owner's icon (ARC-170) in every size Chrome and its Web Store use", () => {
    expect(manifest.icons).toEqual({
      "16": "icon/16.png",
      "32": "icon/32.png",
      "48": "icon/48.png",
      "96": "icon/96.png",
      "128": "icon/128.png",
    });
  });

  it("has no key only Firefox reads", () => {
    expect(manifest).not.toHaveProperty("browser_specific_settings");
    expect(manifest).not.toHaveProperty("sidebar_action");
    expect(manifest.action).not.toHaveProperty("default_area");
  });

  it("runs a service worker and shows the sidebar in Chrome's side panel", () => {
    expect(manifest.background).toEqual({ service_worker: "background.js" });
    expect(manifest.side_panel).toEqual({ default_path: "sidepanel.html" });
  });

  it("gives the toolbar button the extension's name and icon (ARC-170) and no popup, and keeps Chrome's new tab page (choice 5)", () => {
    expect(manifest.action).toEqual({
      default_title: "Browse-like-with-Arc",
      default_icon: { "16": "icon/16.png", "32": "icon/32.png" },
    });
    expect(manifest).not.toHaveProperty("chrome_url_overrides");
  });

  it("keeps the options page and the command bar's overlay page", () => {
    expect(manifest.options_ui).toMatchObject({ page: "options.html" });
    expect(manifest.web_accessible_resources).toEqual([{ resources: ["overlay.html"], matches: ["<all_urls>"] }]);
  });

  it("suggests two keys, the two Chrome assigned in the spike: the sidebar on Ctrl+Shift+Y (⌘⇧Y) and Copy URL on Alt+Shift+Y", () => {
    const suggested = Object.entries(commands).filter(([, command]) => command.suggested_key);
    expect(Object.fromEntries(suggested)).toEqual({
      "open-side-panel": {
        description: "Open the sidebar",
        suggested_key: { default: "Ctrl+Shift+Y", mac: "Command+Shift+Y" },
      },
      "copy-url": {
        description: "Copy the current URL",
        suggested_key: { default: "Alt+Shift+Y" },
      },
    });
  });

  it("declares the command bar and the nine Space commands with no key, for the user to bind", () => {
    const unbound = Object.fromEntries(Object.entries(commands).filter(([, command]) => !command.suggested_key));
    expect(unbound).toEqual({
      "open-command-bar": { description: "Open the command bar" },
      ...Object.fromEntries(
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`switch-space-${n}`, { description: `Switch to Space ${n}` }]),
      ),
    });
  });
});
