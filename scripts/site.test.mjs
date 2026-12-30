// Tests of the website in site/ (ARC-7): the pages it must hold, the stable
// paths of the update manifests, and the workflow that publishes it to
// GitHub Pages. The check for outside origins lives in site-check.test.mjs.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const read = (path) => readFileSync(join(root, path), "utf8");

const PAGES = {
  "landing page": "index.html",
  "install page": "install.html",
  "release notes page": "release-notes.html",
  "documentation: install": "docs/install.html",
  "documentation: guided setup": "docs/guided-setup.html",
  "documentation: shortcuts": "docs/shortcuts.html",
  "documentation: Spaces": "docs/spaces.html",
  "documentation: switch versions": "docs/switch.html",
  "privacy policy": "privacy.html",
};

for (const [name, path] of Object.entries(PAGES)) {
  test(`site has the ${name} at ${path}`, () => {
    assert.ok(existsSync(join(site, path)), `site/${path} is missing`);
    assert.match(read(`site/${path}`), /^<!doctype html>/i);
  });
}

test("the install page has one place per channel", () => {
  const html = read("site/install.html");
  for (const channel of ["alpha", "beta", "stable"]) {
    assert.match(html, new RegExp(`<section id="${channel}">`), channel);
  }
});

/** The text of the install page's section of `channel`, with single spaces. */
const installText = (channel) => {
  const html = read("site/install.html");
  const start = html.indexOf(`<section id="${channel}">`);
  return html.slice(start, html.indexOf("</section>", start)).replace(/\s+/g, " ");
};

test("the install page puts the beta first, as the version for everyday use", () => {
  const html = read("site/install.html");
  assert.ok(html.indexOf('<section id="beta">') < html.indexOf('<section id="alpha">'));
  assert.match(installText("beta"), /<!-- beta:install -->/);
  // ARC-66: the beta is signed and updates on its own; the alpha is for testing.
  assert.match(installText("beta"), /The beta is the version for everyday use/);
});

test("the install page says plainly that the alpha is unsigned, where it installs, and that it does not update", () => {
  const alpha = installText("alpha");
  assert.match(alpha, /<!-- alpha:install -->/);
  assert.match(alpha, /The alpha is unsigned/);
  assert.match(alpha, /Firefox Developer Edition or Nightly/);
  assert.match(alpha, /<code>xpinstall\.signatures\.required<\/code> set to <code>false<\/code>/);
  assert.match(alpha, /temporary add-on in <code>about:debugging<\/code>, which Firefox removes when it restarts/);
  assert.match(alpha, /does not update on its own/);
});

test("the release notes page has a place for the alpha and for the beta", () => {
  const html = read("site/release-notes.html");
  for (const channel of ["alpha", "beta"]) {
    assert.match(html, new RegExp(`<section id="${channel}">\\s*<h2>[^<]+</h2>\\s*<!-- ${channel}:notes -->`), channel);
  }
});

test("site serves the beta update manifest at updates/beta.json", () => {
  const path = "site/updates/beta.json";
  assert.ok(existsSync(join(root, path)), `${path} is missing`);
  // Firefox's update manifest format, empty in site/: the Pages workflow
  // lists the beta's signed builds in it at every deploy (ARC-8, ARC-57).
  assert.deepEqual(JSON.parse(read(path)), { addons: {} });
});

test("site serves no alpha update manifest, since an unsigned alpha cannot update", () => {
  // ARC-66: release Firefox does not install an unsigned build, so it cannot update to one.
  assert.equal(existsSync(join(root, "site/updates/alpha.json")), false);
});

const WORKFLOW = ".github/workflows/pages.yml";

test("a workflow publishes site/ to GitHub Pages on every push to main that touches it", () => {
  assert.ok(existsSync(join(root, WORKFLOW)), `${WORKFLOW} is missing`);
  const yml = read(WORKFLOW);
  assert.match(yml, /^on:\n {2}push:\n {4}branches: \[main\]\n {4}paths:\n/m);
  assert.match(yml, /^ {6}- "site\/\*\*"$/m);
  assert.match(yml, /^ {2}pages: write$/m);
  assert.match(yml, /^ {2}id-token: write$/m);
  // site/ plus the release pages, written into _site/ (ARC-8).
  assert.match(yml, /run: node scripts\/release\/site\.mjs --releases releases\.json --out _site$/m);
  assert.match(yml, /uses: actions\/upload-pages-artifact@.*\n\s+with:\n\s+path: _site\n/);
  assert.match(yml, /uses: actions\/deploy-pages@/);
});

