// The user's own way to bind a key: chrome://extensions/shortcuts. The run
// clicks the command's edit button, presses the key for real and reads what
// the field shows: the key, or the page's error.
import { focusChrome, launch, press, sleep } from "../lib.mjs";

const KEYS = ["ctrl+l", "ctrl+d", "ctrl+t", "ctrl+Tab", "alt+shift+c", "ctrl+shift+c", "ctrl+1", "ctrl+shift+y"];

export default async () => {
  const chrome = await launch({ patch: (m) => ({ ...m, commands: { probe: { description: "Probe" } } }) });
  const out = [];
  try {
    const page = await chrome.context.newPage();
    await page.goto("chrome://extensions/shortcuts");
    for (const p of chrome.context.pages()) if (p !== page) await p.close();
    await sleep(800);
    focusChrome();
    for (const key of KEYS) {
      await page.locator("cr-shortcut-input #edit").first().click();
      await sleep(300);
      await press(key, 1000);
      const field = await page.locator("cr-shortcut-input cr-input").first().evaluate((el) => ({ shows: el.value, invalid: el.invalid, error: el.errorMessage || null }));
      out.push({ key, ...field });
      await press("Escape", 300);
    }
    // Whether the page saved the last key: the command's binding afterwards.
    out.push({ savedBinding: (await chrome.bg(() => chrome.commands.getAll())).find((c) => c.name === "probe").shortcut || null });
  } finally {
    await chrome.close();
  }
  return out;
};
