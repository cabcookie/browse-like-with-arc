import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "wxt";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Builds the Firefox extension into a temporary folder and reads what Firefox
// would read: the manifest and the sidebar's page.
describe("the Firefox build", () => {
  const outDir = mkdtempSync(join(tmpdir(), "arc-build-"));
  let manifest: Record<string, unknown>;
  let outputDir: string;

  beforeAll(async () => {
    const output = await build({ outDir });
    outputDir = join(outDir, "firefox-mv3");
    expect(output.manifest).toBeDefined();
    manifest = JSON.parse(
      readFileSync(join(outputDir, "manifest.json"), "utf8"),
    ) as Record<string, unknown>;
  });

  afterAll(() => rmSync(outDir, { recursive: true, force: true }));

  it("is a Manifest V3 extension named Browse-like-with-Arc", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe("Browse-like-with-Arc");
  });

  it("has the owner's icon (ARC-170) for the add-on, its toolbar button and its sidebar, each size a square PNG of that size", () => {
    const icons = { "16": "icon/16.png", "32": "icon/32.png", "48": "icon/48.png", "96": "icon/96.png", "128": "icon/128.png" };
    expect(manifest.icons).toEqual(icons);
    expect((manifest.action as { default_icon?: unknown }).default_icon).toEqual({ "16": "icon/16.png", "32": "icon/32.png" });
    expect((manifest.sidebar_action as { default_icon?: unknown }).default_icon).toEqual({ "16": "icon/16.png", "32": "icon/32.png" });
    for (const [size, file] of Object.entries(icons)) {
      const png = readFileSync(join(outputDir, file));
      expect(png.subarray(1, 4).toString(), file).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([Number(size), Number(size)]);
    }
  });

  it("supports Firefox 140 and newer", () => {
    expect(manifest.browser_specific_settings).toMatchObject({
      gecko: { strict_min_version: "140.0" },
    });
  });

  it("asks only for the permissions its features need: those approved in ARC-11, tabHide, approved in ARC-16, search, approved in ARC-34, scripting, approved in ARC-75, and clipboardWrite, approved in ARC-127", () => {
    expect([...((manifest.permissions as string[] | undefined) ?? [])].sort()).toEqual([
      "bookmarks",
      "clipboardWrite",
      "contextualIdentities",
      "cookies",
      "scripting",
      "search",
      "storage",
      "tabHide",
      "tabs",
    ]);
  });

  it("asks for the host permission <all_urls> at install, approved in ARC-75, so a pinned tab shows its entry's name", () => {
    expect(manifest.host_permissions).toEqual(["<all_urls>"]);
  });

  it("asks for no optional permission", () => {
    for (const key of ["optional_permissions", "optional_host_permissions"]) {
      const value = manifest[key] as unknown[] | undefined;
      expect(value ?? [], key).toEqual([]);
    }
  });

  it("opens a sidebar panel that shows the extension's name", () => {
    const sidebar = manifest.sidebar_action as { default_panel?: string };
    expect(sidebar?.default_panel).toBeTruthy();
    const page = readFileSync(
      join(outputDir, sidebar.default_panel as string),
      "utf8",
    );
    expect(page).toContain("<title>Browse-like-with-Arc</title>");
    expect(page).toMatch(/<script[^>]+type="module"/);
  });

  it("declares nine commands that switch Spaces, with each platform's default key (ARC-15)", () => {
    const commands = manifest.commands as Record<string, unknown> | undefined;
    const expected = Object.fromEntries(
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [
        `switch-space-${n}`,
        {
          description: `Switch to Space ${n}`,
          suggested_key: {
            default: `Ctrl+${n}`,
            mac: `MacCtrl+${n}`,
            windows: `Alt+${n}`,
            linux: `Ctrl+${n}`,
          },
        },
      ]),
    );
    const spaceKeys = Object.fromEntries(
      Object.entries(commands ?? {}).filter(([name]) => name.startsWith("switch-space-")),
    );
    expect(spaceKeys).toEqual(expected);
  });

  it("declares the command that copies the current URL, on Option+Shift+C (Alt+Shift+C on Windows and Linux) (ARC-14)", () => {
    const commands = manifest.commands as Record<string, unknown> | undefined;
    // In a manifest, Alt is the Option key on macOS.
    expect(commands?.["copy-url"]).toEqual({
      description: "Copy the current URL",
      suggested_key: { default: "Alt+Shift+C" },
    });
  });

  it("declares the command that opens the command bar, on ⌘⇧L (Ctrl+Shift+L on Windows and Linux) (ARC-91, choice 28)", () => {
    const commands = manifest.commands as Record<string, unknown> | undefined;
    // In a manifest, Ctrl is the Command key on macOS.
    expect(commands?.["open-command-bar"]).toEqual({
      description: "Open the command bar",
      suggested_key: { default: "Ctrl+Shift+L" },
    });
  });

  it("shows the command bar as the popup of its toolbar button, which sits in the navbar (ARC-91, choice 30)", () => {
    const action = manifest.action as { default_popup?: string; default_area?: string; default_title?: string };
    expect(action).toMatchObject({ default_area: "navbar", default_title: "Command bar" });
    expect(action.default_popup).toBeTruthy();
    const page = readFileSync(join(outputDir, action.default_popup as string), "utf8");
    expect(page).toContain("<title>Command bar</title>");
    expect(page).toMatch(/<script[^>]+type="module"/);
  });

  it("makes its own page the new tab page, titled “New tab”, through chrome_url_overrides (ARC-95, choice 29)", () => {
    const overrides = manifest.chrome_url_overrides as { newtab?: string } | undefined;
    expect(overrides?.newtab).toBeTruthy();
    const page = readFileSync(join(outputDir, overrides!.newtab!), "utf8");
    expect(page).toContain("<title>New tab</title>");
    expect(page).toMatch(/<script[^>]+type="module"/);
  });

  it("runs a background script", () => {
    expect(manifest.background).toMatchObject({
      scripts: [expect.stringMatching(/background\.js$/)],
    });
  });
});