test("the Pages workflow checks the site before it publishes it", () => {
  const yml = read(WORKFLOW);
  const check = yml.indexOf("run: node --test scripts/site.test.mjs scripts/site-check.test.mjs");
  assert.ok(check > 0, "no site check step");
  assert.ok(check < yml.indexOf("actions/upload-pages-artifact"), "check runs after upload");
});

test("the Pages workflow pins every action to an exact version", () => {
  const uses = [...read(WORKFLOW).matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length > 0);
  for (const action of uses) {
    assert.match(action, /@(v\d+\.\d+\.\d+|[0-9a-f]{40})$/, action);
  }
});

test("the landing page links to every other page", () => {
  const html = read("site/index.html");
  for (const path of Object.values(PAGES).filter((p) => p !== "index.html")) {
    assert.ok(html.includes(`href="${path}"`), `no link to ${path}`);
  }
});

test("the privacy policy says that nothing leaves the device, what stays on it, and covers both browsers (ARC-167)", () => {
  const text = read("site/privacy.html").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  assert.match(text, /collects no data/);
  assert.match(text, /sends nothing/);
  assert.match(text, /no server/);
  assert.match(text, /Firefox and Chrome/);
  for (const kept of ["Spaces", "visited pages", "settings"]) assert.match(text, new RegExp(kept), kept);
  for (const permission of ["bookmarks", "tabs", "tabGroups", "storage", "scripting", "search", "sidePanel", "offscreen", "clipboardWrite", "favicon", "contextualIdentities", "cookies", "tabHide"]) {
    assert.match(text, new RegExp(`\\b${permission}\\b`), permission);
  }
});

const CHROME_STORE = "https://chromewebstore.google.com/detail/browse-like-with-arc/gnbjmmbpnbijclipnebiibbmfinddnbn";
const textOf = (path) => read(path).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("the install page links to the Chrome Web Store entry, without a tracking parameter (ARC-167)", () => {
  const html = read("site/install.html");
  const chrome = html.match(/<section id="chrome">([\s\S]*?)<\/section>/);
  assert.ok(chrome, "the install page has no Chrome section");
  assert.ok(chrome[1].includes(`href="${CHROME_STORE}"`), "no link to the store entry");
  assert.doesNotMatch(html, /utm_/);
});

test("the Chrome install documentation names the store, the version, the setup and the shared logins (ARC-167)", () => {
  const html = read("site/docs/install.html");
  assert.ok(html.includes(`href="${CHROME_STORE}"`), "no link to the store entry");
  const text = textOf("site/docs/install.html");
  assert.match(text, /Install in Chrome/);
  assert.match(text, /Chrome 134 or newer/);
  assert.match(text, /Spaces in Chrome share your logins\. To keep logins apart, use a separate Chrome profile\./);
  assert.match(text, /chrome:\/\/extensions\/shortcuts/);
});

test("the landing page names both browsers (ARC-167)", () => {
  assert.match(textOf("site/index.html"), /in Firefox and Chrome/);
});

test("the landing page footer names the licence and links to LICENSE in the repository", () => {
  const html = read("site/index.html");
  const footer = html.match(/<footer>([\s\S]*?)<\/footer>/);
  assert.ok(footer, "the landing page has no footer");
  assert.match(footer[1], /Licensed under the Apache License 2\.0/);
  assert.ok(
    footer[1].includes(
      'href="https://github.com/cabcookie/browse-like-with-arc/blob/main/LICENSE"',
    ),
    "the footer does not link to LICENSE",
  );
});

/**
 * The text of a page's main section, without the documentation menu and the
 * heading every documentation page starts with.
 */
const mainText = (html) =>
  (html.match(/<main>([\s\S]*)<\/main>/)?.[1] ?? "")
    .replace(/<ul class="docs">[\s\S]*?<\/ul>/, "")
    .replace(/<h1>[\s\S]*?<\/h1>/, "")
    .replace(/<[^>]*>/g, "")
    .trim();

