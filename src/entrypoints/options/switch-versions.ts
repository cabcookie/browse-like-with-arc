// The options page's section Switch versions (ARC-117, frames 41 to 47,
// choices 51, 52 and 58): the link to the website's page on switching, whose
// words depend on the build's channel, then Export settings…, which saves the
// core's settings file as a plain download, and Import settings…, which reads
// one file through Firefox's file picker. Neither needs a permission. Each
// button's line says what happened and stays until the page closes; it sits in
// a live region, so a screen reader reads it aloud.

import type { BuildChannel } from "../setup/steps";
import type { SendToCore } from "./adoption-setting";

interface ExportedSettings {
  fileName: string;
  text: string;
}

type ImportResult =
  | {
      outcome: "imported";
      spaces: number;
      leftOut: boolean;
      /** Only where the user sets keys on the browser's page (Chrome, ARC-147). */
      shortcutsPage?: string;
      keysToBind?: { description: string; shortcut: string }[];
    }
  | { outcome: "damaged" }
  | { outcome: "newer" };

/** How long a saved file's blob: address lives, long after Firefox has read it. */
const BLOB_LIFETIME_MS = 60_000;

/** The link's words: the stable version offers the beta; the others, with no newer channel, the way to another version. */
const channelLinkText = (channel: BuildChannel) =>
  channel === "stable" ? "Try new features earlier in the beta" : "Switch to another version";

const importedLine = (spaces: number) =>
  `Imported your settings and ${spaces} ${spaces === 1 ? "Space" : "Spaces"}.`;

/** Chrome's lines naming the keys of the file the user is to set on its page (ARC-147). */
function bindLines(page: string | undefined, keys: { description: string; shortcut: string }[]) {
  if (page === undefined || keys.length === 0) return [];
  return [
    { text: `Chrome lets only you set keys. Set these on ${page}:`, error: false },
    ...keys.map(({ description, shortcut }) => ({ text: `${description}: ${shortcut || "no key"}`, error: false })),
  ];
}

/** What the line under Import settings… says for each answer of the core (frames 44 to 47). */
function importLines(result: ImportResult): { text: string; error: boolean }[] {
  switch (result.outcome) {
    case "imported":
      return [
        { text: importedLine(result.spaces), error: false },
        ...(result.leftOut
          ? [{ text: "Some settings in this file come from a newer version and were left out.", error: false }]
          : []),
        ...bindLines(result.shortcutsPage, result.keysToBind ?? []),
      ];
    case "damaged":
      return [{ text: "This is not a settings file, or it is damaged. Nothing was changed.", error: true }];
    case "newer":
      return [
        { text: "This file comes from a newer version and cannot be read here. Nothing was changed.", error: true },
      ];
  }
}

/** Puts the lines into a status region, in place of what it said before. */
function say(page: Document, status: Element, lines: { text: string; error: boolean }[]): void {
  status.replaceChildren(
    ...lines.map(({ text, error }) => {
      const line = page.createElement("p");
      line.textContent = text;
      if (error) line.classList.add("error");
      return line;
    }),
  );
}

/** Saves the text as a download: a link with the download attribute to a blob: address. */
function saveAsDownload(page: Document, fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = page.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), BLOB_LIFETIME_MS);
}

/** Sets the link's words for the build's channel and wires up both buttons. */
export function showSwitchVersions(page: Document, send: SendToCore, channel: BuildChannel): void {
  const section = page.querySelector("[data-switch-versions]");
  const link = section?.querySelector("a[data-channel-link]");
  const exportButton = section?.querySelector<HTMLButtonElement>("button[data-export]");
  const exportStatus = section?.querySelector("[data-export-status]");
  const importButton = section?.querySelector<HTMLButtonElement>("button[data-import]");
  const importFile = section?.querySelector<HTMLInputElement>("input[data-import-file]");
  const importStatus = section?.querySelector("[data-import-status]");
  if (!link || !exportButton || !exportStatus || !importButton || !importFile || !importStatus) {
    throw new Error("The options page has no Switch versions section");
  }

  link.textContent = channelLinkText(channel);

  exportButton.addEventListener("click", () => {
    void (async () => {
      const { fileName, text } = (await send({ type: "exportSettings" })) as ExportedSettings;
      saveAsDownload(page, fileName, text);
      say(page, exportStatus, [{ text: `Saved as “${fileName}”.`, error: false }]);
    })();
  });

  importButton.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0];
    if (!file) return;
    void (async () => {
      const text = await file.text();
      // The same file can be chosen again, for example after a change here.
      importFile.value = "";
      say(page, importStatus, importLines((await send({ type: "importSettings", text })) as ImportResult));
    })();
  });
}
