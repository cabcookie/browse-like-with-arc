// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import CommandBar from "../../src/command-bar/CommandBar.svelte";
import type { SearchResult } from "../../src/core/visits/search";
import { mountAlone, press, type } from "../sidebar/mount";
import { FakeBarChannel, settle } from "./fake-bar-channel";

// The command bar opened on a page (ARC-124, choice 28): the field shows the
// page's address, wholly selected, so the first key typed replaces it. While
// the address is unchanged the bar lists nothing and Enter closes it, leaving
// the page as it is; once edited, the bar searches and opens as ever.

const ADDRESS = "https://example.org/club/news";
const news: SearchResult = { kind: "tab", tabId: 12, title: "Club news", url: ADDRESS, opens: "focusTab" };

async function barOn(address: string | undefined) {
  const channel = new FakeBarChannel();
  channel.state = { on: true, space: "Work", engine: "DuckDuckGo", address };
  channel.answer = () => [news];
  const close = vi.fn();
  const mounted = mountAlone(CommandBar, { channel, mac: false, onclose: close });
  await settle();
  const field = mounted.$<HTMLInputElement>("input")!;
  const rows = () => mounted.$$('[role="option"]');
  return { ...mounted, channel, close, field, rows };
}

describe("the command bar opened on a page", () => {
  it("shows the page's whole address in the field, wholly selected, with the keyboard in it", async () => {
    const { field } = await barOn(ADDRESS);

    expect(field.value).toBe(ADDRESS);
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, ADDRESS.length]);
  });

  it("selects the whole address again whenever its page gets the focus", async () => {
    const { field } = await barOn(ADDRESS);
    field.setSelectionRange(3, 3);

    window.dispatchEvent(new FocusEvent("focus"));

    expect([field.selectionStart, field.selectionEnd]).toEqual([0, ADDRESS.length]);
  });

  it("lists nothing while the address is unchanged, as the empty bar (choice 32)", async () => {
    const { rows, channel } = await barOn(ADDRESS);

    expect(rows()).toEqual([]);
    expect(channel.searches).toEqual([]);
  });

  it("closes on Enter while the address is unchanged, opening nothing", async () => {
    const { field, channel, close } = await barOn(ADDRESS);

    press(field, "Enter");
    await settle();

    expect(channel.opened).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
  });

  it("closes on Ctrl+Enter while the address is unchanged, opening nothing", async () => {
    const { field, channel, close } = await barOn(ADDRESS);

    press(field, "Enter", { ctrlKey: true });
    await settle();

    expect(channel.opened).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
  });

  it("searches once the address is edited, and Enter on the last line opens the edited address", async () => {
    const { field, rows, channel } = await barOn(ADDRESS);

    type(field, `${ADDRESS}/2`);
    await settle();
    expect(channel.searches).toEqual([{ query: `${ADDRESS}/2`, limit: 8 }]);
    expect(rows()).toHaveLength(2);
    press(field, "Enter", { ctrlKey: true });
    await settle();

    expect(channel.opened).toEqual([{ kind: "text", text: `${ADDRESS}/2` }]);
  });

  it("lists nothing again and closes on Enter when the edit is undone", async () => {
    const { field, rows, channel, close } = await barOn(ADDRESS);
    type(field, `${ADDRESS}/2`);
    await settle();

    type(field, ADDRESS);
    await settle();
    press(field, "Enter");
    await settle();

    expect(rows()).toEqual([]);
    expect(channel.opened).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
  });

  it("keeps what the user typed before the address arrived, drops the address and searches the typed text", async () => {
    const channel = new FakeBarChannel();
    channel.state = { on: true, space: "Work", engine: "DuckDuckGo", address: ADDRESS };
    channel.answer = () => [news];
    let arrive = () => {};
    channel.stateArrives = new Promise((done) => (arrive = done));
    const mounted = mountAlone(CommandBar, { channel, mac: false, onclose: vi.fn() });
    const field = mounted.$<HTMLInputElement>("input")!;

    type(field, "ZEB");
    arrive();
    await settle();

    expect(field.value).toBe("ZEB");
    expect(channel.searches).toEqual([{ query: "ZEB", limit: 8 }]);
    expect(mounted.$$('[role="option"]')).toHaveLength(2);
  });

  it("opens empty where the page has no address to show", async () => {
    const { field } = await barOn(undefined);

    expect(field.value).toBe("");
  });
});