const writtenDocs = Object.values(PAGES).filter((path) => path.startsWith("docs/"));

for (const path of writtenDocs) {
  test(`the documentation page ${path} has a non-empty main section`, () => {
    assert.notEqual(mainText(read(`site/${path}`)), "", `site/${path} has only its heading`);
  });
}

// Phrases each documentation page must hold, so the docs keep up with what is
// merged. Firefox's own wording is quoted as Firefox writes it.
const DOC_FACTS = {
  "docs/shortcuts.html": {
    // ARC-56: ⌥⇧C shows "Link copied" for 2 seconds (ARC-50).
    "Link copied after Option+Shift+C": /Option\+Shift\+C<\/kbd>.*?“Link copied” for 2 seconds/,
    // ARC-56: the unpin undo bar (ARC-46), in the words of docs/design/sidebar.md.
    "the Unpinned bar after an unpin": /a bar “Unpinned” with “Undo” shows above the Space icons for 5 seconds/,
    "that Undo pins the tab again": /Undo pins the tab again/,
    // ARC-47: Ctrl+Tab stays in the active Space (ARC-39).
    "a Ctrl+Tab row": /<td data-label="macOS"><kbd>Ctrl\+Tab<\/kbd>/,
    "Firefox's setting": /Ctrl\+Tab cycles through tabs in recently used order/,
    "where the setting is in Firefox 140 ESR": /Settings › General › Tabs/,
    "where the setting is in current Firefox": /Settings › Tabs and browsing › Tabs/,
    "that Ctrl+Tab skips other Spaces' tabs": /other Spaces' tabs are hidden/,
    // ARC-61: moving pinned tabs by keyboard (frame 17, choice 19), in the words of docs/design/sidebar.md.
    "that Tab reaches the pinned tabs and ↑ ↓ move the focus": /<kbd>Tab<\/kbd> reaches the pinned tabs/,
    "that → and ← open and close folders": /<kbd>→<\/kbd> and <kbd>←<\/kbd> open and close folders/,
    "⌥↑ and ⌥↓ on macOS": /<td data-label="macOS"><kbd>⌥↑<\/kbd> and <kbd>⌥↓<\/kbd>/,
    "Alt+↑ and Alt+↓ on Windows and Linux": /<kbd>Alt\+↑<\/kbd> and <kbd>Alt\+↓<\/kbd>/,
    "⌥→ into the folder right before it": /into the folder right before it.*?<kbd>⌥→<\/kbd>.*?<kbd>Alt\+→<\/kbd>/,
    "⌥← out of its folder": /out of its folder.*?<kbd>⌥←<\/kbd>.*?<kbd>Alt\+←<\/kbd>/,
    "that Alt+← and Alt+→ stay Back and Forward outside the pinned tabs": /Back and Forward.*?only while a pinned tab has the focus/,
    "that a screen reader hears where the tab went": /screen reader hears where it went/,
    // ARC-72: F2 renames the focused pinned tab or folder (frame 19, choice 20).
    "an F2 row": /<td data-label="macOS"><kbd>F2<\/kbd>/,
    "that F2 renames the focused pinned tab or folder": /Rename the focused pinned tab or folder in place/,
    "that the menu key or Shift+F10 opens a pinned tab's menu": /pinned tab's menu.*?<kbd>Shift\+F10<\/kbd>/,
    // ARC-76: a pinned tab's name in Ctrl+Tab (ARC-75).
    "that Ctrl+Tab shows a pinned tab's name": /Ctrl\+Tab panel shows a pinned tab's name/,
  },
  "docs/spaces.html": {
    "that a switch hides the other Spaces' tabs": /hides the tabs of every other Space/,
    "which tab a switch focuses": /the tab you used last in that Space/,
    "that a Space without tabs gets a new tab": /opens a new tab/,
    "that tabs outside any Space stay visible": /Tabs outside every Space stay visible/,
    "Firefox's one-time notice": /is hiding some of your tabs/,
    // ARC-56: Spaces and folders in the sidebar (ARC-48, ARC-49), in the
    // words of docs/design/sidebar.md.
    "the plus that creates a Space": /plus after the dots/,
    "the New Space card": /“New Space”/,
    "the Create Space button": /“Create Space”/,
    "the Space menu's Edit Space…": /“Edit Space…”/,
    "the Space menu's Delete Space…": /“Delete Space…”/,
    "that deleting a Space closes its tabs": /its tabs close/,
    "that deleting a Space logs it out": /logged out of every site you used in it/,
    "that pinned tabs go with a deleted Space after a confirmation": /pinned tabs are deleted with it/,
    "that the last Space cannot be deleted": /last Space/,
    // ARC-58: reordering Spaces (frames 13 and 14), in the words of docs/design/sidebar.md.
    "that a Space's dot is dragged to reorder": /Drag a Space's dot/,
    "the Space menu's Move left": /“Move left”/,
    "the Space menu's Move right": /“Move right”/,
    "that the menu key or Shift+F10 opens the Space menu": /menu key or <kbd>Shift\+F10<\/kbd>/,
    "that the Space keys follow the order": /keys follow the new order/,
    // ARC-59: importing a bookmark folder (frames 14 to 16, choices 15 to 17), in the words of docs/design/sidebar.md.
    "the import section": /Import a bookmark folder/,
    "the Space menu's Import bookmark folder…": /“Import bookmark folder…”/,
    "that the folder's bookmarks are copied to the end of the pinned tabs": /copied to the end of the Space's pinned tabs/,
    "that the folder stays unchanged": /The folder stays where it is, unchanged/,
    "that separators and smart folders are left out": /Separators and smart folders are left out/,
    "that the import can be undone for 5 seconds": /“Undo” for 5 seconds/,
    "the folder menu's New folder": /“New folder”/,
    "the folder menu's Rename folder": /“Rename folder”/,
    "the folder menu's Delete folder": /“Delete folder”/,
    "that deleting a folder with pinned tabs asks first": /holds pinned tabs, the sidebar asks first/,
    // ARC-72: renaming and editing a pinned tab (frames 19 to 22, choices 20 to 23),
    // in the words of docs/design/sidebar.md.
    "the section on renaming and editing a pinned tab": /<h2>Rename or edit a pinned tab<\/h2>/,
    "that a double-click or F2 renames in place": /Double-click a pinned tab, or press <kbd>F2<\/kbd>/,
    "that Enter keeps the name and Esc the old one": /<kbd>Enter<\/kbd> keeps the new name; <kbd>Esc<\/kbd>/,
    "that one click still opens the tab at once": /One click still opens the tab at once/,
    "that a double-click on a folder renames it": /double-click on a folder renames it/,
    "the pinned tab menu's Rename": /“Rename”/,
    "the pinned tab menu's Edit pinned tab…": /“Edit pinned tab…”/,
    "that the card takes http and https": /starting with https:\/\/ or http:\/\//,
    "that an address without a scheme gets https://": /without https:\/\/ gets it/,
    "that only this bookmark changes": /only this pinned tab's bookmark changes/,
    "that the open tab does not reload": /The open tab does not reload/,
    "that Back to the pinned page loads the new address": /“Back to the pinned page” loads the new address/,
    // ARC-56: the address field (ARC-33, ARC-50).
    "the address field": /The address field/,
    "that an address opens": /An address opens/,
    "that other words search with Firefox's default engine": /Firefox's default search engine/,
    "that the search stays in the same tab": /in the same tab/,
    "that the engine is never picked or changed": /never picks or changes/,
    // ARC-76: a pinned tab's name in Ctrl+Tab, the tab strip and the window title (ARC-75).
    "the section on a pinned tab's name": /<h2[^>]*>A pinned tab's name in Ctrl\+Tab<\/h2>/,
    "where the name shows": /in the Ctrl\+Tab panel, on the tab and in the window title/,
    "that a drifted tab shows its page's own title": /Once the tab drifts, it shows the page's own title again/,
    "that a page that fights back keeps its title": /keeps its own title/,
    "that Firefox's own pages keep their titles": /Firefox's own pages/,
    "that the site can read the name": /the site can read the name/,
    "that Firefox's history keeps the name": /Firefox's history keeps the name as the page's title/,
    // ARC-60: the adoption switch on the options page (frame 18).
    "the adoption checkbox": /“Move tabs from outside a Space into the active Space”/,
    "where the adoption checkbox is": /Add-ons and themes/,
    "that a tab left outside is not listed": /the sidebar does not list it/,
  },
  "docs/guided-setup.html": {
    // ARC-54: the setup page of ARC-41, in the words of docs/design/setup.md.
    "when the setup page opens": /opens once, right after you install/,
    "that an update does not open it": /not after an update/,
    "the options page's link": /“Open the setup guide”/,
    "that the page changes nothing itself": /changes none of Firefox's settings itself/,
    "that step 6 shows only in alpha and beta": /only in the alpha and the beta/,
  },
  "docs/install.html": {
    // ARC-66: the beta for everyday use; the alpha unsigned, for testing.
    "the beta as the version for everyday use": /The beta is the version for everyday use/,
    "that Firefox updates the beta on its own": /Firefox updates the beta on its own/,
    "that the alpha is unsigned": /The alpha is unsigned/,
    "where the alpha installs": /Firefox Developer Edition or Nightly.*?xpinstall\.signatures\.required.*?about:debugging/,
    "that the alpha does not update on its own": /The alpha does not update on its own/,
    "the tabHide line of Firefox's install prompt": /Hide and show browser tabs/,
    // ARC-76: the host permission the owner approved in ARC-75.
    "the all-websites line of Firefox's install prompt": /Access your data for all websites/,
    "why the add-on asks for it": /only to show a pinned tab's name/,
    "that the add-on reads and sends nothing from pages": /reads nothing from the pages and sends nothing/,
    "that an update asks for it once": /asks for it once when the add-on updates/,
    "that removing or disabling shows hidden tabs": /shows every tab the extension hid/,
  },
};

