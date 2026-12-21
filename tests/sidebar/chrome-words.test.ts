// @vitest-environment happy-dom
import { flushSync } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SidebarState } from "../../src/core/sidebar/state";
import { click, render, settle } from "./fake-channel";
import { type } from "./mount";
import { spaceInUse } from "./states";

// Chrome's words and colours in the side panel (ARC-148, docs/design/chrome.md
// "Logins" and choice 6): Spaces in Chrome share their logins, so the Space
// cards say so and the delete confirmation promises no logout; the dots take
// the Chrome colours of the Spaces' tab groups. The build's browser
// (import.meta.env.BROWSER) decides; Firefox's words and colours stay.

const LOGINS = "Spaces in Chrome share your logins. To keep logins apart, use a separate Chrome profile.";

afterEach(() => vi.unstubAllEnvs());

async function panel(browser: "chrome" | "firefox", pinned = 0, state: SidebarState = spaceInUse()) {
  vi.stubEnv("BROWSER", browser);
  const rendered = await render(state);
  rendered.channel.answer = (request) => (request.type === "spacePinnedCount" ? pinned : undefined);
  const dialog = () => rendered.$(".dialog");
  const lines = () => [...(dialog()?.querySelectorAll("p") ?? [])].map((p) => p.textContent);
  const colour = (element: Element | null | undefined) => (element as HTMLElement).style.getPropertyValue("--c");
  const swatch = (name: string) => rendered.$$(".dialog [role=radio]").find((s) => s.getAttribute("title") === name);
  const menuOn = (name: string) => {
    rendered
      .$(`nav .space[title='${name}']`)!
      .dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 100, clientY: 500 }));
    flushSync();
  };
  const item = (label: string) => rendered.$$("[role=menu] [role=menuitem]").find((i) => i.textContent === label);
  return { ...rendered, dialog, lines, colour, swatch, menuOn, item, type };
}

describe("in Chrome", () => {
  it("says under the New Space card's dots that Spaces share logins", async () => {
    const view = await panel("chrome");

    click(view.$("nav .space.add"));

    expect(view.lines()).toEqual([LOGINS]);
    expect(view.dialog()?.querySelector(".swatches + p.hint")?.textContent).toBe(LOGINS);
  });

  it("says it on the Edit Space card too", async () => {
    const view = await panel("chrome");

    view.menuOn("Club");
    click(view.item("Edit Space…"));

    expect(view.lines()).toEqual([LOGINS]);
  });

  it("promises no logout when a Space is deleted", async () => {
    const view = await panel("chrome", 2);

    view.menuOn("Club");
    click(view.item("Delete Space…"));
    await settle();

    expect(view.lines()).toEqual(["Its tabs close.", "Its 2 pinned tabs are deleted with it. You cannot undo this."]);
  });

  it("offers Chrome's nine group colours with Chrome's names, grey last", async () => {
    const view = await panel("chrome");

    click(view.$("nav .space.add"));
    const swatches = view.$$(".dialog [role=radio]");
    const names = ["Blue", "Cyan", "Green", "Yellow", "Orange", "Red", "Pink", "Purple", "Grey"];
    expect(swatches.map((s) => s.getAttribute("title"))).toEqual(names);
    click(swatches.at(-1));
    view.type(view.$<HTMLInputElement>(".dialog input"), "Errands");
    click(view.$$(".dialog .buttons button").find((b) => b.textContent === "Create Space"));

    expect(view.channel.sent.at(-1)).toEqual({ type: "newSpace", name: "Errands", color: "toolbar" });
  });

  it("starts the Edit Space card of a grey Space at grey", async () => {
    const state = spaceInUse();
    const view = await panel("chrome", 0, {
      ...state,
      spaces: state.spaces.map((space) => (space.name === "Club" ? { ...space, color: "toolbar" as const } : space)),
    });

    view.menuOn("Club");
    click(view.item("Edit Space…"));

    expect(view.$(".dialog [role=radio][aria-checked=true]")?.getAttribute("title")).toBe("Grey");
  });

  it("draws the dots in the Chrome colours of the Spaces' groups, in light and dark", async () => {
    const view = await panel("chrome");

    expect(view.colour(view.$("nav .space[title='Club']"))).toBe("light-dark(#fa903e, #fcad70)");
    click(view.$("nav .space.add"));
    expect(view.colour(view.swatch("Cyan"))).toBe("light-dark(#007b83, #78d9ec)");
    expect(view.colour(view.swatch("Blue"))).toBe("light-dark(#1a73e8, #8ab4f8)");
  });
});

describe("in Firefox", () => {
  it("keeps the cards without a line on logins, the logout warning, and the container colours", async () => {
    const view = await panel("firefox");

    click(view.$("nav .space.add"));
    expect(view.lines()).toEqual([]);
    expect(view.colour(view.swatch("Turquoise"))).toBe("#00c79a");
    click(view.$$(".dialog .buttons button").find((b) => b.textContent === "Cancel"));

    view.menuOn("Club");
    click(view.item("Delete Space…"));
    await settle();
    expect(view.lines()).toEqual(["Its tabs close, and you are logged out of every site you used in it."]);
    expect(view.colour(view.$("nav .space[title='Club']"))).toBe("#ff9f00");
  });
});
