import type {
  BookmarkAdapter,
  CreatedBookmark,
  RemovedBookmark,
  BookmarkListener,
  BookmarkNode,
  BrowserAdapter,
  CommandAdapter,
  CommandShortcut,
  ContainerAdapter,
  LifecycleAdapter,
  MessageHandler,
  PageAdapter,
  SearchAdapter,
  SidebarPort,
  SpaceColor,
  StartReport,
  StorageAdapter,
  TabAdapter,
} from "../../src/core/adapter";
import { FakeTabs, FakeTabAdapter } from "./fake-tabs";
import { FakeTabTitles, FakeTabTitlesAdapter } from "./fake-tab-titles";
import type { TabListAdapter } from "../../src/core/tabs/adapter";
import type { CopyUrlAdapter, FocusedTab } from "../../src/core/copy-url/adapter";
import { FakeTabList, FakeTabListAdapter } from "./fake-tab-list";
import type { TabVisibilityAdapter } from "../../src/core/tabs/adapter";
import { FakeTabVisibility, FakeTabVisibilityAdapter } from "./fake-tab-visibility";
import { FakeVisits, FakeVisitAdapter } from "./fake-visits";
import { FakeCommandBar, FakeCommandBarAdapter } from "./fake-command-bar";
import type { VisitAdapter } from "../../src/core/visits/adapter";

export const OTHER_BOOKMARKS = "unfiled_____";

/** Firefox's root folder, which holds the toolbar, the menu and Other Bookmarks. */
export const ROOT = "root________";

interface FakeContainer {
  name: string;
  color: SpaceColor;
  icon: string;
}

export interface FakeNode {
  id: string;
  parentId: string | undefined;
  title: string;
  /** A bookmark has a URL; a folder has none. */
  url?: string;
}

/**
 * A browser with no browser behind it: containers, bookmarks and storage held
 * in memory. Several FakeAdapters can share one FakeBrowser, which is how a
 * test restarts the core.
 */
export class FakeBrowser {
  containers = new Map<string, FakeContainer>();
  nodes = new Map<string, FakeNode>();
  storage = new Map<string, unknown>();
  /** storage.session: cleared when Firefox restarts or the extension reloads. */
  session = new Map<string, unknown>();
  /**
   * What the browser reports to the next core that starts: the extension was
   * installed, updated or reloaded, or Firefox started. A core that starts
   * again on its own, while both kept running, gets no report.
   */
  startReport: StartReport | undefined = "installed";
  tabList = new FakeTabList();
  tabs = new FakeTabs(this);
  tabVisibility = new FakeTabVisibility(this);
  tabTitles = new FakeTabTitles(this);
  /** Pages tabs finished loading (ARC-79). */
  visits = new FakeVisits();
  bookmarkListeners: BookmarkListener[] = [];
  createdListeners: ((bookmark: CreatedBookmark) => void)[] = [];
  removedListeners: ((removed: RemovedBookmark) => void)[] = [];
  commandListeners: ((name: string) => Promise<void> | void)[] = [];
  /** Listeners for a command's key that the script in a web page took (ARC-123). */
  pageCommandListeners: ((name: string, tabId: number) => Promise<void> | void)[] = [];
  /** Listeners for a change of any command's key. */
  shortcutListeners: (() => void)[] = [];
  /** How many times the extension opened its setup guide in a tab. */
  setupGuidesOpened = 0;
  /** The active tab of the focused window, or undefined when no window has focus. */
  focusedTab: FocusedTab | undefined = undefined;
  /** The clipboard's plain text. */
  clipboard: string | undefined = undefined;
  /** Whether the clipboard refuses writes, as Firefox does without user activation. */
  clipboardRefuses = false;
  /** The tab whose page wrote the clipboard last, or undefined when the background script did. */
  clipboardWrittenIn: number | undefined = undefined;
  /** Every search the extension ran with the default engine, oldest first. */
  searches: { tabId: number; text: string }[] = [];
  /** The name of the browser's default search engine, if it has one. */
  defaultEngine: string | undefined = "DuckDuckGo";
  /** The toolbar button and the command bar's key. */
  readonly commandBar = new FakeCommandBar();
  /**
   * The images the browser can decode, by data: URL, each with what scaling it
   * down gives; scaling any other image fails.
   */
  decodable = new Map<string, string>();
  /** Every image the extension asked to scale down, oldest first. */
  scaledDown: { url: string; size: number }[] = [];
  separators = new Set<string>();
  /** The version and channel of this build of the extension. */
  build = { version: "0.2.0", channel: "development" };
  /**
   * Each command's key as the user set it in Manage Extension Shortcuts, and
   * the key the manifest suggests for this platform; an empty key is none.
   */
  shortcuts = new Map<string, { shortcut: string; suggested: string }>([
    ...Array.from({ length: 9 }, (_, i) => [`switch-space-${i + 1}`, { shortcut: `Ctrl+${i + 1}`, suggested: `Ctrl+${i + 1}` }] as const),
    ["copy-url", { shortcut: "Alt+Shift+C", suggested: "Alt+Shift+C" }],
    ["open-command-bar", { shortcut: "Ctrl+Shift+L", suggested: "Ctrl+Shift+L" }],
  ]);
  /** Each node's place among its siblings: they are listed by it. */
  private positions = new Map<string, number>();
  private nextId = 1;

