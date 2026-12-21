import { describe, expect, it, vi } from "vitest";

// The keys in the Chrome adapter (ARC-147): Chrome has no commands.update, so
// only the user sets a key, on chrome://extensions/shortcuts; each command
// carries the manifest's description, the words that page shows.
const browser = vi.hoisted(() => ({
  commands: {
    getAll: vi.fn(async () => [
      { name: "copy-url", shortcut: "Alt+Shift+Y", description: "Copy the current URL" },
      { name: "open-command-bar", shortcut: "", description: "Open the command bar" },
      { name: "_execute_action", shortcut: "" },
    ]),
    onCommand: { addListener: vi.fn() },
  },
  runtime: {
    getPlatformInfo: vi.fn(async () => ({ os: "linux" })),
    getManifest: vi.fn(() => ({
      version: "1.0.0",
      commands: { "copy-url": { suggested_key: { default: "Alt+Shift+Y" } }, "open-command-bar": {} },
    })),
    onMessage: { addListener: vi.fn() },
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeCommands } = await import("../../src/adapters/chrome/commands");

describe("ChromeCommands", () => {
  it("names Chrome's shortcut page as the one where the user sets keys", () => {
    expect(new ChromeCommands().shortcutsPage).toBe("chrome://extensions/shortcuts");
  });

  it("reads each key with its description, and whether it differs from the manifest's", async () => {
    await expect(new ChromeCommands().shortcuts()).resolves.toEqual([
      { name: "copy-url", shortcut: "Alt+Shift+Y", changed: false, description: "Copy the current URL" },
      { name: "open-command-bar", shortcut: "", changed: false, description: "Open the command bar" },
      { name: "_execute_action", shortcut: "", changed: false, description: "_execute_action" },
    ]);
  });

  it("sets no key", async () => {
    await expect(new ChromeCommands().setShortcut("copy-url")).rejects.toThrow("chrome://extensions/shortcuts");
  });
});
