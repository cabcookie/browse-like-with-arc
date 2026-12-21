import { beforeEach, describe, expect, it, vi } from "vitest";

// The channel between the options page and the core (ARC-97), with the
// `browser` object replaced by mocks: a runtime port named "options" carries
// the core's reports to the open option pages.
const browser = vi.hoisted(() => ({
  runtime: {
    onMessage: { addListener: vi.fn() },
    onConnect: { addListener: vi.fn() },
    connect: vi.fn(),
    sendMessage: vi.fn(),
  },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { FirefoxAdapter } = await import("../../src/adapters/firefox/adapter");
const { onCoreReport, OPTIONS_PORT } = await import("../../src/adapters/shared/options");

beforeEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

/** A runtime.Port as Firefox gives it, with its events' listeners at hand. */
function fakePort(name = OPTIONS_PORT) {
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

const connected = (port: unknown) =>
  (browser.runtime.onConnect.addListener.mock.calls[0]![0] as (port: unknown) => void)(port);

describe("the core's end of the options channel", () => {
  it("hands every options port to the listener, which posts on it and hears it close", () => {
    const listener = vi.fn();
    new FirefoxAdapter().onOptionsConnect(listener);
    const port = fakePort();
    const closed = vi.fn();

    connected(port);
    const page = listener.mock.calls[0]![0] as { post(m: unknown): void; onDisconnect(l: () => void): void };
    page.post({ type: "visitedPagesChanged", held: true });
    page.onDisconnect(closed);
    port.disconnect();

    expect(port.postMessage).toHaveBeenCalledWith({ type: "visitedPagesChanged", held: true });
    expect(closed).toHaveBeenCalled();
  });

  it("leaves the sidebar's ports alone", () => {
    const listener = vi.fn();
    new FirefoxAdapter().onOptionsConnect(listener);

    connected(fakePort("sidebar"));

    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the options page's end of the channel", () => {
  it("connects to the core and hands each report to the listener", () => {
    const port = fakePort();
    browser.runtime.connect.mockReturnValue(port);
    const listener = vi.fn();

    onCoreReport(listener);
    port.receive({ type: "visitedPagesChanged", held: false });

    expect(browser.runtime.connect).toHaveBeenCalledWith({ name: OPTIONS_PORT });
    expect(listener.mock.calls).toEqual([[{ type: "visitedPagesChanged", held: false }]]);
  });

  it("connects again when the core's end closes, as when the background script restarts", async () => {
    vi.useFakeTimers();
    const first = fakePort();
    const second = fakePort();
    browser.runtime.connect.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const listener = vi.fn();
    onCoreReport(listener);

    first.disconnect();
    await vi.runAllTimersAsync();
    second.receive({ type: "visitedPagesChanged", held: true });

    expect(browser.runtime.connect).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenCalledWith({ type: "visitedPagesChanged", held: true });
  });
});
