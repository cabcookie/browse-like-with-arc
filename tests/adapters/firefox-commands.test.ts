import { beforeEach, describe, expect, it, vi } from "vitest";

// The Firefox adapter's commands, with the `browser` object replaced by mocks.
const browser = vi.hoisted(() => ({
  commands: { onCommand: { addListener: vi.fn() }, onChanged: { addListener: vi.fn() } },
  runtime: { onMessage: { addListener: vi.fn() } },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { FirefoxAdapter } = await import("../../src/adapters/firefox/adapter");

beforeEach(() => vi.resetAllMocks());

describe("the Firefox adapter's commands", () => {
  const pressed = () => browser.commands.onCommand.addListener.mock.calls[0]![0] as (name: string) => void;

  it("hands every command Firefox fires to the listener by its name", () => {
    const listener = vi.fn();
    new FirefoxAdapter().commands.onCommand(listener);

    pressed()("switch-space-3");

    expect(listener).toHaveBeenCalledWith("switch-space-3");
  });

  it("logs a listener's failure instead of leaving it unhandled", async () => {
    const error = new Error("no such Space");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    new FirefoxAdapter().commands.onCommand(() => Promise.reject(error));

    pressed()("switch-space-1");
    await new Promise((done) => setTimeout(done, 0));

    expect(log).toHaveBeenCalledWith(expect.stringContaining("switch-space-1"), error);
    log.mockRestore();
  });
});

describe("the Firefox adapter's commands from a web page (ARC-123)", () => {
  const received = () =>
    browser.runtime.onMessage.addListener.mock.calls[0]![0] as (
      message: unknown,
      sender: { tab?: { id?: number } },
    ) => Promise<void> | undefined;

  it("hands a command whose key the script in a page took to the listener, with the page's tab", async () => {
    const listener = vi.fn();
    new FirefoxAdapter().commands.onPageCommand(listener);

    await received()({ type: "pageCommand", command: "copy-url" }, { tab: { id: 7 } });

    expect(listener).toHaveBeenCalledWith("copy-url", 7);
  });

  it("leaves every other message to other listeners", () => {
    const listener = vi.fn();
    new FirefoxAdapter().commands.onPageCommand(listener);

    expect(received()({ type: "commandKey" }, { tab: { id: 7 } })).toBeUndefined();
    expect(received()({ type: "pageCommand" }, { tab: { id: 7 } })).toBeUndefined();
    expect(listener).not.toHaveBeenCalled();
  });

  it("ignores a message from no tab", async () => {
    const listener = vi.fn();
    new FirefoxAdapter().commands.onPageCommand(listener);

    await received()({ type: "pageCommand", command: "copy-url" }, {});

    expect(listener).not.toHaveBeenCalled();
  });

  it("tells the listener when the user changed any command's key", () => {
    const listener = vi.fn();
    new FirefoxAdapter().commands.onShortcutChange(listener);

    (browser.commands.onChanged.addListener.mock.calls[0]![0] as (change: { name: string }) => void)({ name: "copy-url" });

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