  constructor() {
    this.nodes.set(OTHER_BOOKMARKS, {
      id: OTHER_BOOKMARKS,
      parentId: "root________",
      title: "Other Bookmarks",
    });
  }

  newId(prefix: string): string {
    return `${prefix}${this.nextId++}`;
  }

  /**
   * Adds a node at the end of the parent (or at an index in it), as the user
   * would, outside the extension. A bookmark carries the time it was first
   * added: now, unless it came from Sync or an import, which keep the time it
   * was added on another device or in another browser.
   */
  add(parentId: string, title: string, url?: string, { dateAdded = Date.now(), index }: { dateAdded?: number; index?: number } = {}): string {
    const id = this.newId("bm");
    const siblings = this.children(parentId);
    siblings.splice(index ?? siblings.length, 0, { id, parentId, title, url });
    siblings.forEach((n, i) => this.positions.set(n.id, i));
    this.nodes.set(id, { id, parentId, title, url });
    if (url !== undefined) {
      const created: CreatedBookmark = { id, parentId, title, url, dateAdded };
      for (const listener of this.createdListeners) listener({ ...created });
    }
    this.bookmarksChanged([]);
    return id;
  }

  /** Adds a separator at the end of the parent, as the user would. */
  addSeparator(parentId: string): string {
    const id = this.add(parentId, "");
    this.separators.add(id);
    return id;
  }

