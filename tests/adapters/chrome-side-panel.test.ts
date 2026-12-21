import { beforeEach, describe, expect, it, vi } from "vitest";

// The side panel in the Chrome adapter (ARC-144): the toolbar button toggles
// it, and the command "open-side-panel" opens it in the key's window, or closes
// it there when it is open. `browser` mocks Chrome's sidePanel, commands and
// storage.session.
const browser = vi.hoisted(() => ({
  sidePanel: {
    open: vi.fn(),
    close: vi.fn(),
    setPanelBehavior: vi.fn(),
    onOpened: { addListener: vi.fn() },
    onClosed: { addListener: vi.fn() },
  },
  commands: { onCommand: { addListener: vi.fn() } },
  storage: { session: { get: vi.fn(), set: vi.fn() } },
}));

vi.mock("wxt/browser", () => ({ browser }));

const { ChromeSidePanel } = await import("../../src/adapters/chrome/side-panel");

let session: Record<string, unknown>;

beforeEach(() => {
  vi.resetAllMocks();
  session = {};
  browser.sidePanel.open.mockResolvedValue(undefined);
  browser.sidePanel.close.mockResolvedValue(undefined);
  browser.sidePanel.setPanelBehavior.mockResolvedValue(undefined);
  browser.storage.session.get.mockImplementation(async (key: string) => (key in session ? { [key]: session[key] } : {}));
  browser.storage.session.set.mockImplementation(async (items: Record<string, unknown>) => Object.assign(session, items));
});

const listener = <T extends (...args: never[]) => void>(event: { addListener: { mock: { calls: unknown[][] } } }) =>
  event.addListener.mock.calls.at(-1)?.[0] as T;
const press = (name: string, windowId?: number) =>
  listener<(name: string, tab?: { windowId?: number }) => void>(browser.commands.onCommand)(
    name,
    windowId === undefined ? undefined : { windowId },
  );
const opened = (windowId: number) => listener<(info: { windowId: number }) => void>(browser.sidePanel.onOpened)({ windowId });
const closed = (windowId: number) => listener<(info: { windowId: number }) => void>(browser.sidePanel.onClosed)({ windowId });
const settle = () => new Promise((done) => setTimeout(done, 0));

describe("Chrome's side panel (ARC-144)", () => {
  it("opens on the toolbar button", () => {
    new ChromeSidePanel();

    expect(browser.sidePanel.setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it("opens in the key's window at once, while the command is the user's action", () => {
    new ChromeSidePanel();

    press("open-side-panel", 7);

    expect(browser.sidePanel.open).toHaveBeenCalledWith({ windowId: 7 });
  });

  it("closes in the key's window when it is open there, and opens in another", () => {
    new ChromeSidePanel();
    opened(7);

    press("open-side-panel", 7);
    press("open-side-panel", 8);

    expect(browser.sidePanel.close).toHaveBeenCalledWith({ windowId: 7 });
    expect(browser.sidePanel.open).toHaveBeenCalledWith({ windowId: 8 });
  });

  it("opens again once the user closed it", () => {
    new ChromeSidePanel();
    opened(7);
    closed(7);

    press("open-side-panel", 7);

    expect(browser.sidePanel.open).toHaveBeenCalledWith({ windowId: 7 });
  });

  it("knows which panels are open after the service worker stopped", async () => {
    new ChromeSidePanel();
    opened(7);
    await settle();

    new ChromeSidePanel();
    await settle();
    press("open-side-panel", 7);

    expect(browser.sidePanel.close).toHaveBeenCalledWith({ windowId: 7 });
  });

  it("does nothing on the other commands, or without a window", () => {
    new ChromeSidePanel();

    press("copy-url", 7);
    press("open-side-panel");

    expect(browser.sidePanel.open).not.toHaveBeenCalled();
    expect(browser.sidePanel.close).not.toHaveBeenCalled();
  });
});
