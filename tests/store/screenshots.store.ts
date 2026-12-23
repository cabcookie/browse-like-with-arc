import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, it } from "vitest";
import { startChrome, type Chrome } from "../chrome/harness";

// The Chrome Web Store's screenshots (ARC-166, docs/store/chrome-web-store.md):
// a headed Chrome under Xvfb, at the store's 1280 × 800, with demo Spaces and
// demo pages that a local server serves under made-up `.example` hosts, so no
// screenshot shows a real site or anyone's data. `pnpm store:screenshots`
// runs it and writes the PNGs to docs/store/images/; it is no test and runs
// in no gate.
const OUT = resolve(import.meta.dirname, "..", "..", "docs", "store", "images");
const SIZE = { width: 1280, height: 800 };

/** The demo sites: host, page title, the letter and colour of its icon, and a line of text. */
const SITES = {
  mail: { title: "Inbox (3)", letter: "M", color: "#d93025", text: "Three new messages, one with the agenda for Thursday." },
  calendar: { title: "Calendar: this week", letter: "C", color: "#1a73e8", text: "Planning on Monday, design review on Wednesday, retro on Friday." },
  docs: { title: "Roadmap 2027", letter: "D", color: "#188038", text: "Spaces for every area of work, pinned pages that stay, and a calm tab strip." },
  design: { title: "Design review notes", letter: "R", color: "#9334e6", text: "The side panel lists pinned pages first, then the tabs of today." },
  tasks: { title: "Release checklist", letter: "T", color: "#e37400", text: "Build, test, write the notes, and ship it." },
  news: { title: "Morning news", letter: "N", color: "#5f6368", text: "What happened overnight, in five minutes." },
  recipes: { title: "Tomato soup recipe", letter: "S", color: "#c5221f", text: "Onions, tomatoes, a little cream, and twenty minutes." },
  travel: { title: "Trip to Lisbon", letter: "L", color: "#12b5cb", text: "Flights, the hotel near the river, and a list of cafés." },
  reading: { title: "A long read on attention", letter: "A", color: "#a142f4", text: "Why fewer open tabs make for calmer work." },
} as const;
type Site = keyof typeof SITES;

const icon = (site: Site) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${SITES[site].color}"/>` +
  `<text x="16" y="23" font-family="sans-serif" font-size="20" font-weight="bold" fill="#fff" text-anchor="middle">${SITES[site].letter}</text></svg>`;

const page = (site: Site) => `<!doctype html><html><head><meta charset="utf-8"><title>${SITES[site].title}</title>
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<style>body{margin:0;font:16px/1.6 sans-serif;color:#202124;background:#f8f9fa}
header{background:${SITES[site].color};color:#fff;padding:28px 48px;font-size:28px;font-weight:600}
main{padding:32px 48px;max-width:640px}.card{background:#fff;border-radius:12px;padding:20px 24px;margin:0 0 16px;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.line{height:10px;background:#e8eaed;border-radius:5px;margin:12px 0}</style></head>
<body><header>${SITES[site].title}</header><main><div class="card">${SITES[site].text}</div>
<div class="card"><div class="line" style="width:90%"></div><div class="line" style="width:75%"></div><div class="line" style="width:82%"></div></div>
<div class="card"><div class="line" style="width:60%"></div><div class="line" style="width:88%"></div></div></main></body></html>`;

const url = (site: Site) => `http://${site}.example/`;

let chrome: Chrome;
let server: Server;

