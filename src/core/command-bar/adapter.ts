// The part of the browser adapter for the command bar (ARC-91, ARC-94;
// choices 28 and 30): the overlay over a web page, the script that takes ⌘L
// in web pages, the toolbar button whose popup shows the bar where the
// overlay cannot run, and the key that opens it; and the address of the
// extension's new tab page (ARC-95, choice 29), which Chrome has not
// (ARC-151, docs/design/chrome.md choice 5).

/** The tab a key was pressed in: its id and, where the browser tells, its address. */
export interface CommandTab {
  id: number;
  url?: string;
}

export interface CommandBarAdapter {
  /** Opens the command bar as the toolbar button's popup, in the focused window. */
  openPopup(): Promise<void>;
  /**
   * Shows the command bar over the tab's page, with the keyboard in its field,
   * and resolves with true; resolves with false, showing nothing, when the
   * page refuses it or the field did not get the keyboard.
   */
  showOverlay(tabId: number): Promise<boolean>;
  /** Runs the script that takes ⌘L in every web page that loads from now on, or stops it. */
  watchCommandKey(on: boolean): Promise<void>;
  /**
   * Registers a listener for ⌘L, which the script took in a page of the tab,
   * and, in a browser that fires the command bar's key with its tab, such as
   * Chrome, for that key; without a tab where the browser gives none.
   */
  onCommandKey(listener: (tab?: CommandTab) => Promise<void> | void): void;
  /**
   * The key the user set for the command bar, as the browser names it, such as
   * "Ctrl+Shift+L", or undefined when it has none.
   */
  shortcut(): Promise<string | undefined>;
  /** Registers a listener for every change of that key in the browser's shortcut settings. */
  onShortcutChange(listener: () => void): void;
  /** Shows the text when the pointer rests on the toolbar button. */
  setTooltip(text: string): Promise<void>;
  /** Whether the browser runs on macOS, where keys are named with symbols. */
  mac(): Promise<boolean>;
  /**
   * The address of the extension's new tab page, which the manifest makes the
   * browser's, or undefined where the browser keeps its own (Chrome, ARC-151).
   */
  newTabPage(): string | undefined;
}