  children(parentId: string): FakeNode[] {
    return [...this.nodes.values()]
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => (this.positions.get(a.id) ?? 0) - (this.positions.get(b.id) ?? 0));
  }

  /** Renames a node, as the user would. */
  rename(id: string, title: string): void {
    this.nodes.get(id)!.title = title;
    this.bookmarksChanged([]);
  }

  /** Changes a bookmark's title and URL, as the user would in Firefox's bookmarks. */
  update(id: string, { title, url }: { title: string; url: string }): void {
    const node = this.nodes.get(id)!;
    node.title = title;
    node.url = url;
    this.bookmarksChanged([]);
  }

  /** Moves a node into a folder at an index (at its end without one). */
  move(id: string, parentId: string, index?: number): void {
    const node = this.nodes.get(id)!;
    const from = this.children(node.parentId!).filter((n) => n.id !== id);
    from.forEach((n, i) => this.positions.set(n.id, i));
    const to = this.children(parentId).filter((n) => n.id !== id);
    to.splice(index ?? to.length, 0, node);
    node.parentId = parentId;
    to.forEach((n, i) => this.positions.set(n.id, i));
    this.bookmarksChanged([]);
  }

  /** Removes a node and everything below it, as the user would. */
  removeTree(id: string): void {
    const top = this.nodes.get(id)!;
    const index = this.children(top.parentId!).findIndex((n) => n.id === id);
    const removed: string[] = [];
    const remove = (nodeId: string) => {
      for (const child of this.children(nodeId)) remove(child.id);
      this.nodes.delete(nodeId);
      removed.push(nodeId);
    };
    remove(id);
    const { parentId, title, url } = top;
    const report: RemovedBookmark = { id, parentId: parentId!, index, title, removedIds: removed };
    if (url !== undefined && !this.separators.has(id)) report.url = url;
    for (const listener of this.removedListeners) listener(report);
    this.bookmarksChanged(removed);
  }

  /** The node with everything below it, as the browser's bookmarks API gives it. */
  subTree(id: string): BookmarkNode | undefined {
    const node = this.nodes.get(id);
    if (!node) return undefined;
    const { title, parentId, url } = node;
    if (this.separators.has(id)) return { id, parentId, title, kind: "separator" };
    if (url !== undefined) return { id, parentId, title, kind: "bookmark", url };
    const children = this.children(id).map((child) => this.subTree(child.id)!);
    return { id, parentId, title, kind: "folder", children };
  }

  /** The user presses the key of an extension command; resolves once every listener is done. */
  async pressCommand(name: string): Promise<void> {
    await Promise.all(this.commandListeners.map((listener) => listener(name)));
  }

  /** The user presses a command's key in a web page of the tab, and the script there takes it (ARC-123). */
  async pressCommandInPage(name: string, tabId: number): Promise<void> {
    await Promise.all(this.pageCommandListeners.map((listener) => listener(name, tabId)));
  }

  /** The user sets a command's key in Manage Extension Shortcuts; the empty key removes it. */
  changeShortcut(name: string, shortcut: string): void {
    const command = this.shortcuts.get(name);
    if (!command) throw new Error(`No command ${name}`);
    command.shortcut = shortcut;
    for (const listener of this.shortcutListeners) listener();
  }

  /** Firefox restarts: listeners are gone and every open tab gets a new id. */
  restart(): void {
    this.commandBar.listeners = [];
    this.commandBar.keyListeners = [];
    this.bookmarkListeners = [];
    this.createdListeners = [];
    this.removedListeners = [];
    this.commandListeners = [];
    this.pageCommandListeners = [];
    this.shortcutListeners = [];
    this.session.clear();
    this.startReport = "browserStarted";
    this.tabs.restart();
  }

  /**
   * The background script stops while Firefox runs on (Firefox suspended it,
   * or it crashed): its listeners are gone, storage.session stays.
   */
  stopCore(): void {
    this.commandBar.listeners = [];
    this.commandBar.keyListeners = [];
    this.bookmarkListeners = [];
    this.createdListeners = [];
    this.removedListeners = [];
    this.commandListeners = [];
    this.pageCommandListeners = [];
    this.shortcutListeners = [];
    this.tabs.dropListeners();
  }

  /** The extension reloads or updates while Firefox runs on: its core stops and storage.session is cleared. */
  reloadExtension(): void {
    this.stopCore();
    this.session.clear();
    this.tabTitles.extensionReloaded();
    this.startReport = "updated";
  }

  private bookmarksChanged(removedIds: string[]): void {
    for (const listener of this.bookmarkListeners) listener(removedIds);
  }
}

class FakeContainers implements ContainerAdapter {
  constructor(private readonly browser: FakeBrowser) {}

  async create(name: string, color: SpaceColor, icon: string): Promise<string> {
    const id = this.browser.newId("firefox-container-");
    this.browser.containers.set(id, { name, color, icon });
    return id;
  }

  async update(id: string, changes: { name?: string; color?: SpaceColor }): Promise<void> {
    const container = this.browser.containers.get(id);
    if (!container) throw new Error(`No container ${id}`);
    Object.assign(container, changes);
  }

  async remove(id: string): Promise<void> {
    if (!this.browser.containers.delete(id)) throw new Error(`No container ${id}`);
  }

  async exists(id: string): Promise<boolean> {
    return this.browser.containers.has(id);
  }
}

class FakeBookmarks implements BookmarkAdapter {
  constructor(private readonly browser: FakeBrowser) {}

  private folder(id: string): FakeNode {
    const node = this.browser.nodes.get(id);
    if (!node || node.url !== undefined) throw new Error(`No folder ${id}`);
    return node;
  }

  async otherBookmarksId(): Promise<string> {
    return OTHER_BOOKMARKS;
  }

  async findFolder(parentId: string, title: string): Promise<string | undefined> {
    return this.browser
      .children(parentId)
      .find((n) => n.url === undefined && n.title === title)?.id;
  }

  async createFolder(parentId: string, title: string): Promise<string> {
    this.folder(parentId);
    return this.browser.add(parentId, title);
  }

  async renameFolder(id: string, title: string): Promise<void> {
    this.folder(id);
    this.browser.rename(id, title);
  }

  async updateBookmark(id: string, { title, url }: { title: string; url?: string }): Promise<void> {
    const node = this.browser.nodes.get(id);
    if (!node || node.url === undefined) throw new Error(`No bookmark ${id}`);
    this.browser.update(id, { title, url: url ?? node.url });
  }

