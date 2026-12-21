// Pinned entries and their bound tabs in the core (GENESIS.md, requirement 1).
// The active Space's folder is read as a tree; each entry has at most one
// bound tab. Every browser call goes through the adapter.

import type { BookmarkNode, BrowserAdapter, CreatedBookmark, RemovedBookmark, Tab } from "../adapter";
import type { UnpinnedReport } from "../messages";
import type { Report, SidebarReport } from "../sidebar/channel";
import type { Space } from "../spaces/stored";
import { BrowserSession } from "../browser-session";
import type { Spaces } from "../spaces/spaces";
import { readBindings, rebind, writeBindings, type Binding } from "./bindings";
import { drifted } from "./drift";
import { pinnedAddress } from "./entry-address";
import { pinSpace } from "./pin-filter";
import { TabNames, type NamedEntry, type NamedTab } from "./tab-names";
import { copyContents, deleteCopies, importableFolder, importableFolders, ImportUndos, type ImportFolder } from "./import";
import { inSpaces, undoable, UNDO_MS, Undos, type RemovedEntry, type Unpin } from "./undo";
import { findBelow, toPinnedTree, type PinnedEntry, type PinnedFolder, type PinnedNode } from "./tree";

const outside = (id: string) => new Error(`${id} is not inside the active Space's folder`);

/** The node below the Space's folder; anything else is refused. */
function below(tree: PinnedFolder, id: string): PinnedNode {
  const node = findBelow(tree, id);
  if (!node) throw outside(id);
  return node;
}

/** A folder below the Space's folder; the Space's folder itself is refused. */
function folderBelow(tree: PinnedFolder, id: string): PinnedFolder {
  const node = below(tree, id);
  if (node.kind !== "folder") throw new Error(`${id} is an entry, not a folder`);
  return node;
}

/** The Space's folder itself or a folder below it. */
function folderIn(tree: PinnedFolder, id: string): PinnedFolder {
  return id === tree.id ? tree : folderBelow(tree, id);
}

const holdsEntries = (folder: PinnedFolder): boolean =>
  folder.children.some((child) => child.kind === "entry" || holdsEntries(child));

/** An event whose bookmark or tab is gone by the time it runs needs nothing done. */
const ignore = () => undefined;

export class Pinned {
  /** The binding of each open entry, by entry id. */
  private readonly bindings = new Map<string, Binding>();
  /** The last folder read, until a bookmark changes. */
  private cached: BookmarkNode | undefined;
  /** Counts bookmark changes, so a read that a change overtook is not cached. */
  private changes = 0;
  /** Every action and event runs after the one before, so none sees half of another. */
  private queue: Promise<unknown> = Promise.resolve();
  private readonly changeListeners: (() => void)[] = [];
  private readonly reportListeners: Report[] = [];
  /** Tells whether the stored tab ids still name the same tabs. */
  private readonly session: BrowserSession;
  /** The unpins that can still be undone. */
  private readonly undos = new Undos();
  /** The imports that can still be undone. */
  private readonly imports = new ImportUndos();
  /** The bookmarks an import or an undo created whose creation the browser has not reported yet: they are no pins. */
  private readonly copies = new Set<string>();
  /** While an import or its undo runs, its many bookmark changes tell the listeners once, at its end. */
  private quiet = false;
  /** The name each bound tab shows as its title (ARC-76). */
  private readonly names: TabNames;
  /** Whether a pass that brings the tabs' names in line with their entries waits in the queue. */
  private renaming = false;

