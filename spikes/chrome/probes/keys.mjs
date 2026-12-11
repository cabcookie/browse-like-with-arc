// Question 4: which of the product's keys can a Chrome extension take, and
// which does Chrome keep? Each key gets its own launch with that key as the
// one suggested key. Then the key is pressed for real (xdotool) on a web page,
// and the run records whether the extension's command fired and what Chrome
// itself did. A key Chrome did not assign is then bound the way the user does
// on chrome://extensions/shortcuts (its developerPrivate backend) and pressed again.
import { join } from "node:path";
import { ORIGIN, focusChrome, here, launch, press, sleep, tryLoad } from "../lib.mjs";
import shortcutsPage from "./shortcuts-page.mjs";

const KEYS = [
  // [manifest key, xdotool key, what the product wants it for]
  ["Ctrl+L", "ctrl+l", "command bar (requirement 10)"],
  ["Ctrl+Shift+L", "ctrl+shift+l", "command bar popup (ARC-91)"],
  ["Ctrl+D", "ctrl+d", "pin (requirement 3)"],
  ["Ctrl+T", "ctrl+t", "new tab / command bar (requirements 2, 10)"],
  ["Alt+Shift+C", "alt+shift+c", "copy URL (requirement 7)"],
  ["Ctrl+Shift+C", "ctrl+shift+c", "copy URL, the GENESIS key (requirement 7)"],
  ["Ctrl+1", "ctrl+1", "Space 1 (requirement 9)"],
  ["Ctrl+9", "ctrl+9", "Space 9 (requirement 9)"],
  ["Alt+1", "alt+1", "Space 1, the Windows default (ARC-15)"],
  ["Ctrl+Tab", "ctrl+Tab", "recent-use switching (requirement 8)"],
  ["Ctrl+Shift+Y", "ctrl+shift+y", "control: a key Chrome does not use on Linux"],
  ["Alt+Shift+P", "alt+shift+p", "control: another Alt+Shift key"],
  ["Alt+Shift+Y", "alt+shift+y", "control: Alt+Shift with the free letter"],
];

/** What Chrome itself did: tabs, bookmarks, focus. */
const browserState = (chrome, page) =>
  Promise.all([
    chrome.bg(async () => ({
      tabs: (await chrome.tabs.query({})).length,
      active: (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.title,
      bookmarks: (await chrome.bookmarks.search({})).length,
    })),
    page.evaluate(() => ({ keys: window.keys.slice(), focused: document.hasFocus() })).catch(() => null),
  ]).then(([b, p]) => ({ ...b, page: p }));

const tryPress = async (chrome, xkey) => {
  const page = await chrome.context.newPage();
  await page.goto(`${ORIGIN}/?title=KeyPage`);
  const other = await chrome.context.newPage();
  await other.goto(`${ORIGIN}/?title=Other`);
  await page.bringToFront();
  await sleep(400);
  focusChrome();
  await chrome.clearSession("commands");
  const before = await browserState(chrome, page);
  await press(xkey, 1200);
  const after = await browserState(chrome, page);
  await other.close().catch(() => {});
  return {
    commandFired: (await chrome.session("commands")).length > 0,
    chrome: {
      newTab: after.tabs > before.tabs,
      bookmarkCreated: after.bookmarks > before.bookmarks,
      activeTab: after.active,
      pageLostFocus: before.page?.focused && !after.page?.focused,
      pageSawKeys: after.page?.keys ?? null,
    },
  };
};

export default async (r, { out, label }) => {
  // Baseline: what Chrome does with each key when no extension binds it.
  r.baseline = [];
  const plain = await launch({ patch: (m) => ({ ...m, commands: {} }) });
  try {
    for (const [key, xkey] of KEYS) r.baseline.push({ key, ...(await tryPress(plain, xkey)).chrome });
  } finally {
    await plain.close();
  }
  r.shortcutsPage = await shortcutsPage();
  r.keys = [];
  for (const [key, xkey, purpose] of KEYS) {
    const row = { key, purpose };
    r.keys.push(row);
    let chrome;
    try {
      chrome = await launch({ patch: (m) => ({ ...m, commands: { probe: { description: `Probe ${key}`, suggested_key: { default: key } } } }) });
    } catch (e) {
      row.loads = false;
      row.loadError = String(e.message).split("\n")[0];
      continue;
    }
    try {
      row.loads = true;
      row.assignedFromManifest = (await chrome.bg(() => chrome.commands.getAll())).find((c) => c.name === "probe")?.shortcut || null;
      if (row.assignedFromManifest) row.pressed = await tryPress(chrome, xkey);
      else {
        // The user's way: chrome://extensions/shortcuts.
        const page = await chrome.context.newPage();
        await page.goto("chrome://extensions/shortcuts");
        row.boundByUser = await page.evaluate(
          ({ id, key }) =>
            chrome.developerPrivate.updateExtensionCommand({ extensionId: id, commandName: "probe", keybinding: key }).then(() => "ok", (e) => String(e.message)),
          { id: chrome.extensionId, key },
        );
        row.assignedByUser = (await chrome.bg(() => chrome.commands.getAll())).find((c) => c.name === "probe")?.shortcut || null;
        await page.close();
        if (row.assignedByUser) row.pressed = await tryPress(chrome, xkey);
      }
    } finally {
      await chrome.close();
    }
  }
  // The limit of four suggested keys: six commands, each with a free key.
  const many = ["Ctrl+Shift+Y", "Ctrl+Shift+K", "Ctrl+Shift+E", "Ctrl+Shift+U", "Alt+Shift+Y", "Ctrl+Shift+F"];
  r.fourKeyLimit = await tryLoad({
    extensionDir: join(here, "extension"),
    patch: (m) => ({ ...m, commands: Object.fromEntries(many.map((k, i) => [`c${i + 1}`, { description: `c${i + 1}`, suggested_key: { default: k } }])) }),
    shot: join(out, `${label}-five-suggested-keys.png`),
  });
  // Many commands are fine as long as at most four suggest a key.
  const chrome = await launch({
    patch: (m) => ({ ...m, commands: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i + 1}`, { description: `c${i + 1}`, ...(i < 4 && { suggested_key: { default: many[i] } }) }])) }),
  });
  try {
    r.twelveCommandsFourKeys = (await chrome.bg(() => chrome.commands.getAll())).map((c) => `${c.name}=${c.shortcut || "(none)"}`);
  } finally {
    await chrome.close();
  }
};
