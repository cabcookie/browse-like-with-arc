import { afterAll, beforeAll, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// Chrome's words and colours in the built side panel (ARC-148,
// docs/design/chrome.md "Logins" and choice 6): the New Space card says that
// Spaces in Chrome share logins, and the Space's dot takes the Chrome colour
// of its group, in Chrome's light and dark scheme.
let chrome: Chrome;

beforeAll(async () => {
  chrome = await startChrome();
});

afterAll(() => chrome?.close());

it("shows the logins line in the New Space card and draws the dots in the groups' colours", async () => {
  const panel = await chrome.context.newPage();
  await panel.goto(`chrome-extension://${chrome.extensionId}/sidepanel.html`);
  const dot = panel.locator("nav .space:not(.add)").first();
  await dot.waitFor();

  // Personal, the first Space, is blue: Chrome's blue, not Firefox's #37adff.
  const colour = () => dot.evaluate((element) => getComputedStyle(element).getPropertyValue("--c"));
  await expect.poll(colour).toContain("#1a73e8");
  await panel.locator("nav .space.add").click();
  const hint = panel.locator(".dialog p.hint");
  expect(await hint.innerText()).toBe(
    "Spaces in Chrome share your logins. To keep logins apart, use a separate Chrome profile.",
  );
  const turquoise = panel.locator(".dialog [role=radio][title='Turquoise']");
  const background = () => turquoise.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await background()).toBe("rgb(0, 123, 131)");

  await panel.emulateMedia({ colorScheme: "dark" });
  expect(await background()).toBe("rgb(120, 217, 236)");
});
