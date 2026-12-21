// Bookmark folders in Firefox: "Other Bookmarks" has a fixed id, and a
// folder is created with its type.

import { SharedBookmarks } from "../shared/bookmarks";
import { firefox } from "./firefox";

/** Firefox's fixed id of the "Other Bookmarks" folder. */
const OTHER_BOOKMARKS_ID = "unfiled_____";

export class FirefoxBookmarks extends SharedBookmarks {
  async otherBookmarksId(): Promise<string> {
    return OTHER_BOOKMARKS_ID;
  }

  async createFolder(parentId: string, title: string): Promise<string> {
    const folder = await firefox.bookmarks.create({ parentId, title, type: "folder" });
    return folder.id;
  }
}