// ARC-56: what is merged is no longer announced as coming later.
const NO_LONGER_COMING = {
  "docs/spaces.html": {
    "creating and editing Spaces": /Spaces in the sidebar is coming/,
    "folder actions": /folder actions in the sidebar are coming/,
    // ARC-60
    "the adoption switch": /coming in a later alpha/,
  },
  "docs/shortcuts.html": {
    "the unpin undo": /An Undo in the sidebar is coming/,
  },
};

// ARC-66: the alpha is no longer signed and no longer updates on its own.
const NO_LONGER_TRUE = {
  "docs/install.html": {
    "that Mozilla signs the alpha": /alpha is signed by Mozilla/,
    "that Firefox updates the alpha": /Firefox updates the alpha on its own/,
    "that only the alpha ships": /Today it ships as an alpha/,
  },
};

for (const [path, claims] of Object.entries(NO_LONGER_TRUE)) {
  for (const [claim, phrase] of Object.entries(claims)) {
    test(`the documentation page ${path} no longer says ${claim}`, () => {
      assert.doesNotMatch(read(`site/${path}`).replace(/\s+/g, " "), phrase);
    });
  }
}

for (const [path, claims] of Object.entries(NO_LONGER_COMING)) {
  for (const [claim, phrase] of Object.entries(claims)) {
    test(`the documentation page ${path} no longer announces ${claim} as coming later`, () => {
      assert.doesNotMatch(read(`site/${path}`).replace(/\s+/g, " "), phrase);
    });
  }
}

