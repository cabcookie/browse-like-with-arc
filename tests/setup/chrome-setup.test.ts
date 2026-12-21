import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KEY_WORDS, keyRows, keySystem } from "../../src/entrypoints/setup/chrome-keys";
import { chromeSetupSteps } from "../../src/entrypoints/setup/chrome-steps";
import { CHROME_WORDS, pageWords, WORDS } from "../../src/entrypoints/setup/words";

// The guided setup in Chrome (ARC-149, docs/design/chrome.md "The guided
// setup for Chrome"): Chrome's eight steps, one per screen, every word as the
// design lists it, and the key list of "Bind your keys".

const design = readFileSync("docs/design/chrome.md", "utf8");
const section = (heading: string) => design.split(`\n## ${heading}\n`)[1]!.split("\n## ")[0]!;
/** The first cells of the guided setup's word table: the words the owner approved. */
const setupWords = section("The guided setup for Chrome")
  .split("| Words | Where | Notes |")[1]!
  .split("\n")
  .filter((line) => line.startsWith("| ") && !line.startsWith("| ---"))
  .map((line) => line.split(" | ")[0]!.slice(2));

const ids = (channel: Parameters<typeof chromeSetupSteps>[0]) => chromeSetupSteps(channel).map((step) => step.id);

describe("Chrome's setup steps", () => {
  it("are the design's seven in stable and development builds, in its order", () => {
    const expected = ["pin-button", "open-sidebar", "sidebar-left", "bind-keys", "logins", "bookmark-star", "keep-tabs"];
    expect(ids("stable")).toEqual(expected);
    expect(ids("development")).toEqual(expected);
  });

  it("end with one channel per Chrome profile in alpha and beta builds", () => {
    expect(ids("alpha")).toHaveLength(8);
    expect(ids("beta").at(-1)).toBe("one-channel");
  });

  it("use only the design's words", () => {
    const shown = chromeSetupSteps("alpha").flatMap((step) => [step.title, ...step.why, ...step.places, ...step.notes]);
    expect(shown.filter((word) => !setupWords.includes(word))).toEqual([]);
  });

  it("show every step word of the design", () => {
    const shown = new Set(chromeSetupSteps("alpha").flatMap((step) => [step.title, ...step.why, ...step.places, ...step.notes]));
    const stepWords = setupWords.filter(
      (word) =>
        !Object.values(CHROME_WORDS).includes(word as never) &&
        !(Object.values(KEY_WORDS) as string[]).includes(word) &&
        !word.startsWith("The table of what the user binds"),
    );
    expect(stepWords.filter((word) => !shown.has(word))).toEqual([]);
  });

  it("list the key step's button and states with the design's words", () => {
    for (const word of Object.values(KEY_WORDS)) expect(setupWords).toContain(word);
  });
});

describe("the setup page's own words in Chrome", () => {
  it("read Chrome for Firefox in the heading, the intro and the closing words, as the design lists them", () => {
    for (const word of [CHROME_WORDS.title, CHROME_WORDS.intro, CHROME_WORDS.reopen]) expect(setupWords).toContain(word);
    expect(pageWords("chrome")).toBe(CHROME_WORDS);
    expect(pageWords("firefox")).toBe(WORDS);
    expect(pageWords(undefined)).toBe(WORDS);
  });
});

describe("the key list of Bind your keys", () => {
  it("names each command by Chrome's description, with its keys on the user's system and whether it has a key", () => {
    const rows = keyRows(
      [
        { name: "switch-space-1", set: true },
        { name: "switch-space-2", set: false },
        { name: "copy-url", set: false },
        { name: "open-side-panel", set: false },
        { name: "open-command-bar", set: false },
      ],
      "mac",
    );

    expect(rows.map(({ description, keys, state }) => [description, keys, state])).toEqual([
      ["Switch to Space 1", "⌃1 (Control)", "Done"],
      ["Switch to Space 2", "⌃2 (Control)", "Not set yet"],
      ["Copy the current URL", "⌥⇧Y, or ⌥⇧C as in Firefox", "Not set yet"],
      ["Open the sidebar", "⌘⇧Y", "Not set yet"],
      ["Open the command bar", "⌘L", "Not set yet"],
    ]);
  });

  it("gives the keys for Windows and Linux", () => {
    const keys = (system: "windows" | "linux") =>
      keyRows([{ name: "switch-space-3", set: false }, { name: "copy-url", set: false }], system).map((row) => row.keys);

    expect(keys("windows")).toEqual(["Alt+3", "Alt+Shift+Y, or Alt+Shift+C"]);
    expect(keys("linux")).toEqual(["Ctrl+3", "Alt+Shift+Y, or Alt+Shift+C"]);
  });

  it("leaves out a command it has no words for", () => {
    expect(keyRows([{ name: "_execute_action", set: false }], "linux")).toEqual([]);
  });

  it("reads the system from the platform", () => {
    expect(keySystem("MacIntel")).toBe("mac");
    expect(keySystem("Win32")).toBe("windows");
    expect(keySystem("Linux x86_64")).toBe("linux");
  });
});
