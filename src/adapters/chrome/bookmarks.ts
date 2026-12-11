// Bookmark folders in Chrome (docs/spikes/chrome.md, §5): "Other bookmarks"
// has no fixed id but a folder type, and bookmarks.create takes no type.

import { FirefoxBookmarks } from "../firefox/bookmarks";
import { firefox, type BookmarkTreeNode } from "../firefox/firefox";

/** Chrome's top folders, with the folder type Chrome 134 added. */
type TopFolder = BookmarkTreeNode & { folderType?: string; syncing?: boolean };

/** The id of the bookmarks tree's root in Chrome. */
const ROOT_ID = "0";

export class ChromeBookmarks extends FirefoxBookmarks {
  /**
   * There may be two "Other bookmarks": one on this device and one of the
   * signed-in account. The one on this device is always there.
   */
  override async otherBookmarksId(): Promise<string> {
    const top = (await firefox.bookmarks.getChildren(ROOT_ID)) as TopFolder[];
    const other = top.filter((folder) => folder.folderType === "other");
    const folder = other.find((f) => !f.syncing) ?? other[0];
    if (!folder) throw new Error("Chrome has no Other bookmarks folder");
    return folder.id;
  }

  override async createFolder(parentId: string, title: string): Promise<string> {
    const create = firefox.bookmarks.create as (details: { parentId: string; title: string }) => Promise<BookmarkTreeNode>;
    return (await create({ parentId, title })).id;
  }
}
