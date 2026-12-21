// The one interface between the browser-agnostic core and the browser.
// Each browser gets one implementation in src/adapters/; the core sees only
// this interface, so a Chrome port swaps the adapter and keeps the core.

import type { CommandBarAdapter } from "./command-bar/adapter";
import type { CopyUrlAdapter } from "./copy-url/adapter";
import type { TabListAdapter, TabVisibilityAdapter } from "./tabs/adapter";
import type { VisitAdapter } from "./visits/adapter";

/**
 * Handles a message from the sidebar. Returns a promise of the answer, or
 * `undefined` when the message is not for this handler.
 */
export type MessageHandler = (message: unknown) => Promise<unknown> | undefined;

/** The colours a Firefox container can take; a Space has the same. */
export const SPACE_COLORS = [
  "blue",
  "turquoise",
  "green",
  "yellow",
  "orange",
  "red",
  "pink",
  "purple",
  "toolbar",
] as const;

export type SpaceColor = (typeof SPACE_COLORS)[number];

/** Containers: the cookie stores that keep Spaces apart. */
export interface ContainerAdapter {
  /**
   * The colours the user may pick for a Space, where they are not Firefox's
   * eight (PICKABLE_COLORS): Chrome offers all nine group colours (ARC-148).
   */
  readonly pickableColors?: readonly SpaceColor[];
  /** Creates a container and returns its id (Firefox's `cookieStoreId`). */
  create(name: string, color: SpaceColor, icon: string): Promise<string>;
  update(id: string, changes: { name?: string; color?: SpaceColor }): Promise<void>;
  remove(id: string): Promise<void>;
  exists(id: string): Promise<boolean>;
  /**
   * Registers a listener for each container whose tabs the user opened in the
   * browser's own UI: a click on a collapsed group's chip in Chrome (ARC-150).
   */
  onOpened?(listener: (containerId: string) => void): void;
  /** Registers a listener for each container the user renamed or recoloured in the browser's own UI (Chrome, ARC-150). */
  onChanged?(listener: (containerId: string, changes: { name?: string; color?: SpaceColor }) => void): void;
}

/** A bookmark, folder or separator, with its children when it is a folder. */
export interface BookmarkNode {
  id: string;
  parentId: string | undefined;
  title: string;
  kind: "bookmark" | "folder" | "separator";
  /** Set for a bookmark only. */
  url?: string;
  /** Set for a folder only, in the folder's order. */
  children?: BookmarkNode[];
}

/**
 * Called after any bookmark was created, changed, moved or removed, in the
 * browser or by the extension; `removedIds` names every node a removal took
 * away, the folder's contents included, and is empty for other changes.
 */
export type BookmarkListener = (removedIds: string[]) => void;

/** A bookmark just created, in the browser or by the extension. */
export interface CreatedBookmark {
  id: string;
  parentId: string;
  title: string;
  url: string;
  /**
   * When the bookmark was first added, in milliseconds since the epoch. A
   * bookmark that arrives through Sync or an import keeps the time it was
   * added on another device or in another browser.
   */
  dateAdded: number;
}

/** A bookmark, folder or separator just removed, with its place before the removal. */
export interface RemovedBookmark {
  id: string;
  parentId: string;
  /** Its position in its folder before the removal. */
  index: number;
  title: string;
  /** Set for a bookmark only. */
  url?: string;
  /** Every node the removal took away: this one and, for a folder, everything below it. */
  removedIds: string[];
}

