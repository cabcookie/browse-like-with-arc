// The parts of the WebExtension API the adapters use that Firefox and Chrome
// both have (docs/spikes/chrome.md, §6; ARC-140). The calls only Firefox has
// are typed in src/adapters/firefox/firefox.ts. WXT's `browser` is typed
// after Chrome's API, which has no bookmark `type`, so the adapters type
// what they use themselves.

import { browser } from "wxt/browser";

export interface BookmarkTreeNode {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  /** Firefox gives a node's kind; Chrome gives none. */
  type?: "bookmark" | "folder" | "separator";
  /** When the node was first added, in milliseconds since the epoch. */
  dateAdded?: number;
  children?: BookmarkTreeNode[];
}

export interface BrowserTab {
  id?: number;
  windowId?: number;
  url?: string;
  title?: string;
  incognito?: boolean;
  active?: boolean;
  /** When the tab was last active, in milliseconds since the epoch. */
  lastAccessed?: number;
  /** Whether the tab plays sound. */
  audible?: boolean;
  /** Whether the tab is pinned with the browser's own pinning. */
  pinned?: boolean;
}

export interface BrowserWindow<Tab extends BrowserTab = BrowserTab> {
  focused: boolean;
  incognito: boolean;
  tabs?: Tab[];
}

export interface StorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface Event<Listener, Filter = never> {
  addListener(listener: Listener, filter?: Filter): void;
}

export interface RuntimePort {
  name: string;
  postMessage(message: unknown): void;
  onMessage: Event<(message: unknown) => void>;
  onDisconnect: Event<() => void>;
}

/** The API both browsers have, with the tab as the browser gives it. */
export interface WebExtension<Tab extends BrowserTab = BrowserTab> {
  runtime: {
    onMessage: {
      addListener(listener: (message: unknown, sender: { tab?: Tab }) => Promise<unknown> | undefined): void;
    };
    onConnect: Event<(port: RuntimePort) => void>;
    connect(details: { name: string }): RuntimePort;
    sendMessage(message: unknown): Promise<unknown>;
    /** The full URL of a file in the extension, from its path in the build. */
    getURL(path: string): string;
    onInstalled: Event<(details: { reason: "install" | "update" | "browser_update" | "shared_module_update" }) => void>;
    onStartup: Event<() => void>;
    getPlatformInfo(): Promise<{ os: string }>;
    /** The extension's manifest: its version, and each command's suggested keys by platform. */
    getManifest(): { version: string; commands?: Record<string, { suggested_key?: Record<string, string> }> };
  };
  commands: {
    onCommand: Event<(name: string) => void>;
    /** Every command with the key the user set; the shortcut is empty when the user removed it. */
    getAll(): Promise<{ name?: string; shortcut?: string }[]>;
  };
  action: {
    /** Opens the toolbar button's popup in the focused window. */
    openPopup(): Promise<void>;
    setTitle(details: { title: string }): Promise<void>;
  };
  scripting: {
    /**
     * Runs a function, or a script from the build, in a tab's top page, in the
     * extension's isolated world, and resolves with what it returned, once a
     * promise it returned settled; needs a host permission for the page.
     */
    executeScript<Args extends unknown[]>(
      details:
        | { target: { tabId: number }; func: (...args: Args) => void; args?: Args }
        | { target: { tabId: number }; files: string[] },
    ): Promise<{ result?: unknown }[]>;
    /** Runs scripts from the build in every page that loads and matches, until they are unregistered. */
    registerContentScripts(
      scripts: { id: string; js: string[]; matches: string[]; runAt: "document_start"; persistAcrossSessions: boolean }[],
    ): Promise<void>;
    unregisterContentScripts(filter: { ids: string[] }): Promise<void>;
    getRegisteredContentScripts(filter: { ids: string[] }): Promise<{ id: string }[]>;
  };
  search: {
    /** Searches with the default engine; without a disposition, in the tab given. */
    query(details: { text: string; tabId?: number }): Promise<void>;
  };
  bookmarks: {
    getChildren(id: string): Promise<BookmarkTreeNode[]>;
    create(details: { parentId: string; index?: number; title: string; url: string }): Promise<BookmarkTreeNode>;
    update(id: string, changes: { title: string }): Promise<BookmarkTreeNode>;
    removeTree(id: string): Promise<void>;
    get(id: string): Promise<BookmarkTreeNode[]>;
    getSubTree(id: string): Promise<BookmarkTreeNode[]>;
    getTree(): Promise<BookmarkTreeNode[]>;
    remove(id: string): Promise<void>;
    move(id: string, destination: { parentId: string; index?: number }): Promise<BookmarkTreeNode>;
    onCreated: Event<(id: string, node: BookmarkTreeNode) => void>;
    onChanged: Event<(id: string, changes: { title?: string; url?: string }) => void>;
    onMoved: Event<(id: string, moveInfo: { parentId: string; index: number }) => void>;
    onRemoved: Event<(id: string, removeInfo: { parentId: string; index: number; node: BookmarkTreeNode }) => void>;
  };
  tabs: {
    create(details: { url: string; active: boolean }): Promise<Tab>;
    update(tabId: number, changes: { active: boolean } | { url: string }): Promise<Tab>;
    get(tabId: number): Promise<Tab>;
    /** The tab an extension page runs in; undefined in a popup or the sidebar. */
    getCurrent(): Promise<Tab | undefined>;
    /** Sends a message to the extension's scripts in the tab's pages. */
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    query(filter: { active?: boolean; lastFocusedWindow?: boolean }): Promise<Tab[]>;
    onRemoved: Event<(tabId: number, removeInfo: { windowId: number; isWindowClosing: boolean }) => void>;
  };
  windows: {
    update(windowId: number, changes: { focused: boolean }): Promise<unknown>;
    getCurrent(): Promise<{ id?: number }>;
    getLastFocused(details: { populate: boolean }): Promise<BrowserWindow<Tab>>;
  };
  storage: {
    /** Fires for every change of a stored value, with the area's name. */
    onChanged: Event<(changes: Record<string, { newValue?: unknown }>, area: string) => void>;
    local: StorageArea;
    session: StorageArea;
  };
}

export const webExtension = browser as unknown as WebExtension;

/** Whether a node is a folder; Firefox gives a `type`, Chrome only a missing URL. */
export const isFolder = (node: BookmarkTreeNode): boolean =>
  node.type !== undefined ? node.type === "folder" : node.url === undefined;
