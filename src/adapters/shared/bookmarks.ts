// Bookmark folders through the bookmarks API Firefox and Chrome both have.
// Where "Other bookmarks" is and how a folder is made differ, so each
// browser's adapter says (ARC-140).

import type {
  BookmarkAdapter,
  BookmarkListener,
  BookmarkNode,
  CreatedBookmark,
  RemovedBookmark,
} from "../../core/adapter";
import { isFolder, webExtension, type BookmarkTreeNode } from "./browser";

export abstract class SharedBookmarks implements BookmarkAdapter {
  abstract otherBookmarksId(): Promise<string>;

  abstract createFolder(parentId: string, title: string): Promise<string>;

  async findFolder(parentId: string, title: string): Promise<string | undefined> {
    const children = await webExtension.bookmarks.getChildren(parentId);
    return children.find((node) => isFolder(node) && node.title === title)?.id;
  }

  async renameFolder(id: string, title: string): Promise<void> {
    await webExtension.bookmarks.update(id, { title });
  }

  async updateBookmark(id: string, changes: { title: string; url?: string }): Promise<void> {
    await webExtension.bookmarks.update(id, changes);
  }

  async removeFolderTree(id: string): Promise<void> {
    await webExtension.bookmarks.removeTree(id);
  }

  async folderExists(id: string): Promise<boolean> {
    // get() rejects for an id that names no bookmark.
    return webExtension.bookmarks.get(id).then(
      ([node]) => node !== undefined && isFolder(node),
      () => false,
    );
  }

  async subTree(id: string): Promise<BookmarkNode | undefined> {
    // getSubTree() rejects for an id that names no bookmark.
    return webExtension.bookmarks.getSubTree(id).then(
      ([node]) => node && toNode(node),
      () => undefined,
    );
  }

  async tree(): Promise<BookmarkNode> {
    const [root] = await webExtension.bookmarks.getTree();
    if (!root) throw new Error("The browser gave no bookmark tree");
    return toNode(root);
  }

  async remove(id: string): Promise<void> {
    // remove() rejects for a folder that is not empty.
    await webExtension.bookmarks.remove(id);
  }

  async create(bookmark: { parentId: string; index?: number; title: string; url: string }): Promise<string> {
    return (await webExtension.bookmarks.create(bookmark)).id;
  }

  async move(id: string, destination: { parentId: string; index?: number }): Promise<void> {
    await webExtension.bookmarks.move(id, destination);
  }

  onChanged(listener: BookmarkListener): void {
    const { onCreated, onChanged, onMoved, onRemoved } = webExtension.bookmarks;
    onCreated.addListener(() => listener([]));
    onChanged.addListener(() => listener([]));
    onMoved.addListener(() => listener([]));
    onRemoved.addListener((_id, { node }) => listener(idsIn(node)));
  }

  onCreated(listener: (bookmark: CreatedBookmark) => void): void {
    webExtension.bookmarks.onCreated.addListener((id, node) => {
      if (kindOf(node) !== "bookmark" || node.url === undefined) return;
      const { parentId = "", title } = node;
      listener({ id, parentId, title, url: node.url, dateAdded: node.dateAdded ?? 0 });
    });
  }

  onRemoved(listener: (removed: RemovedBookmark) => void): void {
    webExtension.bookmarks.onRemoved.addListener((id, { parentId, index, node }) => {
      const removed: RemovedBookmark = { id, parentId, index, title: node.title, removedIds: idsIn(node) };
      if (kindOf(node) === "bookmark" && node.url !== undefined) removed.url = node.url;
      listener(removed);
    });
  }
}

function kindOf(node: BookmarkTreeNode): BookmarkNode["kind"] {
  if (node.type !== undefined) return node.type;
  return node.url === undefined ? "folder" : "bookmark";
}

function toNode(node: BookmarkTreeNode): BookmarkNode {
  const { id, parentId, title } = node;
  const kind = kindOf(node);
  if (kind === "bookmark") return { id, parentId, title, kind, url: node.url };
  if (kind === "separator") return { id, parentId, title, kind };
  return { id, parentId, title, kind, children: (node.children ?? []).map(toNode) };
}

/** The node's id and the ids of everything below it. */
const idsIn = (node: BookmarkTreeNode): string[] => [node.id, ...(node.children ?? []).flatMap(idsIn)];