  async removeFolderTree(id: string): Promise<void> {
    this.folder(id);
    this.browser.removeTree(id);
  }

  async folderExists(id: string): Promise<boolean> {
    const node = this.browser.nodes.get(id);
    return node !== undefined && node.url === undefined;
  }

  async subTree(id: string): Promise<BookmarkNode | undefined> {
    return this.browser.subTree(id);
  }

  async tree(): Promise<BookmarkNode> {
    const children = this.browser.children(ROOT).map((child) => this.browser.subTree(child.id)!);
    return { id: ROOT, parentId: undefined, title: "", kind: "folder", children };
  }

  async remove(id: string): Promise<void> {
    const node = this.browser.nodes.get(id);
    if (!node) throw new Error(`No bookmark ${id}`);
    if (this.browser.children(id).length > 0) throw new Error(`The folder ${id} is not empty`);
    this.browser.removeTree(id);
  }

  async create({ parentId, index, title, url }: { parentId: string; index?: number; title: string; url: string }): Promise<string> {
    this.folder(parentId);
    return this.browser.add(parentId, title, url, index === undefined ? {} : { index });
  }

  async move(id: string, { parentId, index }: { parentId: string; index?: number }): Promise<void> {
    if (!this.browser.nodes.has(id)) throw new Error(`No bookmark ${id}`);
    this.folder(parentId);
    this.browser.move(id, parentId, index);
  }

  onChanged(listener: BookmarkListener): void {
    this.browser.bookmarkListeners.push(listener);
  }

  onCreated(listener: (bookmark: CreatedBookmark) => void): void {
    this.browser.createdListeners.push(listener);
  }

  onRemoved(listener: (removed: RemovedBookmark) => void): void {
    this.browser.removedListeners.push(listener);
  }
}

class FakeCommands implements CommandAdapter {
  constructor(private readonly browser: FakeBrowser) {}

  onCommand(listener: (name: string) => Promise<void> | void): void {
    this.browser.commandListeners.push(listener);
  }

  onPageCommand(listener: (name: string, tabId: number) => Promise<void> | void): void {
    this.browser.pageCommandListeners.push(listener);
  }

  onShortcutChange(listener: () => void): void {
    this.browser.shortcutListeners.push(listener);
  }

  async shortcuts(): Promise<CommandShortcut[]> {
    return [...this.browser.shortcuts].map(([name, { shortcut, suggested }]) => ({
      name,
      shortcut,
      changed: shortcut !== suggested,
    }));
  }

  async setShortcut(name: string, shortcut: string): Promise<void> {
    const command = this.browser.shortcuts.get(name);
    if (!command) throw new Error(`No command ${name}`);
    command.shortcut = shortcut;
  }
}

class FakePages implements PageAdapter {
  constructor(private readonly browser: FakeBrowser) {}

  async openSetupGuide(): Promise<void> {
    this.browser.setupGuidesOpened++;
  }
}

class FakeCopyUrl implements CopyUrlAdapter {
  constructor(private readonly browser: FakeBrowser) {}

  async focusedTab(): Promise<FocusedTab | undefined> {
    const tab = this.browser.focusedTab;
    return tab && { ...tab };
  }

  async writeText(text: string): Promise<void> {
    if (this.browser.clipboardRefuses) throw new Error("Clipboard write was blocked");
    this.browser.clipboard = text;
    this.browser.clipboardWrittenIn = undefined;
  }

  async writeTextIn(tabId: number, text: string): Promise<void> {
    if (this.browser.clipboardRefuses) throw new Error("Clipboard write was blocked");
    this.browser.clipboard = text;
    this.browser.clipboardWrittenIn = tabId;
  }
}

class FakeStorage implements StorageAdapter {
  constructor(private readonly items: Map<string, unknown>) {}

  async get(key: string): Promise<unknown> {
    // A copy, as storage.local returns: the core never shares objects with it.
    const value = this.items.get(key);
    return value === undefined ? undefined : structuredClone(value);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.items.set(key, structuredClone(value));
  }

  async remove(key: string): Promise<void> {
    this.items.delete(key);
  }
}

/** Hands the browser's start report, if any, to the listeners of the one core that starts. */
class FakeLifecycle implements LifecycleAdapter {
  private readonly report: StartReport | undefined;

  constructor(browser: FakeBrowser) {
    this.report = browser.startReport;
    browser.startReport = undefined;
  }