interface Space {
  id: string;
  folderId: string;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The whole X screen, which the Chrome window fills, as docs/store/images/<name>.png. */
const shoot = (name: string) => execFileSync("import", ["-window", "root", resolve(OUT, `${name}.png`)]);

const bookmark = (parentId: string, title: string, address?: string) =>
  chrome.evaluateInWorker<{ id: string }>(
    `chrome.bookmarks.create(${JSON.stringify({ parentId, title, ...(address && { url: address }) })})`,
  );

const openEntry = (entryId: string) => chrome.sendToCore({ type: "openEntry", entryId });

const openTab = (site: Site) => chrome.evaluateInWorker(`chrome.tabs.create({ url: "${url(site)}" })`);

beforeAll(async () => {
  mkdirSync(OUT, { recursive: true });
  server = createServer((request, response) => {
    const site = (request.headers.host ?? "").split(".")[0] as Site;
    if (!(site in SITES)) return response.writeHead(404).end();
    if (request.url === "/icon.svg") return response.writeHead(200, { "content-type": "image/svg+xml" }).end(icon(site));
    return response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page(site));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as AddressInfo).port;
  chrome = await startChrome({
    headed: true,
    pinButton: true,
    windowSize: SIZE,
    args: [`--host-resolver-rules=MAP *.example 127.0.0.1:${port}`],
  });
}, 60_000);

afterAll(async () => {
  await chrome?.close();
  server?.close();
});

it("takes the store's screenshots", { timeout: 180_000 }, async () => {
  // The harness's messenger page goes to a minimized window of its own, so the window shown holds only the Spaces' tabs.
  await chrome.sendToCore({ type: "setExperimental", on: true });
  await chrome.evaluateInWorker(`(async () => {
    const [messenger] = await chrome.tabs.query({ url: "chrome-extension://${chrome.extensionId}/options.html" });
    await chrome.windows.create({ tabId: messenger.id, state: "minimized" });
  })()`);

  // The Space the extension made at its first start becomes Work.
  const first = await chrome.sendToCore<{ spaces: { id: string }[]; pinned: { id: string } }>({ type: "sidebarState" });
  const work: Space = { id: first.spaces[0]!.id, folderId: first.pinned.id };
  await chrome.sendToCore({ type: "editSpace", spaceId: work.id, name: "Work", color: "blue" });
  const home = await chrome.sendToCore<Space>({ type: "createSpace", name: "Personal", color: "green" });
  const reading = await chrome.sendToCore<Space>({ type: "createSpace", name: "Reading", color: "purple" });

  // Personal and Reading get open tabs, so their groups show as collapsed chips in the tab strip.
  await chrome.sendToCore({ type: "switchSpace", spaceId: home.id });
  for (const [title, site] of [["Recipes", "recipes"], ["Lisbon", "travel"]] as const) {
    await openEntry((await bookmark(home.folderId, title, url(site))).id);
  }
  await chrome.sendToCore({ type: "switchSpace", spaceId: reading.id });
  await openEntry((await bookmark(reading.folderId, "Long read", url("reading"))).id);

  // Work: two pinned pages, a folder with two more, and two temporary tabs.
  await chrome.sendToCore({ type: "switchSpace", spaceId: work.id });
  const mail = await bookmark(work.folderId, "Mail", url("mail"));
  const calendar = await bookmark(work.folderId, "Calendar", url("calendar"));
  const projects = await bookmark(work.folderId, "Projects");
  const roadmap = await bookmark(projects.id, "Roadmap", url("docs"));
  await bookmark(projects.id, "Design review", url("design"));
  for (const entry of [mail, calendar, roadmap]) await openEntry(entry.id);
  await openTab("news");
  await openTab("tasks");
  // The blank tab Chrome started with, the setup page the install opened and the new tabs a switch to a Space
  // without tabs opened are no demo pages.
  await chrome.evaluateInWorker(
    `chrome.tabs.query({}).then((tabs) => chrome.tabs.remove(tabs.filter((tab) => /^about:blank|^chrome:\\/\\/newtab|setup\\.html$/.test(tab.url || tab.pendingUrl || "")).map((tab) => tab.id)))`,
  );
  await openEntry(roadmap.id);
  await sleep(1500);

  // 1: the side panel with the Work Space, the other Spaces' groups collapsed.
  await chrome.press("ctrl+shift+y", { wait: 2500 });
  shoot("1-side-panel");

  // 2: the command bar over the page, on the key the user binds (Ctrl+L here).
  const shortcuts = await chrome.context.newPage();
  await shortcuts.goto("chrome://extensions/shortcuts");
  await shortcuts.evaluate(
    (id) =>
      (
        chrome as unknown as {
          developerPrivate: {
            updateExtensionCommand(update: { extensionId: string; commandName: string; keybinding: string }): Promise<void>;
          };
        }
      ).developerPrivate.updateExtensionCommand({ extensionId: id, commandName: "open-command-bar", keybinding: "Ctrl+L" }),
    chrome.extensionId,
  );
  await shortcuts.close();
  await openEntry(roadmap.id);
  await sleep(800);
  // The keyboard goes back from the side panel to the page, where the user presses the key.
  execFileSync("xdotool", ["mousemove", "450", "650", "click", "1"]);
  await chrome.press("ctrl+l", { wait: 1500 });
  execFileSync("xdotool", ["type", "--delay", "80", "ro"]);
  await sleep(1500);
  shoot("2-command-bar");
  await chrome.press("Escape", { wait: 800 });

  // 3: another Space, its own pinned pages and its own group.
  await chrome.sendToCore({ type: "switchSpace", spaceId: home.id });
  await sleep(2000);
  shoot("3-another-space");

  // 4: the guided setup, with the side panel closed.
  await chrome.sendToCore({ type: "switchSpace", spaceId: work.id });
  await chrome.press("ctrl+shift+y", { wait: 1000 });
  await chrome.evaluateInWorker(`chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") })`);
  await sleep(2500);
  shoot("4-setup");
});