  /**
   * Registers the core's listeners at once, so an event that wakes the
   * background script reaches them.
   */
  constructor(
    private readonly adapter: BrowserAdapter,
    private readonly spaces: Spaces,
  ) {
    this.session = new BrowserSession(adapter);
    this.names = new TabNames(adapter.tabTitles);
    adapter.bookmarks.onChanged(() => {
      this.changes++;
      this.cached = undefined;
      if (!this.quiet) this.changed();
      this.renameTabs();
    });
    adapter.bookmarks.onRemoved((removed) => {
      if (removed.url !== undefined || removed.removedIds.some((id) => this.bindings.has(id))) {
        void this.serial(() => this.unpin(removed));
      }
    });
    adapter.bookmarks.onCreated((bookmark) => void this.serial(() => this.pin(bookmark)).catch(ignore));
    adapter.tabs.onRemoved((tabId) => {
      this.names.forget(tabId);
      void this.serial(() => this.unbind((b) => b.tabId === tabId));
    });
    adapter.tabs.onUpdated((tab) => void this.serial(() => this.follow(tab)));
    // A bound tab the user moved into another Space's group, or out of every
    // group, loses its binding; its entry stays and shows as closed (ARC-150,
    // docs/design/chrome.md choice 3).
    adapter.tabs.onContainerChanged?.((tab) => {
      void this.serial(() => this.unbind((b) => b.tabId === tab.id && b.containerId !== tab.containerId));
    });
  }

  /** Registers a listener for every change of the tree: a bookmark, or a binding. */
  onChange(listener: () => void): void {
    this.changeListeners.push(listener);
  }

  private changed(): void {
    for (const listener of this.changeListeners) listener();
  }

  /** Registers a listener for every pin and unpin, to report them to the sidebar. */
  onReport(listener: Report): void {
    this.reportListeners.push(listener);
  }

  private report(report: SidebarReport): void {
    for (const listener of this.reportListeners) listener(report);
  }

  /**
   * The entry's name a bound tab was asked to show as its title (ARC-76), if
   * any: a tab title equal to it is not the page's own, and the extension's
   * own lists leave it out.
   */
  shownName(tabId: number): string | undefined {
    return this.names.shownIn(tabId);
  }

  /**
   * The page's own title the core kept for a bound tab (ARC-77), if any: what
   * a list takes instead of the entry's name the tab shows.
   */
  ownTitle(tabId: number): string | undefined {
    return this.bindingOfTab(tabId)?.title;
  }

  /** Whether the tab is the bound tab of an entry: temporary tabs leave it out. */
  isBoundTab(tabId: number): boolean {
    return this.bindingOfTab(tabId) !== undefined;
  }

  /** Rebuilds the bindings from the open tabs. Call once, after the Spaces started. */
  start(): Promise<void> {
    return this.serial(async () => {
      const { bookmarks, tabs } = this.adapter;
      const stored = await readBindings(this.adapter.storage);
      const kept: Binding[] = [];
      const names = new Map<string, string>();
      for (const binding of stored) {
        const node = await bookmarks.subTree(binding.entryId);
        if (node?.kind !== "bookmark") continue;
        kept.push(binding);
        names.set(binding.entryId, node.title);
      }
      const tabIdsKept = await this.session.tabIdsKept();
      const open = await tabs.all();
      for (const binding of rebind(kept, open, { tabIdsKept, names })) {
        this.bindings.set(binding.entryId, binding);
      }
      await this.save();
      for (const binding of this.bindings.values()) {
        const tab = open.find((t) => t.id === binding.tabId);
        if (tab) await this.showName(binding.entryId, tab, { started: true });
      }
    });
  }

  /** The active Space's folder as a tree, or undefined while there is no active Space. */
  tree(): Promise<PinnedFolder | undefined> {
    return this.serial(async () => (this.spaces.active() ? this.readActive({ fresh: false }) : undefined));
  }

  /** Opens the entry as its bound tab, or focuses the bound tab when it is open. */
  open(entryId: string): Promise<void> {
    return this.serial(async () => {
      const space = this.activeSpace();
      const entry = await this.entry(space, entryId);
      const { tabs } = this.adapter;
      const binding = this.bindings.get(entry.id);
      const bound = binding && (await tabs.get(binding.tabId));
      if (bound) return tabs.focus(bound);
      const tab = await tabs.open(entry.url, space.containerId);
      this.bindings.set(entry.id, {
        entryId: entry.id,
        tabId: tab.id,
        url: entry.url,
        containerId: space.containerId,
      });
      await this.save();
      await tabs.focus(tab);
    });
  }

  /** Closes an open entry's bound tab; the entry stays, and shows as closed. */
  closeTab(entryId: string): Promise<void> {
    return this.serial(async () => {
      const entry = await this.entry(this.activeSpace(), entryId);
      const binding = this.bindings.get(entry.id);
      if (!binding) throw new Error(`The entry ${entryId} has no bound tab`);
      await this.adapter.tabList.remove(binding.tabId);
    });
  }

