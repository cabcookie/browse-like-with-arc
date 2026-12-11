import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFirefox, type Firefox, type Page } from "./harness";

// The extension's keys while a field in a web page has the keyboard (ARC-123).
// On macOS, Option with a letter or digit types a character in a field, such
// as "Ç" for Option+Shift+C, and the field takes the key before Firefox fires
// the extension's command. The tests run on Linux, where Alt types nothing, so
// each page plays macOS: its field types a character for every key with Alt
// that reaches it. The script in every web page takes the key first, so the
// command runs and the field gets nothing. The command bar stays off: the keys
// work without it.
let firefox: Firefox;
let server: Server;
let origin: string;
let sidebar: Page;
let first: { id: string; containerId: string };
let second: { id: string; containerId: string };

const FIELDS: Record<string, string> = {
  input: `<input id="field">`,
  textarea: `<textarea id="field"></textarea>`,
  contenteditable: `<div id="field" contenteditable="true" style="min-height: 40px"></div>`,
};

/** What macOS does in a field: Option with a letter or digit types a character, and the field takes the key. */
const TYPES_LIKE_MACOS = `<script>
  document.getElementById("field").addEventListener("keydown", (event) => {
    if (!event.altKey || event.defaultPrevented || !/^(Key|Digit)/.test(event.code)) return;
    event.preventDefault();
    const field = event.target;
    if ("value" in field) field.value += "Ç";
    else field.textContent += "Ç";
  });
</script>`;

beforeAll(async () => {
  server = createServer((request, response) => {
    const kind = request.url!.split("/")[1]!;
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(`<!doctype html><title>${request.url}</title><body>${FIELDS[kind]}${TYPES_LIKE_MACOS}</body>`);
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  firefox = await startFirefox();
  first = (await firefox.sendToCore({ type: "createSpace", name: "Keys", color: "blue" })) as typeof first;
  second = (await firefox.sendToCore({ type: "createSpace", name: "Other", color: "red" })) as typeof second;
  await firefox.switchToEmptySpace(first);
  sidebar = await firefox.openSidebarPage();
  // The core's reports come over the sidebar port (ARC-46), next to its state.
  await sidebar.evaluate(
    "(window.reports = [], browser.runtime.connect({ name: 'sidebar' }).onMessage.addListener((m) => { if (m.type === 'linkCopied') window.reports.push(m); }), true)",
  );
});

afterAll(async () => {
  await firefox?.close();
  server?.close();
});

let pages = 0;

/** Opens a page with the field in the first Space and gives the field the keyboard, as a click into it does. */
async function pageWithField(kind: string): Promise<{ page: Page; url: string }> {
  const url = `${origin}/${kind}/${++pages}`;
  const page = await firefox.openTabIn(url, first.containerId);
  await firefox.focusPage();
  await page.evaluate(`document.getElementById("field").focus()`);
  return { page, url };
}

/**
 * The clipboard's plain text, read with the browser's privileges: Firefox
 * refuses the sidebar page's read while a web page has the keyboard.
 */
const clipboard = () =>
  firefox.runPrivileged<string>(`(() => {
    const transferable = Components.classes["@mozilla.org/widget/transferable;1"].createInstance(Components.interfaces.nsITransferable);
    transferable.init(null);
    transferable.addDataFlavor("text/plain");
    Services.clipboard.getData(transferable, Services.clipboard.kGlobalClipboard);
    const data = {};
    transferable.getTransferData("text/plain", data);
    return data.value.QueryInterface(Components.interfaces.nsISupportsString).data;
  })()`);

const typed = (page: Page) =>
  page.evaluate<string>(`(() => { const field = document.getElementById("field"); return field.value ?? field.textContent; })()`);

/** The container of the focused window's active tab: the active Space's. */
const activeContainer = () =>
  sidebar.evaluate<string>("browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => tab.cookieStoreId)");

describe.each(Object.keys(FIELDS))("while %s has the keyboard", (kind) => {
  it("Copy URL's key copies the page's URL, and the field types nothing", async () => {
    const { page, url } = await pageWithField(kind);
    await sidebar.evaluate("(window.reports = [], navigator.clipboard.writeText('copied before'))", { userActivation: true });

    await firefox.pressKey("Alt+Shift+C");

    await expect.poll(() => sidebar.evaluate("window.reports")).toEqual([{ type: "linkCopied", url }]);
    // The script cancelled the key, so Firefox fires no command as well: the copy runs once.
    await new Promise((done) => setTimeout(done, 500));
    expect(await sidebar.evaluate("window.reports")).toEqual([{ type: "linkCopied", url }]);
    expect(await clipboard()).toBe(url);
    expect(await typed(page)).toBe("");
    await page.close();
  });

  it("a Space key the user set with Option switches the Space, and the field types nothing", async () => {
    await sidebar.evaluate(`browser.commands.update({ name: "switch-space-3", shortcut: "Alt+Shift+3" }).then(() => true)`);
    const { page } = await pageWithField(kind);
    // The script reads the key from storage.local once the core stored it.
    await expect
      .poll(() => sidebar.evaluate(`browser.storage.local.get("pageKeys").then((s) => s.pageKeys?.commands["switch-space-3"])`))
      .toBe("Alt+Shift+3");

    await firefox.pressKey("Alt+Shift+3");

    await expect.poll(activeContainer).toBe(second.containerId);
    expect(await typed(page)).toBe("");
    await firefox.sendToCore({ type: "switchSpace", spaceId: first.id });
    await expect.poll(activeContainer).toBe(first.containerId);
    await page.close();
  });
});
