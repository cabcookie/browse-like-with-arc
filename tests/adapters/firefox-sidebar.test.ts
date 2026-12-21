import { beforeEach, describe, expect, it, vi } from "vitest";

// The channel between the sidebar panel and the core (ARC-33), with the
// `browser` object replaced by mocks: a runtime port that carries the core's
// state to the panel, and runtime messages that carry the panel's actions.
const browser = vi.hoisted(() => ({
  runtime: {
    onMessage: { addListener: vi.fn() },
    onConnect: { addListener: vi.fn() },
    connect: vi.fn(),
    sendMessage: vi.fn(),
  },
  windows: { getCurrent: vi.fn() },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { FirefoxAdapter } = await import("../../src/adapters/firefox/adapter");
const { SharedSidebarChannel, SIDEBAR_PORT } = await import("../../src/adapters/shared/sidebar");

beforeEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

/** A runtime.Port as Firefox gives it, with its events' listeners at hand. */
function fakePort(name = SIDEBAR_PORT) {
  const messageListeners: ((message: unknown) => void)[] = [];
  const disconnectListeners: (() => void)[] = [];
  return {
    name,
    postMessage: vi.fn(),
    onMessage: { addListener: (listener: (message: unknown) => void) => messageListeners.push(listener) },
    onDisconnect: { addListener: (listener: () => void) => disconnectListeners.push(listener) },
    receive: (message: unknown) => messageListeners.forEach((listener) => listener(message)),
    disconnect: () => disconnectListeners.forEach((listener) => listener()),
  };
}

describe("the core's end of the sidebar channel", () => {
  it("hands every sidebar port to the listener, which posts on it and hears it close", () => {
    const listener = vi.fn();
    new FirefoxAdapter().onSidebarConnect(listener);
    const port = fakePort();
    const closed = vi.fn();

    (browser.runtime.onConnect.addListener.mock.calls[0]![0] as (port: unknown) => void)(port);
    const sidebar = listener.mock.calls[0]![0] as { post(m: unknown): void; onDisconnect(l: () => void): void };
    sidebar.post({ type: "sidebarState" });
    sidebar.onDisconnect(closed);
    port.disconnect();

    expect(port.postMessage).toHaveBeenCalledWith({ type: "sidebarState" });
    expect(closed).toHaveBeenCalled();
  });

  it("leaves ports of another name alone", () => {
    const listener = vi.fn();
    new FirefoxAdapter().onSidebarConnect(listener);

    (browser.runtime.onConnect.addListener.mock.calls[0]![0] as (port: unknown) => void)(fakePort("other"));

    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the sidebar panel's end of the channel", () => {
  it("connects to the core and hands each state it sends to the listener", () => {
    const port = fakePort();
    browser.runtime.connect.mockReturnValue(port);
    const listener = vi.fn();

    new SharedSidebarChannel().onState(listener);
    port.receive({ type: "sidebarState", state: { activeSpaceId: "a" } });
    port.receive({ type: "somethingElse" });

    expect(browser.runtime.connect).toHaveBeenCalledWith({ name: SIDEBAR_PORT });
    expect(listener.mock.calls).toEqual([[{ activeSpaceId: "a" }]]);
  });

  it("hands each report the core sends on the same port to the report listener (ARC-46)", () => {
    const port = fakePort();
    browser.runtime.connect.mockReturnValue(port);
    const onState = vi.fn();
    const onReport = vi.fn();
    const channel = new SharedSidebarChannel();

    channel.onReport(onReport);
    channel.onState(onState);
    const unpinned = { type: "unpinned", entryId: "b1", tabId: 4, title: "Guide", undoUntil: 5_000 };
    port.receive(unpinned);
    port.receive({ type: "pinned", entryId: "b2", tabId: 4 });
    port.receive({ type: "linkCopied", url: "https://example.com/" });
    port.receive({ type: "somethingElse" });

    expect(browser.runtime.connect).toHaveBeenCalledTimes(1);
    expect(onReport.mock.calls).toEqual([
      [unpinned],
      [{ type: "pinned", entryId: "b2", tabId: 4 }],
      [{ type: "linkCopied", url: "https://example.com/" }],
    ]);
    expect(onState).not.toHaveBeenCalled();
  });

  it("connects again when the core's end closes, as when the background script restarts", async () => {
    vi.useFakeTimers();
    const first = fakePort();
    const second = fakePort();
    browser.runtime.connect.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const listener = vi.fn();
    new SharedSidebarChannel().onState(listener);

    first.disconnect();
    await vi.runAllTimersAsync();
    second.receive({ type: "sidebarState", state: { activeSpaceId: "b" } });

    expect(browser.runtime.connect).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith({ activeSpaceId: "b" });
  });

  it("sends an action to the core and returns its answer", async () => {
    browser.runtime.sendMessage.mockResolvedValue(true);

    await expect(new SharedSidebarChannel().send({ type: "reloadTab", tabId: 7 })).resolves.toBe(true);
    expect(browser.runtime.sendMessage).toHaveBeenCalledWith({ type: "reloadTab", tabId: 7 });
  });

  it("knows the window the panel is in", async () => {
    browser.windows.getCurrent.mockResolvedValue({ id: 3 });

    await expect(new SharedSidebarChannel().windowId()).resolves.toBe(3);
  });

  it("copies text to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await new SharedSidebarChannel().copy("https://example.com/");

    expect(writeText).toHaveBeenCalledWith("https://example.com/");
    vi.unstubAllGlobals();
  });
});