  onStarted(listener: (report: StartReport) => void): void {
    const { report } = this;
    // Firefox reports after the background script's first run, never during it.
    if (report) setTimeout(() => listener(report));
  }
}

/** A sidebar panel connected to the core: what the core posted to it, in order. */
export interface FakeSidebar {
  posted: unknown[];
  /** The panel closes. */
  disconnect(): void;
}

/** The core's reports a panel got, oldest first: every message but the state. */
export const reportsTo = (sidebar: FakeSidebar): unknown[] =>
  sidebar.posted.filter((message) => (message as { type?: unknown }).type !== "sidebarState");

/** Connects a page to the core's listener, and records what the core posts to it. */
function fakePort(listener: (port: SidebarPort) => void): FakeSidebar {
  const posted: unknown[] = [];
  const disconnected: (() => void)[] = [];
  let open = true;
  listener({
    post: (message) => {
      if (!open) throw new Error("The page is closed");
      posted.push(structuredClone(message));
    },
    onDisconnect: (onDisconnect) => disconnected.push(onDisconnect),
  });
  return {
    posted,
    disconnect: () => {
      open = false;
      for (const onDisconnect of disconnected) onDisconnect();
    },
  };
}

export class FakeAdapter implements BrowserAdapter {
  private handler: MessageHandler | undefined;
  private connectListener: ((port: SidebarPort) => void) | undefined;
  private optionsListener: ((port: SidebarPort) => void) | undefined;
  readonly containers: ContainerAdapter;
  readonly bookmarks: BookmarkAdapter;
  readonly tabs: TabAdapter;
  readonly storage: StorageAdapter;
  readonly session: StorageAdapter;
  readonly lifecycle: LifecycleAdapter;
  readonly tabList: TabListAdapter;
  readonly commands: CommandAdapter;
  readonly pages: PageAdapter;
  readonly copyUrl: CopyUrlAdapter;
  readonly tabVisibility: TabVisibilityAdapter;
  readonly search: SearchAdapter;
  readonly tabTitles: FakeTabTitlesAdapter;
  readonly visits: VisitAdapter;
  readonly commandBar: FakeCommandBarAdapter;
  get build() {
    return { ...this.browser.build };
  }
  readonly images = {
    scaleDown: async (url: string, size: number): Promise<string | undefined> => {
      this.browser.scaledDown.push({ url, size });
      return this.browser.decodable.get(url);
    },
  };

  constructor(readonly browser = new FakeBrowser()) {
    this.containers = new FakeContainers(browser);
    this.bookmarks = new FakeBookmarks(browser);
    this.tabs = new FakeTabAdapter(browser);
    this.storage = new FakeStorage(browser.storage);
    this.session = new FakeStorage(browser.session);
    this.lifecycle = new FakeLifecycle(browser);
    this.tabList = new FakeTabListAdapter(browser.tabList);
    this.commands = new FakeCommands(browser);
    this.pages = new FakePages(browser);
    this.copyUrl = new FakeCopyUrl(browser);
    this.tabVisibility = new FakeTabVisibilityAdapter(browser);
    this.tabTitles = new FakeTabTitlesAdapter(browser);
    this.visits = new FakeVisitAdapter(browser.visits);
    this.search = {
      query: async (tabId, text) => void browser.searches.push({ tabId, text }),
      defaultEngine: async () => browser.defaultEngine,
    };
    this.commandBar = new FakeCommandBarAdapter(browser.commandBar);
  }

  onMessage(handler: MessageHandler): void {
    this.handler = handler;
  }

  onSidebarConnect(listener: (port: SidebarPort) => void): void {
    this.connectListener = listener;
  }

  /** A sidebar panel opens and connects to the core. */
  connectSidebar(): FakeSidebar {
    if (!this.connectListener) throw new Error("The core listens for no sidebar");
    return fakePort(this.connectListener);
  }

  onOptionsConnect(listener: (port: SidebarPort) => void): void {
    this.optionsListener = listener;
  }

  /** An options page opens and connects to the core: what the core posts to it, in order (ARC-97). */
  connectOptions(): FakeSidebar {
    if (!this.optionsListener) throw new Error("The core listens for no options page");
    return fakePort(this.optionsListener);
  }

  send(message: unknown): ReturnType<MessageHandler> {
    if (!this.handler) throw new Error("The core registered no message handler");
    return this.handler(message);
  }
}
