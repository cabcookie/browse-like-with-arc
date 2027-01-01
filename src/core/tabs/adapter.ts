// The part of the browser adapter that reports open tabs and opens and closes
// them, for the temporary tabs and the adoption of tabs (requirements 2, 9),
// and that hides the tabs of Spaces that are not active (requirement 8).

import type { Tab } from "../adapter";

/** An open tab, as the temporary tabs see it. */
export interface OpenTab {
  /** The browser's id for the tab, valid until the browser restarts. */
  id: number;
  windowId: number;
  /** The tab's position in its window, from 0. */
  index: number;
  /** Whether the tab is the active one in its window. */
  active: boolean;
  /**
   * The container the tab is in (Firefox's `cookieStoreId`), or undefined when
   * it is in the browser's default store, outside every container.
   */
  containerId: string | undefined;
  url: string;
  title: string;
  favIconUrl: string | undefined;
}

/** Where and how to open a new tab. */
export interface NewTab {
  containerId: string;
  /** The page to open; the browser's new tab page without one. */
  url?: string;
  windowId?: number;
  index?: number;
  active: boolean;
}

export interface TabListAdapter {
  /** Every open tab. */
  all(): Promise<OpenTab[]>;
  /** Opens a tab and returns it. */
  create(details: NewTab): Promise<OpenTab>;
  /**
   * Puts an open tab in the container without reopening it, where the browser
   * can: Chrome moves it into the Space's tab group (ARC-142). A browser
   * without it (Firefox) has the tab reopened in the container instead.
   */
  join?(tabId: number, containerId: string): Promise<void>;
  /** Closes a tab. */
  remove(tabId: number): Promise<void>;
  /** SPIKE ARC-175: a tab's top-level request in the default container, before it is sent; resolve true to cancel it. */
  onFirstRequest?(listener: (tabId: number, url: string) => Promise<boolean>): void;
  /** Loads the page in the tab. */
  navigate(tabId: number, url: string): Promise<void>;
  /** Makes the tab the one its window shows. */
  activate(tabId: number): Promise<void>;
  /** Focuses the window and brings it to the front. */
  focusWindow(windowId: number): Promise<void>;
  /**
   * The tab the user is looking at: the active tab of the last focused
   * browser window, or undefined when that window is private or there is none.
   */
  current(): Promise<OpenTab | undefined>;
  /** Loads the tab's page again. */
  reload(tabId: number): Promise<void>;
  /** Registers a listener for every new tab. */
  onCreated(listener: (tab: OpenTab) => void): void;
  /** Registers a listener for every change of a tab's URL, title or favicon. */
  onUpdated(listener: (tab: OpenTab) => void): void;
  /** Registers a listener for every tab moved within or between windows. */
  onMoved(listener: (tab: OpenTab) => void): void;
  /** Registers a listener for every tab that closes. */
  onRemoved(listener: (tabId: number) => void): void;
  /** Registers a listener for every tab that becomes the one its window shows. */
  onActivated(listener: (tabId: number, windowId: number) => void): void;
  /** Registers a listener for every tab whose page finishes loading. */
  onLoaded(listener: (tabId: number) => void): void;
}

/** An open tab, as hiding the other Spaces' tabs sees it (requirement 8). */
export interface VisibleTab extends Tab {
  /** Whether the tab is hidden from the tab strip and from Ctrl+Tab. */
  hidden: boolean;
  /** When the user last made the tab active, in milliseconds since the epoch. */
  lastAccessed: number;
  /** Whether the tab is the active one in its window. */
  active: boolean;
  /** Whether the tab plays sound. */
  audible: boolean;
  /**
   * Whether the user pinned the tab with the browser's own pinning; the
   * extension never does (pinned entries are bookmarks), but a user can.
   */
  pinned: boolean;
}

/** Hides and shows tabs, so Ctrl+Tab skips the tabs of Spaces that are not active. */
export interface TabVisibilityAdapter {
  /** Every open tab, private windows' included. */
  all(): Promise<VisibleTab[]>;
  /** Hides the tabs; the browser skips the active tab of a window. */
  hide(tabIds: number[]): Promise<void>;
  /** Shows hidden tabs again. */
  show(tabIds: number[]): Promise<void>;
}
