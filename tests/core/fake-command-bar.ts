import type { CommandBarAdapter, CommandTab } from "../../src/core/command-bar/adapter";

/** The fake browser's toolbar button and the command bar's key, as the user would see them. */
export class FakeCommandBar {
  /** How many times the extension opened the toolbar button's popup. */
  popupsOpened = 0;
  /** The key the user set for the command bar, as the browser names it, or undefined with none. */
  shortcut: string | undefined = "Ctrl+Shift+L";
  /** Whether the browser runs on macOS. */
  mac = false;
  /** The address of the extension's new tab page (ARC-95). */
  newTabPage = "moz-extension://arc/newtab.html";
  /** Whether the extension has a new tab page: Chrome keeps its own (ARC-151, docs/design/chrome.md choice 5). */
  hasNewTabPage = true;
  /** The toolbar button's tooltip, once the extension set one. */
  tooltip: string | undefined;
  listeners: (() => void)[] = [];
  /** The tabs the extension showed the overlay in, oldest first. */
  overlays: number[] = [];
  /** Whether pages refuse the overlay, or it does not get the keyboard there. */
  refuseOverlay = false;
  /** Whether the script that takes ⌘L runs in new pages. */
  keyWatched = false;
  keyListeners: ((tab: CommandTab) => Promise<void> | void)[] = [];

  /** The user presses ⌘L in a page of the tab, where the script took it; resolves once every listener is done. */
  async pressKeyInPage(tab: CommandTab): Promise<void> {
    await Promise.all(this.keyListeners.map((listener) => listener(tab)));
  }

  /** The user sets another key in the browser's shortcut settings; listeners hear of it. */
  changeShortcut(shortcut: string | undefined): void {
    this.shortcut = shortcut;
    for (const listener of this.listeners) listener();
  }
}

export class FakeCommandBarAdapter implements CommandBarAdapter {
  constructor(private readonly bar: FakeCommandBar) {}

  async openPopup(): Promise<void> {
    this.bar.popupsOpened++;
  }

  async shortcut(): Promise<string | undefined> {
    return this.bar.shortcut;
  }

  onShortcutChange(listener: () => void): void {
    this.bar.listeners.push(listener);
  }

  async setTooltip(text: string): Promise<void> {
    this.bar.tooltip = text;
  }

  async mac(): Promise<boolean> {
    return this.bar.mac;
  }

  newTabPage(): string | undefined {
    return this.bar.hasNewTabPage ? this.bar.newTabPage : undefined;
  }

  async showOverlay(tabId: number): Promise<boolean> {
    if (this.bar.refuseOverlay) return false;
    this.bar.overlays.push(tabId);
    return true;
  }

  async watchCommandKey(on: boolean): Promise<void> {
    this.bar.keyWatched = on;
  }

  onCommandKey(listener: (tab: CommandTab) => Promise<void> | void): void {
    this.bar.keyListeners.push(listener);
  }
}
