import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// ARC-136: the Chrome design for the owner's approval, docs/design/chrome.md,
// with its frames in docs/design/chrome.html.
const DESIGN = "docs/design/chrome.md";
const MOCKUP = "docs/design/chrome.html";
const design = () => readFileSync(DESIGN, "utf8");
const mockup = () => readFileSync(MOCKUP, "utf8");

/** The text of the `## {heading}` section, up to the next `## `. */
const section = (heading: string): string => {
  const parts = design().split(/^## /m);
  return parts.find((part) => part.startsWith(`${heading}\n`)) ?? "";
};

/** The JSON of the manifest that the section "The Chrome manifest" proposes. */
const manifest = (): { permissions?: string[]; commands?: Record<string, { suggested_key?: unknown }> } => {
  const json = section("The Chrome manifest").match(/```json\n([\s\S]*?)\n```/)?.[1];
  return json ? (JSON.parse(json) as ReturnType<typeof manifest>) : {};
};

/** The numbers of GENESIS.md's requirements table. */
const requirementNumbers = (): number[] =>
  [...readFileSync("factory/GENESIS.md", "utf8").matchAll(/^\| (\d+) \| /gm)].map((match) => Number(match[1]));

const SECTIONS = [
  "Spaces as tab groups",
  "Logins",
  "The side panel",
  "Keys",
  "Copy URL",
  "The guided setup for Chrome",
  "The Chrome manifest",
  "Requirements in Chrome",
  "Adapter plan",
  "Build and tests",
  "Build tickets",
  "Frames",
];

describe("docs/design/chrome.md", () => {
  it("exists", () => {
    expect(existsSync(DESIGN)).toBe(true);
  });

  it.each(SECTIONS)("has the section %s, which cites the spike", (heading) => {
    const text = section(heading);
    expect(text).not.toBe("");
    expect(text).toMatch(/spike §\d/);
  });

  it("names the spike it cites", () => {
    expect(design()).toContain("docs/spikes/chrome.md");
  });

  it("lists every GENESIS requirement in the requirements table", () => {
    const rows = [...section("Requirements in Chrome").matchAll(/^\| (\d+) \| /gm)].map((match) => Number(match[1]));
    expect(rows).toEqual(requirementNumbers());
  });

  it("proposes a manifest with the four permissions the owner approved and no Firefox-only one", () => {
    const permissions = manifest().permissions ?? [];
    for (const name of ["sidePanel", "tabGroups", "offscreen", "favicon"]) expect(permissions).toContain(name);
    for (const name of ["contextualIdentities", "tabHide", "cookies"]) expect(permissions).not.toContain(name);
  });

  it("says what needs each permission of the manifest", () => {
    const text = section("The Chrome manifest");
    for (const name of manifest().permissions ?? []) expect(text).toMatch(new RegExp(`^\\| \`${name}\` \\|`, "m"));
  });

  it("suggests at most four keys, as Chrome allows", () => {
    const suggested = Object.values(manifest().commands ?? {}).filter((command) => command.suggested_key);
    expect(suggested.length).toBeGreaterThan(0);
    expect(suggested.length).toBeLessThanOrEqual(4);
  });

  it("states the owner's choice in each question the owner decided (ARC-137), with its options", () => {
    const questions = section("Choices the owner decided").split(/^### /m).slice(1);
    expect(questions).toHaveLength(6);
    for (const question of questions) {
      expect(question).toMatch(/^- \*\*A[.:]/m);
      expect(question).toMatch(/^- \*\*B[.:]/m);
      expect(question).toMatch(/\*\*Decided:\*\* A, by Carsten on 2026-12-11 \(ARC-137\)\. \S/);
    }
  });

  it("leaves no question open", () => {
    expect(design()).not.toMatch(/open question|Recommendation/i);
  });

  it("marks what the spike did not check as to verify in the build", () => {
    expect(design()).toContain("to verify in the build");
  });
});

describe("docs/design/chrome.html", () => {
  it("exists", () => {
    expect(existsSync(MOCKUP)).toBe(true);
  });

  it("is static HTML and CSS: no script, nothing loaded from elsewhere", () => {
    const html = mockup();
    expect(html).not.toMatch(/<script\b/i);
    expect(html).not.toMatch(/\son\w+\s*=/i);
    expect(html).not.toMatch(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/@import/i);
  });

  it("draws the side panel at Chrome's width, 360 px", () => {
    expect(mockup()).toMatch(/--panel-width:\s*360px/);
  });

  it.each([
    ["tab-strip-groups", "the tab strip with the active Space's group open and the others collapsed"],
    ["side-panel", "the side panel in a Chrome window"],
    ["second-window", "a second window, without the panel"],
    ["confirm-delete-space", "deleting a Space, in Chrome's words"],
    ["new-space", "the New Space card, with the line on shared logins"],
    ["setup-keys", "the setup step Bind your keys"],
  ])("shows the frame %s: %s", (state) => {
    expect(mockup()).toContain(`data-state="${state}"`);
  });

  it("lists each frame in the design's frames table", () => {
    const states = [...mockup().matchAll(/data-state="([^"]+)"/g)].map((match) => match[1]);
    for (const state of states) expect(section("Frames")).toContain(`\`${state}\``);
  });
});
