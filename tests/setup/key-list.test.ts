// @vitest-environment happy-dom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, expect, it } from "vitest";
import KeyList from "../../src/entrypoints/setup/KeyList.svelte";

// "Bind your keys" asks the core for the keys again each time the page gets
// the focus (ARC-149, docs/design/chrome.md step 4), so a key the user just
// gave on Chrome's shortcut page shows as Done when they come back.

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) void unmount(component);
  document.body.innerHTML = "";
});

const settled = async () => {
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};

it("shows Done for a key the user gave while the page was in the background", async () => {
  let set = false;
  const sent: unknown[] = [];
  const send = async (message: unknown) => {
    sent.push(message);
    return [{ name: "switch-space-1", set }];
  };
  component = mount(KeyList, { target: document.body, props: { send } });
  await settled();
  const state = () => document.querySelector("[data-command=switch-space-1] td:last-child")?.textContent;
  expect(state()).toBe("Not set yet");

  set = true;
  window.dispatchEvent(new Event("focus"));
  await settled();

  expect(state()).toBe("Done");
  expect(sent).toEqual([{ type: "setupKeys" }, { type: "setupKeys" }]);
});

it("asks the core to open Chrome's shortcut page from its button", async () => {
  const sent: unknown[] = [];
  component = mount(KeyList, {
    target: document.body,
    props: { send: async (message: unknown) => void sent.push(message) },
  });
  await settled();

  document.querySelector<HTMLButtonElement>("[data-action=shortcuts]")!.click();

  expect(document.querySelector("[data-action=shortcuts]")?.textContent?.trim()).toBe("Open Chrome's shortcut page");
  expect(sent).toContainEqual({ type: "openShortcutsPage" });
});
