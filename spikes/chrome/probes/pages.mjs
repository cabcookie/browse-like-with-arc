// Question 5: the new tab page, the bookmarks tree and favicons in Chrome.
import { join } from "node:path";
import { ORIGIN, focusChrome, launch, press, screenshot, sleep, type } from "../lib.mjs";

export default async (r, { out, label }) => {
  const chrome = await launch();
  try {
    // 5a. chrome_url_overrides.newtab: Ctrl+T and tabs.create() open our page.
    const page = await chrome.context.newPage();
    await page.goto(`${ORIGIN}/?title=Start`);
    for (const p of chrome.context.pages()) if (p !== page) await p.close();
    await sleep(500);
    focusChrome();
    await chrome.clearSession("pageReports");
    await press("ctrl+t", 1500);
    await type("hello");
    await sleep(500);
    const reports = await chrome.session("pageReports");
    r.newTab = {
      tab: await chrome.bg(async () => {
        const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        return { url: t.url, pendingUrl: t.pendingUrl, title: t.title };
      }),
      loaded: reports.filter((x) => x.kind === "newtab-loaded"),
      typedIntoPage: reports.filter((x) => x.kind === "newtab-typed").map((x) => x.value).at(-1) ?? null,
    };
    screenshot(join(out, `${label}-newtab.png`));
    // Where the typed keys went when the page did not get them: the omnibox.
    r.newTab.note = r.newTab.typedIntoPage ? "the page got the keys" : "the page got no keys; see the screenshot for the omnibox";
    // tabs.create() with no URL opens the override too.
    r.newTab.byTabsCreate = await chrome.bg(async () => {
      const t = await chrome.tabs.create({});
      await new Promise((res) => setTimeout(res, 800));
      const now = await chrome.tabs.get(t.id);
      return { url: now.url, title: now.title };
    });

    // 5b. The bookmarks tree: ids, folder types, where an extension may write.
    r.bookmarks = await chrome.bg(async () => {
      const [root] = await chrome.bookmarks.getTree();
      const top = root.children.map(({ id, title, folderType, syncing, unmodifiable }) => ({ id, title, folderType, syncing, unmodifiable }));
      const underRoot = await chrome.bookmarks.create({ parentId: root.id, title: "Spaces" }).then((n) => ({ ok: true, id: n.id }), (e) => ({ ok: false, error: e.message }));
      const other = root.children.find((c) => c.folderType === "other") ?? root.children.find((c) => c.id === "2");
      const spaces = await chrome.bookmarks.create({ parentId: other.id, title: "Spaces" });
      const space = await chrome.bookmarks.create({ parentId: spaces.id, title: "Work" });
      const entry = await chrome.bookmarks.create({ parentId: space.id, title: "Example", url: "https://example.com/" });
      const moveToRoot = await chrome.bookmarks.move(entry.id, { parentId: root.id }).then(() => "moved", (e) => e.message);
      return { rootId: root.id, top, createUnderRoot: underRoot, spacesFolder: { parentId: spaces.parentId, id: spaces.id }, entryId: entry.id, moveToRoot };
    });
    // A bookmark Chrome makes itself with Ctrl+D: where does it land, does the extension hear it?
    await page.bringToFront();
    await sleep(300);
    focusChrome();
    await press("ctrl+d", 1500);
    r.bookmarks.ctrlD = await chrome.session("bookmarksCreated");
    screenshot(join(out, `${label}-ctrl-d.png`));
    await press("Escape", 300);

    // 5c. Favicons: the page has a red 16×16 icon. Chrome's _favicon endpoint
    // (permission "favicon") and the MV2 chrome://favicon/ URL, from an extension page.
    const fav = await chrome.context.newPage();
    await fav.goto(`${ORIGIN}/?title=Favicon`);
    await sleep(1500);
    r.favicons = { tabFavIconUrl: await chrome.bg(async () => (await chrome.tabs.query({ title: "Favicon" }))[0]?.favIconUrl) };
    await chrome.clearSession("pageReports");
    const ext = await chrome.context.newPage();
    await ext.goto(`chrome-extension://${chrome.extensionId}/newtab.html?favicon=${encodeURIComponent(`${ORIGIN}/?title=Favicon`)}`);
    await sleep(2000);
    Object.assign(r.favicons, (await chrome.session("pageReports")).find((x) => x.kind === "favicons") ?? { missing: true });
  } finally {
    await chrome.close();
  }
};