  /**
   * Takes a drifted entry's bound tab back to the entry's URL. The drift
   * clears at once; the tab's own report of its new page follows.
   */
  takeBack(entryId: string): Promise<void> {
    return this.serial(async () => {
      const entry = await this.entry(this.activeSpace(), entryId);
      const binding = this.bindings.get(entry.id);
      const bound = binding && (await this.adapter.tabs.get(binding.tabId));
      if (!binding || !bound) throw new Error(`The entry ${entryId} has no bound tab`);
      await this.adapter.tabs.navigate(bound.id, entry.url);
      this.bindings.set(entry.id, { ...binding, url: entry.url, title: entry.title });
      await this.save();
    });
  }

  /** Moves an entry or folder to a folder of the active Space, at an index in it. */
  move(id: string, destination: { parentId: string; index?: number }): Promise<void> {
    return this.serial(async () => {
      const tree = await this.activeTree();
      const node = below(tree, id);
      const parent = folderIn(tree, destination.parentId);
      if (node.kind === "folder" && (parent.id === node.id || findBelow(node, parent.id))) {
        throw new Error("A folder cannot move into itself");
      }
      const { index } = destination;
      await this.adapter.bookmarks.move(id, index === undefined ? { parentId: parent.id } : { parentId: parent.id, index });
    });
  }

  /** Creates a folder in the active Space's folder or a folder inside it, and returns its id. */
  createFolder(parentId: string, title: string): Promise<string> {
    return this.serial(async () => {
      const parent = folderIn(await this.activeTree(), parentId);
      return this.adapter.bookmarks.createFolder(parent.id, title);
    });
  }

  /** Renames a folder inside the active Space's folder. */
  renameFolder(id: string, title: string): Promise<void> {
    return this.serial(async () => {
      const folder = folderBelow(await this.activeTree(), id);
      await this.adapter.bookmarks.renameFolder(folder.id, title);
    });
  }

  /**
   * Renames a pinned entry of the active Space, and gives it a new URL when
   * one is given (ARC-72): only this bookmark changes. The URL must be http
   * or https. Its bound tab stays on its page; when that is another page, the
   * entry shows as drifted, and takeBack loads the new URL.
   */
  editEntry(id: string, changes: { title: string; url?: string }): Promise<void> {
    return this.serial(async () => {
      const node = below(await this.activeTree(), id);
      if (node.kind !== "entry") throw new Error(`${id} is a folder, not a pinned entry`);
      const title = changes.title.trim();
      if (title === "") throw new Error("A pinned entry needs a name");
      if (changes.url === undefined) return this.adapter.bookmarks.updateBookmark(node.id, { title });
      const url = pinnedAddress(changes.url);
      if (url === undefined) throw new Error(`${changes.url} is no http or https address`);
      await this.adapter.bookmarks.updateBookmark(node.id, { title, url });
    });
  }

  /**
   * Deletes a folder inside the active Space's folder with everything in it.
   * A folder that holds entries is deleted only with `confirmed` true: the
   * extension never deletes bookmarks silently, so the caller asks the user.
   */
  deleteFolder(id: string, { confirmed = false }: { confirmed?: boolean } = {}): Promise<void> {
    return this.serial(async () => {
      const folder = folderBelow(await this.activeTree(), id);
      if (holdsEntries(folder) && !confirmed) {
        throw new Error(`The folder ${id} holds entries; deleting it needs confirmed: true`);
      }
      await this.adapter.bookmarks.removeFolderTree(folder.id);
    });
  }