for (const [path, facts] of Object.entries(DOC_FACTS)) {
  for (const [fact, phrase] of Object.entries(facts)) {
    test(`the documentation page ${path} names ${fact}`, () => {
      assert.match(read(`site/${path}`).replace(/\s+/g, " "), phrase);
    });
  }
}

// ARC-54: the guided setup page names every step and every place as the setup
// page itself does, so the two cannot drift apart.
const STEPS_SOURCE = read("src/entrypoints/setup/steps.ts");
const stepTitles = [...STEPS_SOURCE.matchAll(/title:\s*"([^"]+)"/g)].map((m) => m[1]);
const stepPaths = [...STEPS_SOURCE.matchAll(/path:\s*"([^"]+)"/g)].map((m) => m[1]);

/** A page's text, without tags and with single spaces. */
const pageText = (html) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ");

test("steps.ts holds the seven steps and their places", () => {
  assert.equal(stepTitles.length, 7);
  assert.ok(stepPaths.some((path) => path.startsWith("Settings → ")), "no Settings path");
});

for (const title of stepTitles) {
  test(`the guided setup page names the step "${title}"`, () => {
    assert.ok(pageText(read("site/docs/guided-setup.html")).includes(title), title);
  });
}

for (const path of stepPaths) {
  test(`the guided setup page names the place "${path}"`, () => {
    assert.ok(pageText(read("site/docs/guided-setup.html")).includes(path), path);
  });
}

