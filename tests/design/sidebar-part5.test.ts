import { describe, expect, it } from "vitest";

import { choice, frame, frameRows, readMockup, readProposal } from "./sidebar-doc";
import { tableWords, visibleWords } from "./sidebar-text";

// ARC-78: the command bar (requirement 10), the clean-up setting (requirement
// 11) and the Experimental features section (requirement 13), drawn as frames
// 27 and on, with choices 28 and on, for the owner to decide.
const read = readMockup;

describe("docs/design/sidebar.html, part 5", () => {
  it("numbers the new frames 27 to 33, in the frames table", () => {
    expect(frameRows().map(([n]) => n).slice(0, 33)).toEqual(
      Array.from({ length: 33 }, (_, i) => i + 1),
    );
  });

  it("shows the empty command bar over the dimmed page, naming the active Space", () => {
    const html = frame(read(), "bar-empty");
    expect(html).toMatch(/class="bar-scrim"/);
    expect(html).toMatch(/class="bar" role="dialog" aria-label="Command bar"/);
    expect(visibleWords(html)).toEqual(["Command bar", "Search “{space}” or enter an address"]);
  });

  it("shows the three kinds of result and the last line while typing", () => {
    const words = visibleWords(frame(read(), "bar-results"));
    for (const word of ["Pinned tab", "Open tab", "Visited", "Search “{text}” with {engine}", "⌘↵"]) {
      expect(words).toContain(word);
    }
    expect(frame(read(), "bar-results")).toMatch(/class="result selected"/);
  });

  it("says when nothing matches, and keeps the last line", () => {
    const words = visibleWords(frame(read(), "bar-no-result"));
    expect(words).toContain("Nothing in “{space}” matches.");
    expect(words).toContain("Search “{text}” with {engine}");
    expect(words).not.toContain("Pinned tab");
  });

  it("shows the same bar as the new tab page, with no page under it", () => {
    const html = frame(read(), "bar-new-tab");
    expect(html).toMatch(/class="new-tab-page"/);
    expect(html).not.toMatch(/bar-scrim/);
    expect(visibleWords(html)).toContain("Search “{space}” or enter an address");
  });

  it("falls back to the toolbar button's popup, where an address opens as typed", () => {
    const html = frame(read(), "bar-popup");
    expect(html).toMatch(/class="toolbar"/);
    expect(html).toMatch(/class="popup"/);
    const words = visibleWords(html);
    expect(words).toContain("Command bar (⌘⇧L)");
    expect(words).toContain("Open {address}");
  });

  it("offers the clean-up periods, 12 hours, 24 hours and 7 days, or never", () => {
    expect(visibleWords(frame(read(), "cleanup-periods"))).toEqual([
      "After 12 hours",
      "After 24 hours",
      "After 7 days",
      "Never",
    ]);
    expect(frame(read(), "options-part5")).toMatch(/role="combobox"[^>]*>After 7 days</);
  });

  it("shows the Experimental features switch, its list, the empty list and the beta link", () => {
    const on = frame(read(), "options-part5");
    expect(on).toMatch(/role="checkbox" aria-checked="true" aria-labelledby="experimental-label"/);
    expect(on).toMatch(/class="feature-list"/);
    const off = frame(read(), "options-part5-empty");
    expect(off).toMatch(/role="checkbox" aria-checked="false" aria-labelledby="experimental-off-label"/);
    expect(visibleWords(off)).toContain("This version has no experimental features.");
    for (const html of [on, off]) {
      expect(visibleWords(html)).toContain("Experimental features");
      expect(visibleWords(html)).toContain("Try new features earlier in the beta");
    }
  });

  it("lists every new word with where it shows", () => {
    const rows = tableWords(readProposal());
    for (const word of [
      "Command bar",
      "Command bar (⌘⇧L)",
      "Search “{space}” or enter an address",
      "Pinned tab",
      "Open tab",
      "Visited",
      "Search “{text}” with {engine}",
      "Open {address}",
      "⌘↵",
      "Nothing in “{space}” matches.",
      "Close unused temporary tabs",
      "After 7 days",
      "Never",
      "Forget visited pages",
      "Experimental features",
      "This version has no experimental features.",
      "Try new features earlier in the beta",
    ]) {
      expect(rows.find((row) => row.word === word)?.where ?? "").not.toBe("");
    }
  });
});

describe("docs/design/sidebar.md, choices 28 and on", () => {
  it.each(Array.from({ length: 12 }, (_, i) => 28 + i))(
    "lists choice %i with its alternative and a recommendation",
    (n) => {
      expect(choice(n)).toMatch(/alternative/i);
      expect(choice(n)).toMatch(/recommend/i);
    },
  );

  it("names the key that opens the overlay, and what becomes of Firefox's ⌘L", () => {
    const text = choice(28);
    expect(text).toMatch(/⌘L/);
    expect(text).toMatch(/⌘⇧L/);
    expect(text).toMatch(/Ctrl\+Shift\+L/);
    expect(text).toMatch(/focusURLBar|focus(es)? the address bar/i);
  });

  it("says the overlay and the popup open with the current address, selected, as the owner changed it (ARC-124)", () => {
    const text = choice(28);
    expect(text).toMatch(/open the bar with the current page's address/i);
    expect(text).toMatch(/selected/i);
    expect(text).not.toMatch(/same empty bar/);
    expect(text).toMatch(/2026-12-11 \(ARC-124\)/);
    const row = readProposal().match(/^\| 27 \|.*$/m)?.[0] ?? "";
    expect(row).toMatch(/the current page's address, selected/i);
  });

    it("says how results are ranked and how many are shown", () => {
    const text = choice(31);
    expect(text).toMatch(/\b8\b/);
    expect(text).toMatch(/open tab/i);
    expect(text).toMatch(/visited/i);
  });

  it("covers the whole keyboard of the bar", () => {
    const text = choice(33);
    for (const key of ["↑", "↓", "Enter", "⌘Enter", "Esc"]) expect(text).toContain(key);
  });

  it("says what Esc and a click outside do, and what no result shows", () => {
    const text = choice(34);
    expect(text).toMatch(/Esc/);
    expect(text).toMatch(/click outside/i);
    expect(text).toMatch(/Nothing in/);
  });

  it("gives the clean-up setting's default, and what the sidebar shows before a tab closes", () => {
    expect(choice(36)).toMatch(/default/i);
    expect(choice(36)).toMatch(/7 days/);
    expect(choice(37)).toMatch(/sidebar shows nothing/i);
  });

  it("says plainly whether the clean-up needs the alarms permission", () => {
    const text = choice(38);
    expect(text).toMatch(/`alarms`/);
    expect(text).toMatch(/no install warning/i);
    expect(text).toMatch(/owner/i);
  });

  it("states every permission part 5 needs", () => {
    const section = (readProposal().split(/^## Permissions for part 5$/m)[1] ?? "").split(/^## /m)[0]!;
    for (const name of ["`alarms`", "`history`", "`activeTab`", "`<all_urls>`", "`scripting`", "chrome_url_overrides"]) {
      expect(section).toContain(name);
    }
  });
});
