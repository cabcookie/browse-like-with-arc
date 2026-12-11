import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFirefox, type Firefox, type Page } from "./harness";

// The Space keys while a field in a web page has the keyboard (ARC-123). On
// macOS the field takes Control+1…9 before Firefox fires the extension's
// command (the owner's report), and Option with a letter or digit even types a
// character there. The tests run on Linux, where the field takes neither, so
// each page plays macOS: its field takes every key with Control or Alt and a
// letter or digit that reaches it, and types a character for the ones with
// Alt. The script in every web page takes the Space keys first, so the Space
// switches and the field gets nothing. Copy URL's key stays Firefox's command
// until the owner's answer in ARC-127. The command bar stays off: the keys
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

/**
 * What a field does on macOS: it takes a key with Control or Option and a
 * letter or digit, and Option types a character.
 */
const TAKES_KEYS_LIKE_MACOS = `<script>
  document.getElementById("field").addEventListener("keydown", (event) => {
    if (!(event.altKey || event.ctrlKey) || event.defaultPrevented || !/^(Key|Digit)/.test(event.code)) return;
    event.preventDefault();
    if (!event.altKey) return;
    const field = event.target;
    if ("value" in field) field.value += "Ç";
    else field.textContent += "Ç";
  });
</script>`;

beforeAll(async () => {
  server = createServer((request, response) => {
    // A page under /plain/ has a field as Linux has it, which takes none of these keys.
    const match = /^\/(plain\/)?([a-z]+)\//.exec(request.url!);
    // Anything else, such as the favicon Firefox asks for, is not here.
    if (!match || !(match[2]! in FIELDS)) return void response.writeHead(404).end();
    const [, plain, kind] = match;
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(`<!doctype html><title>${request.url}</title><body>${FIELDS[kind!]}${plain ? "" : TAKES_KEYS_LIKE_MACOS}</body>`);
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
async function pageWithField(kind: string, { plain = false } = {}): Promise<{ page: Page; url: string }> {
  const url = `${origin}/${plain ? "plain/" : ""}${kind}/${++pages}`;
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

/** Waits until the script in pages can know the Space key, which the core stores for it. */
const storedSpaceKey = (shortcut: string) =>
  expect
    .poll(() => sidebar.evaluate(`browser.storage.local.get("pageKeys").then((s) => s.pageKeys?.commands["switch-space-3"])`))
    .toBe(shortcut);

/** Presses the key in a field of the first Space, and checks that it switched to the other Space and the field got nothing. */
async function switchesInField(kind: string, combo: string): Promise<void> {
  const { page } = await pageWithField(kind);

  await firefox.pressKey(combo);

  await expect.poll(activeContainer).toBe(second.containerId);
  expect(await typed(page)).toBe("");
  await firefox.sendToCore({ type: "switchSpace", spaceId: first.id });
  await expect.poll(activeContainer).toBe(first.containerId);
  await page.close();
}

describe.each(Object.keys(FIELDS))("while %s has the keyboard", (kind) => {
  it("the Space key switches the Space, and the field gets nothing", async () => {
    await storedSpaceKey("Ctrl+3");

    await switchesInField(kind, "Ctrl+3");
  });

  it("a Space key the user set with Option switches the Space, and the field types nothing", async () => {
    await sidebar.evaluate(`browser.commands.update({ name: "switch-space-3", shortcut: "Alt+Shift+3" }).then(() => true)`);
    await storedSpaceKey("Alt+Shift+3");

    await switchesInField(kind, "Alt+Shift+3");

    await sidebar.evaluate(`browser.commands.update({ name: "switch-space-3", shortcut: "Ctrl+3" }).then(() => true)`);
  });

  it("Copy URL's key stays Firefox's command: in a field that takes no key, it copies once", async () => {
    const { page, url } = await pageWithField(kind, { plain: true });
    await sidebar.evaluate("(window.reports = [], navigator.clipboard.writeText('copied before'))", { userActivation: true });

    await firefox.pressKey("Alt+Shift+C");

    await expect.poll(() => sidebar.evaluate("window.reports")).toEqual([{ type: "linkCopied", url }]);
    await new Promise((done) => setTimeout(done, 500));
    expect(await sidebar.evaluate("window.reports")).toEqual([{ type: "linkCopied", url }]);
    expect(await clipboard()).toBe(url);
    expect(await typed(page)).toBe("");
    await page.close();
  });
});