  /**
   * Pins the active tab when the new bookmark is of its page (pin-filter.ts):
   * the bookmark moves to the end of the tab's Space's folder, unless it is
   * inside that folder already, and the tab becomes its bound tab, without
   * reloading. A bound tab keeps its entry, unless it drifted to the
   * bookmark's page: it then moves to the new entry, and its old entry stays,
   * closed and unchanged (ARC-40).
   */
  private async pin(bookmark: CreatedBookmark): Promise<void> {
    if (this.copies.delete(bookmark.id) || this.bindings.has(bookmark.id)) return;
    const tab = await this.adapter.tabs.active();
    const space = pinSpace(bookmark, tab, this.spaces.list(), Date.now());
    if (!tab || !space) return;
    const old = this.bindingOfTab(tab.id);
    if (old && !(await this.driftedTo(old, bookmark.url))) return;
    const folder = await this.read(space, { fresh: true });
    if (!folder) return;
    if (!findBelow(folder, bookmark.id)) await this.adapter.bookmarks.move(bookmark.id, { parentId: space.folderId });
    if (old) this.bindings.delete(old.entryId);
    const binding: Binding = { entryId: bookmark.id, tabId: tab.id, url: bookmark.url, containerId: space.containerId };
    if (tab.title !== undefined) binding.title = tab.title;
    this.bindings.set(bookmark.id, binding);
    await this.save();
    this.report({ type: "pinned", entryId: bookmark.id, tabId: tab.id });
    this.names.show(tab, bookmark);
  }

  /**
   * Pins a temporary tab of the active Space with the sidebar's own pin
   * (ARC-73, choices 24 to 26): a new bookmark of the tab's page, with its
   * title, at the place given in the Space's folder, else at its end. The tab
   * is bound to it directly, without reloading, so the pin rule, which binds
   * only the active tab, does not decide which tab it binds. Other folders
   * holding the same page change nothing. Returns the new entry's id.
   */
  pinTab(tabId: number, place?: { parentId: string; index: number }): Promise<{ entryId: string }> {
    return this.serial(async () => {
      const space = this.activeSpace();
      const tree = await this.activeTree();
      const parent = folderIn(tree, place?.parentId ?? tree.id);
      const tab = await this.adapter.tabs.get(tabId);
      if (!tab || tab.containerId !== space.containerId || tab.url === undefined || this.isBoundTab(tabId)) {
        throw new Error(`The tab ${tabId} is no temporary tab of the active Space`);
      }
      const { url } = tab;
      const title = tab.title ?? url;
      const at = place === undefined ? {} : { index: place.index };
      const entryId = await this.adapter.bookmarks.create({ parentId: parent.id, ...at, title, url });
      this.bindings.set(entryId, { entryId, tabId, url, title, containerId: space.containerId });
      await this.save();
      this.report({ type: "pinned", entryId, tabId });
      this.names.show(tab, { title, url });
      return { entryId };
    });
  }

  /**
   * Undoes an unpin within 5 seconds: each entry it took is created again in
   * its folder at its position, the last removed first, so each comes back at
   * its place. An entry that was open binds its tab again if that is still
   * open and unbound; a closed one comes back closed. Returns the new id of
   * the entry that names the unpin.
   */
  undoUnpin(entryId: string): Promise<string> {
    return this.serial(async () => {
      const unpin = this.undos.take(entryId, Date.now());
      if (!unpin) throw new Error(`There is no undo for ${entryId}, or its time is up`);
      let restored: string | undefined;
      let failure: unknown;
      for (const entry of [...unpin.entries].reverse()) {
        try {
          const id = await this.restore(entry);
          if (entry.entryId === entryId) restored = id;
        } catch (error) {
          failure ??= error;
        }
      }
      if (restored === undefined) throw failure;
      return restored;
    });
  }

  /** Creates a removed entry's bookmark again, and binds its tab when that is still open and unbound. */
  private async restore({ parentId, index, title, url, bound }: RemovedEntry): Promise<string> {
    const id = await this.adapter.bookmarks.create({ parentId, index, title, url });
    this.copies.add(id);
    const tab = bound && (await this.adapter.tabs.get(bound.tabId));
    if (tab && tab.containerId === bound.containerId && !this.isBoundTab(tab.id)) {
      const binding: Binding = { entryId: id, tabId: tab.id, url: tab.url ?? url, containerId: bound.containerId };
      if (tab.title !== undefined) binding.title = tab.title;
      this.bindings.set(id, binding);
      await this.save();
      this.report({ type: "pinned", entryId: id, tabId: tab.id });
      this.names.show(tab, { title, url });
    }
    return id;
  }