/** Bookmark folders. The core touches no bookmark outside its own folders. */
export interface BookmarkAdapter {
  /** The id of the browser's "Other Bookmarks" folder. */
  otherBookmarksId(): Promise<string>;
  /** The id of a folder with this title directly inside the parent, if any. */
  findFolder(parentId: string, title: string): Promise<string | undefined>;
  createFolder(parentId: string, title: string): Promise<string>;
  renameFolder(id: string, title: string): Promise<void>;
  /** Changes a bookmark's title, and its URL when one is given. */
  updateBookmark(id: string, changes: { title: string; url?: string }): Promise<void>;
  /** Removes a folder with everything in it. */
  removeFolderTree(id: string): Promise<void>;
  /** Whether a folder with this id exists. */
  folderExists(id: string): Promise<boolean>;
  /** The node with everything below it, or undefined when there is none. */
  subTree(id: string): Promise<BookmarkNode | undefined>;
  /** Every bookmark, folder and separator, below the browser's root folder, which is the node returned. */
  tree(): Promise<BookmarkNode>;
  /** Creates a bookmark in a folder, at an index in it (at its end without one), and returns its id. */
  create(bookmark: { parentId: string; index?: number; title: string; url: string }): Promise<string>;
  /** Removes a bookmark, a separator or an empty folder; a folder that holds anything is refused. */
  remove(id: string): Promise<void>;
  /** Moves a node into a folder, at an index in it (at its end without one). */
  move(id: string, destination: { parentId: string; index?: number }): Promise<void>;
  /** Registers a listener for every bookmark change. */
  onChanged(listener: BookmarkListener): void;
  /** Registers a listener for every bookmark created; folders and separators are left out. */
  onCreated(listener: (bookmark: CreatedBookmark) => void): void;
  /** Registers a listener for every bookmark, folder or separator removed. */
  onRemoved(listener: (removed: RemovedBookmark) => void): void;
}

/** An open tab. */
export interface Tab {
  /** The browser's id for the tab, valid until the browser restarts. */
  id: number;
  windowId: number;
  /** The container the tab is in (Firefox's `cookieStoreId`). */
  containerId: string;
  url: string | undefined;
  /** The page's title, when the browser reports one. */
  title?: string;
}

/** The active tab of the browser window that has focus. */
export interface ActiveTab extends Tab {
  /** Whether the tab is in a private window. */
  private: boolean;
}

/** Tabs: opened in a Space's container, focused, and followed when they close. */
export interface TabAdapter {
  /** Opens a URL in a new tab in the container, and returns the tab. */
  open(url: string, containerId: string): Promise<Tab>;
  /** Makes the tab the active one in its window and focuses the window. */
  focus(tab: Tab): Promise<void>;
  /** Shows another URL in the tab. */
  navigate(id: number, url: string): Promise<void>;
  /** The open tab with this id, or undefined when there is none. */
  get(id: number): Promise<Tab | undefined>;
  /** Every open tab. */
  all(): Promise<Tab[]>;
  /**
   * The active tab of the browser window that has focus, or undefined while
   * no browser window has it (another app or the bookmark manager has it).
   */
  active(): Promise<ActiveTab | undefined>;
  /** Registers a listener for every tab that closes. */
  onRemoved(listener: (tabId: number) => void): void;
  /** Registers a listener for every tab whose URL or title changes, with the tab as it is now. */
  onUpdated(listener: (tab: Tab) => void): void;
  /** Registers a listener for each tab the user moved into another container: dragged to another group in Chrome (ARC-150). */
  onContainerChanged?(listener: (tab: Tab) => void): void;
}

/** The extension's local storage (`storage.local` in Firefox). */
export interface StorageAdapter {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  /** Removes the key and its value. */
  remove(key: string): Promise<void>;
}

/** Images the browser decodes and draws itself, without any network call. */
export interface ImageAdapter {
  /**
   * Scales a data: image down to fit a square of `size` px and returns it as
   * a data: PNG, or undefined when the browser cannot decode the image.
   */
  scaleDown(url: string, size: number): Promise<string | undefined>;
}

/** An open sidebar panel or options page, connected to the core for as long as it is open. */
export interface SidebarPort {
  /** Sends the page a message. */
  post(message: unknown): void;
  /** Registers a listener for the page closing. */
  onDisconnect(listener: () => void): void;
}

/**
 * Why the background script started, as the browser reports it: the extension
 * was installed, or updated or reloaded while the browser ran on, or the
 * browser itself started (an update of the browser included).
 */
export type StartReport = "installed" | "updated" | "browserStarted";

/** The browser's reports on the extension's life. */
export interface LifecycleAdapter {
  /**
   * Registers a listener for the report of why the background script started.
   * It comes once, after the script's first run; a background script that the
   * browser stopped and starts again while the extension ran on gets none.
   */
  onStarted(listener: (report: StartReport) => void): void;
}

/** A command's key, as the user set it in the browser; an empty key is none. */
export interface CommandShortcut {
  name: string;
  shortcut: string;
  /** Whether the key differs from the one the manifest suggests on this platform. */
  changed: boolean;
  /** The command's words in the browser's shortcut page, where the browser gives them. */
  description?: string;
}

