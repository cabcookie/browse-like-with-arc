import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// Keys only the user sets (ARC-147, docs/design/chrome.md "Keys"): Chrome has
// no commands.update, so a settings import on the options page leaves every
// key as it is and names the keys of the file for the user to bind on
// chrome://extensions/shortcuts.
let chrome: Chrome;

beforeAll(async () => {
  chrome = await startChrome();
});

afterAll(() => chrome?.close());

it("imports a settings file without setting a key, and names the keys to bind on Chrome's shortcut page", async () => {
  const { text } = await chrome.sendToCore<{ text: string }>({ type: "exportSettings" });
  const file = join(mkdtempSync(join(tmpdir(), "arc-import-")), "settings.json");
  writeFileSync(file, JSON.stringify({ ...JSON.parse(text), shortcuts: { "open-command-bar": "Ctrl+L", "copy-url": "" } }));
  const options = await chrome.context.newPage();
  await options.goto(`chrome-extension://${chrome.extensionId}/options.html`);

  await options.setInputFiles("input[data-import-file]", file);

  const status = options.locator("[data-import-status]");
  await expect.poll(() => status.innerText(), { timeout: 5000 }).toContain("chrome://extensions/shortcuts");
  const lines = (await status.innerText()).split("\n").filter(Boolean);
  expect(lines).toEqual([
    expect.stringMatching(/^Imported your settings and \d+ Spaces?\.$/),
    "Chrome lets only you set keys. Set these on chrome://extensions/shortcuts:",
    "Copy the current URL: no key",
    "Open the command bar: Ctrl+L",
  ]);
  const keys = await chrome.evaluateInWorker<{ name: string; shortcut: string }[]>("chrome.commands.getAll()");
  expect(keys.find((key) => key.name === "open-command-bar")?.shortcut).toBe("");
  expect(keys.find((key) => key.name === "copy-url")?.shortcut).toBe("Alt+Shift+Y");
});
