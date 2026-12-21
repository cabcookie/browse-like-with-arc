import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The adapters split into shared and browser-specific parts (ARC-140,
// docs/design/chrome.md "Adapter plan"): src/adapters/shared/ holds what
// Firefox and Chrome both have, src/adapters/firefox/ and
// src/adapters/chrome/ the rest.
const ADAPTERS = "src/adapters";

const filesIn = (folder: string): string[] =>
  existsSync(join(ADAPTERS, folder))
    ? readdirSync(join(ADAPTERS, folder)).filter((name) => name.endsWith(".ts"))
    : [];

const source = (folder: string, file: string) => readFileSync(join(ADAPTERS, folder, file), "utf8");

/** The adapter folders a file imports from, by their names. */
const importedFolders = (code: string): string[] =>
  [...code.matchAll(/from\s+"\.\.\/(shared|firefox|chrome)\//g)].map((match) => match[1] ?? "");

/** The calls of Firefox's API that Chrome 158 lacks (docs/spikes/chrome.md, §6), and Firefox's own ids. */
const FIREFOX_ONLY: Record<string, RegExp> = {
  "contextualIdentities": /\bcontextualIdentities\b/,
  "tabs.hide": /\btabs\.hide\b/,
  "tabs.show": /\btabs\.show\b/,
  "commands.update": /\bcommands\.update\b/,
  "commands.onChanged": /\bcommands\.onChanged\b/,
  "search.get": /\bsearch\.get\b/,
  "sidebarAction": /\bsidebarAction\b/,
  "cookieStoreId": /\bcookieStoreId\b/,
  "a container's default id": /"firefox-default"/,
  "Other Bookmarks' fixed id": /"unfiled_____"/,
  "a folder created with a type": /type:\s*"folder"/,
  "tabs.onUpdated's filter": /\{\s*properties\s*\}/,
};

/** The files the design names as shared (docs/design/chrome.md, "Adapter plan"). */
const SHARED = [
  "bookmarks.ts",
  "build.ts",
  "command-bar-overlay-names.ts",
  "command-bar-overlay.ts",
  "command-bar.ts",
  "command-key.ts",
  "images.ts",
  "lifecycle.ts",
  "options.ts",
  "page-title.ts",
  "pages.ts",
  "storage.ts",
  "tab-titles.ts",
];

describe("the adapters, split into shared and browser-specific parts (ARC-140)", () => {
  it("keep in src/adapters/shared/ every file the design names as shared", () => {
    expect(filesIn("shared")).toEqual(expect.arrayContaining(SHARED));
  });

  it("keep no copy of a shared file in src/adapters/firefox/, only Firefox's part of it, built on the shared one", () => {
    const copies = SHARED.filter((file) => filesIn("firefox").includes(file)).filter(
      (file) => !source("firefox", file).includes(`from "../shared/${file.replace(/\.ts$/, "")}"`),
    );
    expect(copies).toEqual([]);
  });

  it("call nothing in src/adapters/shared/ that only Firefox has", () => {
    const files = filesIn("shared");
    expect(files.length).toBeGreaterThan(0);
    const found = files.flatMap((file) =>
      Object.entries(FIREFOX_ONLY)
        .filter(([, pattern]) => pattern.test(source("shared", file)))
        .map(([call]) => `${file}: ${call}`),
    );
    expect(found).toEqual([]);
  });

  it("import nothing in src/adapters/shared/ from a browser's own folder", () => {
    const found = filesIn("shared").filter((file) => importedFolders(source("shared", file)).some((f) => f !== "shared"));
    expect(found).toEqual([]);
  });

  it("import nothing in src/adapters/firefox/ from Chrome's folder", () => {
    const found = filesIn("firefox").filter((file) => importedFolders(source("firefox", file)).includes("chrome"));
    expect(found).toEqual([]);
  });

  it("borrow from src/adapters/firefox/ in Chrome only through chrome/stand-ins.ts, which later tickets replace", () => {
    const found = filesIn("chrome").filter(
      (file) => file !== "stand-ins.ts" && importedFolders(source("chrome", file)).includes("firefox"),
    );
    expect(found).toEqual([]);
  });
});