/** The extension's keyboard commands, whose keys the user can change in the browser. */
export interface CommandAdapter {
  /** Registers a listener for every command whose key the user pressed, by the command's name. */
  onCommand(listener: (name: string) => Promise<void> | void): void;
  /**
   * Registers a listener for every command whose key the script in a web page
   * took (ARC-123), by the command's name, with the page's tab.
   */
  onPageCommand(listener: (name: string, tabId: number) => Promise<void> | void): void;
  /** Registers a listener for every change of a command's key. */
  onShortcutChange(listener: () => void): void;
  /** Every command with its key now (ARC-114). */
  shortcuts(): Promise<CommandShortcut[]>;
  /**
   * The browser's page where only the user sets a key (Chrome, ARC-147); when
   * there is one, setShortcut is never called.
   */
  readonly shortcutsPage?: string;
  /** Sets a command's key; the empty key removes it. */
  setShortcut(name: string, shortcut: string): Promise<void>;
}

/** The build of the extension that runs: its version and its release channel. */
export interface BuildInfo {
  version: string;
  /** "alpha", "beta", "stable", or "development" for a build without a release. */
  channel: string;
}

/** The extension's own pages. */
export interface PageAdapter {
  /** Opens the guided setup page in a new tab. */
  openSetupGuide(): Promise<void>;
  /** Opens the browser's page where the user sets the extension's keys, where it has one (Chrome, ARC-149). */
  openShortcutsPage?(): Promise<void>;
}

/** Searches with the browser's default search engine (ARC-50). */
export interface SearchAdapter {
  /**
   * Shows the default engine's results for the text in the tab. The browser
   * runs the search; the extension neither picks nor changes the engine.
   */
  query(tabId: number, text: string): Promise<void>;
  /** The name of the default search engine, which the command bar's last line names; undefined when there is none. */
  defaultEngine(): Promise<string | undefined>;
}

/**
 * A pinned tab's name as its page's title (ARC-76), through a script in the
 * page: no browser API sets a tab's title (docs/spikes/tab-titles.md).
 */
export interface TabTitleAdapter {
  /**
   * Shows the name as the title of the tab's page, and keeps it there while
   * the page changes its own title, until the page fights back. Where the
   * browser runs no script (its own pages, restricted domains, the PDF
   * viewer), the tab keeps its title and the promise still resolves.
   * `ownTitle` is the page's own title the core kept: a page that shows the
   * name while the script's state is gone (the extension reloaded) gets it
   * back on a restore.
   */
  name(tabId: number, name: string, ownTitle?: string): Promise<void>;
  /**
   * Gives the tab's page its own latest title back; a tab with no name shown
   * is left as it is. With `shown`, a page that shows that name while the
   * script's state is gone (the extension reloaded) gets the kept title.
   */
  restore(tabId: number, shown?: ShownName): Promise<void>;
}

/** A name a tab shows from before an extension reload (ARC-77), and the page's own title the core kept. */
export interface ShownName {
  name: string;
  ownTitle: string;
}

export interface BrowserAdapter {
  /** Registers the handler for messages the sidebar sends to the core. */
  onMessage(handler: MessageHandler): void;
  /** Registers a listener for every sidebar panel that opens and connects to the core. */
  onSidebarConnect(listener: (port: SidebarPort) => void): void;
  /** Registers a listener for every options page that opens and connects to the core (ARC-97). */
  onOptionsConnect(listener: (port: SidebarPort) => void): void;
  readonly containers: ContainerAdapter;
  readonly bookmarks: BookmarkAdapter;
  readonly tabs: TabAdapter;
  readonly storage: StorageAdapter;
  /**
   * Storage that lasts while the browser and the extension run
   * (`storage.session` in Firefox): cleared when the browser restarts and
   * when the extension reloads or updates.
   */
  readonly session: StorageAdapter;
  readonly lifecycle: LifecycleAdapter;
  readonly tabList: TabListAdapter;
  readonly commands: CommandAdapter;
  readonly pages: PageAdapter;
  readonly copyUrl: CopyUrlAdapter;
  readonly tabVisibility: TabVisibilityAdapter;
  readonly search: SearchAdapter;
  readonly images: ImageAdapter;
  readonly tabTitles: TabTitleAdapter;
  readonly visits: VisitAdapter;
  readonly commandBar: CommandBarAdapter;
  readonly build: BuildInfo;
}