  /** The bookmark folders an import can copy: every folder outside "Spaces" (ARC-59). */
  async importableFolders(): Promise<ImportFolder[]> {
    return importableFolders(await this.adapter.bookmarks.tree(), this.spaces.rootFolderId());
  }

  /**
   * Copies a folder outside "Spaces" to the end of a Space's folder, as its
   * contents, and keeps the copies for an undo of 5 seconds. The Space need
   * not be the active one. Returns the import's id, the number of bookmarks
   * copied, and the undo's end.
   */
  importFolder(spaceId: string, folderId: string): Promise<{ importId: string; count: number; undoUntil: number }> {
    return this.serial(() =>
      this.quietly(async () => {
        const spaceFolderId = await this.spaces.folderOf(spaceId);
        const { bookmarks } = this.adapter;
        const skip = this.spaces.rootFolderId();
        const source = importableFolder(await bookmarks.tree(), folderId, skip);
        const copies = await copyContents(bookmarks, source, spaceFolderId, skip, (id) => this.copies.add(id));
        const { importId, count, until } = this.imports.add(spaceFolderId, copies, Date.now());
        return { importId, count, undoUntil: until };
      }),
    );
  }

  /** Deletes the copies an import made, within 5 seconds of it, and nothing else. */
  undoImport(importId: string): Promise<void> {
    return this.serial(() =>
      this.quietly(async () => {
        const imported = this.imports.take(importId, Date.now());
        if (!imported) throw new Error(`There is no undo for ${importId}, or its time is up`);
        await deleteCopies(this.adapter.bookmarks, imported);
      }),
    );
  }

  /** Runs the work with the change listeners held, and tells them once at its end. */
  private async quietly<T>(work: () => Promise<T>): Promise<T> {
    this.quiet = true;
    try {
      return await work();
    } finally {
      this.quiet = false;
      this.changed();
    }
  }

  /**
   * Unbinds the entries a removal took away; their tabs stay open as
   * temporary tabs. The removal of a pinned entry's bookmark is an unpin: the
   * core keeps it, with the other entries of its URL removed in the same
   * burst (undo.ts), and offers the undo for 5 seconds once the unpin took a
   * bound entry or several entries.
   */
  private async unpin(removed: RemovedBookmark): Promise<void> {
    const binding = this.bindings.get(removed.id);
    await this.unbind((b) => removed.removedIds.includes(b.entryId));
    const { id: entryId, title, url, parentId, index } = removed;
    if (url === undefined) return;
    if (!binding && !(await this.isInSpaces(parentId))) return;
    const entry: RemovedEntry = { entryId, title, url, parentId, index };
    if (binding) entry.bound = { tabId: binding.tabId, containerId: binding.containerId };
    const now = Date.now();
    const unpin = this.undos.add(entry, now);
    if (unpin.until === undefined && undoable(unpin)) this.offer(unpin, now);
  }

  /** Reports the unpin to the sidebar, whose undo bar offers its undo for 5 seconds. */
  private offer(unpin: Unpin, now: number): void {
    unpin.until = now + UNDO_MS;
    const [first] = unpin.entries;
    const tabId = unpin.entries.find((entry) => entry.bound)?.bound?.tabId;
    const report: UnpinnedReport = { type: "unpinned", entryId: unpin.entryId, title: first!.title, undoUntil: unpin.until };
    if (tabId !== undefined) report.tabId = tabId;
    this.report(report);
  }

  /** Whether a folder is a Space's folder or inside one. */
  private async isInSpaces(folderId: string): Promise<boolean> {
    const root = await this.adapter.bookmarks.subTree(this.spaces.rootFolderId());
    return inSpaces(root, this.spaces.list().map((space) => space.folderId), folderId);
  }

  /**
   * Keeps a bound tab's binding on the page it shows: the binding stays, and
   * its last known URL and title follow the tab. The bookmark never changes.
   * The tab shows its entry's name while it is on the entry's page, and the
   * binding never takes that name for the page's title.
   */
  private async follow(tab: Tab): Promise<void> {
    if (tab.url === undefined) return;
    const binding = this.bindingOfTab(tab.id);
    if (!binding) return;
    const own = tab.title === this.names.shownIn(tab.id) ? undefined : tab.title;
    await this.showName(binding.entryId, tab);
    const title = own ?? binding.title;
    if (binding.url === tab.url && binding.title === title) return;
    const followed: Binding = { ...binding, url: tab.url };
    if (title !== undefined) followed.title = title;
    this.bindings.set(binding.entryId, followed);
    await this.save();
  }

