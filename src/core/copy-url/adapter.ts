// The part of the browser adapter that copies the current URL (requirement 7):
// it reads the tab the user looks at and writes the clipboard.

/** The active tab of the focused window. */
export interface FocusedTab {
  /** The tab's URL, or undefined when the browser reports none. */
  url: string | undefined;
  /** Whether the tab is in a private window. */
  private: boolean;
}

export interface CopyUrlAdapter {
  /** The active tab of the focused window, or undefined when no window has focus. */
  focusedTab(): Promise<FocusedTab | undefined>;
  /** Writes plain text to the clipboard; rejects when the browser refuses the write. */
  writeText(text: string): Promise<void>;
  /**
   * Writes plain text to the clipboard from the web page in the tab, whose
   * script took the key (ARC-123); rejects when the browser refuses the write.
   */
  writeTextIn(tabId: number, text: string): Promise<void>;
}