for (const page of ["docs/install.html", "docs/shortcuts.html"]) {
  test(`the documentation page ${page} links to the guided setup page`, () => {
    // The documentation menu links to every page; the link must be in the text.
    const text = read(`site/${page}`).replace(/<ul class="docs">[\s\S]*?<\/ul>/, "");
    assert.ok(text.includes('href="guided-setup.html'), `no link in ${page}`);
  });
}

// ARC-116: the page on switching versions (frame 48, choice 57), in the words
// of the words table in docs/design/sidebar.md.
const SWITCH = "docs/switch.html";
const NAME = "Browse-like-with-Arc";

/** The words table's rows for the website's Switch versions page. */
const switchWords = read("docs/design/sidebar.md")
  .split("\n")
  .map((line) => line.split(" | "))
  .filter((cells) => cells[1]?.startsWith("Website, Switch versions"))
  .map(([word, place]) => ({ word: word.replace(/^\| /, "").replaceAll("{name}", NAME), place }));

test("the words table holds the Switch versions page's words", () => {
  assert.ok(switchWords.length >= 15, `only ${switchWords.length} rows`);
});

/** Back to the stable version waits until the first stable version is listed. */
const isWayBack = ({ place }) => place.includes("the way back");

for (const { word, place } of switchWords.filter((row) => !isWayBack(row))) {
  test(`the switch page holds the words of "${place}"`, () => {
    assert.ok(pageText(read(`site/${SWITCH}`)).includes(word), word);
  });
}

test("the switch page leaves out the way back until the first stable version is listed", () => {
  const text = pageText(read(`site/${SWITCH}`));
  for (const { word } of switchWords.filter(isWayBack)) {
    assert.ok(!text.includes(word), word);
  }
  assert.doesNotMatch(read(`site/${SWITCH}`), /addons\.mozilla\.org/);
});

test("the switch page's steps come in the order export, remove, install, import", () => {
  const steps = [...read(`site/${SWITCH}`).match(/<ol>([\s\S]*?)<\/ol>/)[1].matchAll(/<li>([\s\S]*?)<\/li>/g)]
    .map((m) => pageText(m[1]));
  assert.equal(steps.length, 5);
  const at = (phrase) => steps.findIndex((step) => step.includes(phrase));
  const order = ["Export settings…", "choose Remove", "Install the beta", "Import settings…"].map(at);
  assert.ok(order.every((index) => index >= 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("the switch page's install page links to the install page's beta section", () => {
  assert.match(read(`site/${SWITCH}`), /<a href="\.\.\/install\.html#beta">install page<\/a>/);
});

test("the switch page says what happens when the export was forgotten (choice 56)", () => {
  assert.match(pageText(read(`site/${SWITCH}`)), /Forgot to export\?/);
});

test("the switch page uses the site's own stylesheet and no script", () => {
  const html = read(`site/${SWITCH}`);
  assert.match(html, /<link rel="stylesheet" href="\.\.\/style\.css" \/>/);
  assert.doesNotMatch(html, /<script/i);
});

for (const channel of ["beta", "stable"]) {
  test(`the install page's ${channel} section links to the switch page`, () => {
    assert.ok(installText(channel).includes(`href="${SWITCH}"`), channel);
  });
}

for (const path of writtenDocs) {
  test(`the documentation menu of ${path} lists the switch page`, () => {
    const menu = read(`site/${path}`).match(/<ul class="docs">([\s\S]*?)<\/ul>/)?.[1] ?? "";
    assert.ok(menu.includes('<a href="switch.html">Switch versions</a>'), path);
  });
}
