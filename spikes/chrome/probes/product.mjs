// Question 6, part one: the product built for Chrome by WXT as it is
// (`wxt build -b chrome`, into .output/chrome-mv3), loaded into Chromium.
// What does Chrome refuse, and where does the Firefox-only code break?
import { existsSync } from "node:fs";
import { join } from "node:path";
import { here, launch, sleep, tryLoad } from "../lib.mjs";

export default async (r, { out, label }) => {
  const dir = join(here, "..", "..", ".output", "chrome-mv3");
  if (!existsSync(dir)) {
    r.skipped = "run `pnpm exec wxt build -b chrome` in the repository first";
    return;
  }
  // As built: Chrome refuses more than four suggested keys.
  r.asBuilt = await tryLoad({ extensionDir: dir, shot: join(out, `${label}-product-as-built.png`) });
  // With the suggested keys removed, to see what breaks next.
  const errors = [];
  const chrome = await launch({
    extensionDir: dir,
    noWorker: true,
    patch: (m) => ({ ...m, commands: Object.fromEntries(Object.entries(m.commands).map(([k, v]) => [k, { description: v.description }])) }),
  });
  try {
    chrome.context.on("weberror", (e) => errors.push(String(e.error())));
    await sleep(3000);
    const page = await chrome.context.newPage();
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`chrome-extension://${chrome.extensionId}/sidepanel.html`);
    await sleep(2000);
    // Chrome keeps an extension's errors only in developer mode: switch it on
    // and reload the extension, then read what its worker and pages threw.
    const ext = await chrome.context.newPage();
    await ext.goto("chrome://extensions/");
    await ext.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }));
    await ext.evaluate((id) => chrome.developerPrivate.reload(id, { failQuietly: true }), chrome.extensionId);
    await sleep(3000);
    const panel = await chrome.context.newPage();
    await panel.goto(`chrome-extension://${chrome.extensionId}/sidepanel.html`);
    await sleep(2000);
    r.extension = await ext.evaluate((id) => chrome.developerPrivate.getExtensionInfo(id).then((i) => ({
      state: i.state,
      installWarnings: i.installWarnings,
      manifestErrors: i.manifestErrors.map((e) => e.message),
      runtimeErrors: i.runtimeErrors.map((e) => ({ message: e.message, source: e.source?.split("/").pop(), context: e.contextUrl?.split("/").pop(), stack: e.stackTrace?.slice(0, 3).map((f) => `${f.functionName}@${f.url.split("/").pop()}:${f.lineNumber}`) })),
      commands: i.commands.map((c) => `${c.name}=${c.keybinding || "(none)"}`),
      permissions: i.permissions,
    })), chrome.extensionId);
    r.worker = chrome.context.serviceWorkers().map((w) => w.url());
    r.sidePanelText = (await page.textContent("body").catch(() => "")).slice(0, 300);
    r.pageErrors = [...new Set(errors)];
  } finally {
    await chrome.close();
  }
};