  /**
   * Brings a bound tab's title in line with its entry, read fresh
   * (tab-names.ts), with the page's own title the binding kept. At the
   * core's start, the tab may show the name from before a reload.
   */
  private async showName(entryId: string, tab: NamedTab, { started = false } = {}): Promise<void> {
    const node = await this.adapter.bookmarks.subTree(entryId);
    const entry: NamedEntry | undefined = node?.url === undefined ? undefined : { title: node.title, url: node.url };
    const ownTitle = this.bindings.get(entryId)?.title;
    if (started) this.names.started(tab, entry, ownTitle);
    else this.names.show(tab, entry, ownTitle);
  }

  /**
   * After a bookmark change, shows each bound tab its entry's name as it is
   * now: a renamed entry's tab takes the new name at once, and a tab whose
   * entry got another URL gets its page's title back. A burst of changes
   * runs one pass.
   */
  private renameTabs(): void {
    if (this.renaming) return;
    this.renaming = true;
    void this.serial(async () => {
      this.renaming = false;
      for (const binding of [...this.bindings.values()]) {
        await this.showName(binding.entryId, { id: binding.tabId, url: binding.url });
      }
    });
  }

  /** Whether the binding's tab drifted from its entry to `url`; a binding whose bookmark is gone has not. */
  private async driftedTo(binding: Binding, url: string): Promise<boolean> {
    const entry = await this.adapter.bookmarks.subTree(binding.entryId);
    return entry?.url !== undefined && drifted(entry.url, url);
  }

  private bindingOfTab(tabId: number): Binding | undefined {
    for (const binding of this.bindings.values()) if (binding.tabId === tabId) return binding;
    return undefined;
  }

  /** Drops the bindings that match; their entries stay and show as closed. */
  private async unbind(matches: (binding: Binding) => boolean): Promise<void> {
    const dropped = [...this.bindings.values()].filter(matches);
    if (dropped.length === 0) return;
    for (const binding of dropped) this.bindings.delete(binding.entryId);
    await this.save();
    for (const binding of dropped) this.names.release(binding.tabId);
  }

  private async save(): Promise<void> {
    await writeBindings(this.adapter.storage, [...this.bindings.values()]);
    this.changed();
  }

  /** An entry of the active Space, read fresh so a moved bookmark is never mistaken. */
  private async entry(space: Space, entryId: string): Promise<PinnedEntry> {
    const tree = await this.read(space, { fresh: true });
    const entry = tree && findBelow(tree, entryId);
    if (entry?.kind !== "entry") throw new Error(`No pinned entry ${entryId} in the active Space`);
    return entry;
  }

  /** The Space's folder as a tree; `fresh` reads it from the browser even when cached. */
  private async read(space: Space, { fresh }: { fresh: boolean }): Promise<PinnedFolder | undefined> {
    let folder = this.cached?.id === space.folderId && !fresh ? this.cached : undefined;
    if (!folder) {
      const changes = this.changes;
      folder = await this.adapter.bookmarks.subTree(space.folderId);
      if (changes === this.changes) this.cached = folder;
    }
    return folder && toPinnedTree(folder, (id) => this.bindings.get(id));
  }

  /** The active Space's folder, read fresh: an action never relies on a stale tree. */
  private async activeTree(): Promise<PinnedFolder> {
    const tree = await this.readActive({ fresh: true });
    if (!tree) throw new Error("The active Space's folder is gone");
    return tree;
  }

  /** The active Space's folder; when it is gone, the Spaces recover their folders and it is read once more (ARC-63). */
  private async readActive({ fresh }: { fresh: boolean }): Promise<PinnedFolder | undefined> {
    const tree = await this.read(this.activeSpace(), { fresh });
    if (tree || !(await this.spaces.recover())) return tree;
    return this.read(this.activeSpace(), { fresh: true });
  }

  private activeSpace(): Space {
    const space = this.spaces.active();
    if (!space) throw new Error("There is no active Space");
    return space;
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
