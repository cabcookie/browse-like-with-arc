// The core's answers to the sidebar panel's messages (ARC-33).

import type { BrowserAdapter } from "../adapter";
import { addressTarget } from "./address";
import { isImportableFoldersRequest, isImportFolderRequest, isUndoImportRequest } from "./import-messages";
import {
  isCloseEntryTabRequest,
  isCloseTemporaryTabRequest,
  isCreateFolderRequest,
  isDeleteFolderRequest,
  isEditEntryRequest,
  isFocusTemporaryTabRequest,
  isMovePinnedRequest,
  isNavigateTabRequest,
  isPinTabRequest,
  isReloadTabRequest,
  isRenameFolderRequest,
  isSetFolderOpenRequest,
  isSidebarStateRequest,
  isSwitchSpaceRequest,
} from "./messages";
import { spaceAction } from "./space-actions";
import { sidebarState, type SidebarSources } from "./state";

/**
 * The work that answers a sidebar message, or undefined when the message is
 * not one of the sidebar's. The caller runs it once the core has started.
 */
export function sidebarAction(
  message: unknown,
  adapter: BrowserAdapter,
  parts: SidebarSources,
): (() => Promise<unknown>) | undefined {
  const { spaces, pinned, temporaryTabs, folders } = parts;
  if (isSidebarStateRequest(message)) return () => sidebarState(parts);
  if (isSwitchSpaceRequest(message)) return () => spaces.switchTo(message.spaceId);
  const space = spaceAction(message, spaces, adapter.containers.pickableColors);
  if (space) return space;
  if (isSetFolderOpenRequest(message)) return () => folders.setOpen(message.folderId, message.open);
  if (isMovePinnedRequest(message)) {
    return () => pinned.move(message.id, { parentId: message.parentId, index: message.index });
  }
  if (isCreateFolderRequest(message)) return () => pinned.createFolder(message.parentId, message.title.trim());
  if (isRenameFolderRequest(message)) return () => pinned.renameFolder(message.id, message.title.trim());
  if (isEditEntryRequest(message)) {
    const { id, title, url } = message;
    return () => pinned.editEntry(id, url === undefined ? { title } : { title, url });
  }
  if (isPinTabRequest(message)) {
    const { tabId, parentId, index } = message;
    return () => pinned.pinTab(tabId, parentId === undefined ? undefined : { parentId, index: index! });
  }
  if (isDeleteFolderRequest(message)) {
    return () => pinned.deleteFolder(message.id, { confirmed: message.confirmed === true });
  }
  if (isImportableFoldersRequest(message)) return () => pinned.importableFolders();
  if (isImportFolderRequest(message)) return () => pinned.importFolder(message.spaceId, message.folderId);
  if (isUndoImportRequest(message)) return () => pinned.undoImport(message.importId);
  if (isCloseEntryTabRequest(message)) return () => pinned.closeTab(message.entryId);
  if (isCloseTemporaryTabRequest(message)) return () => temporaryTabs.close(message.tabId);
  if (isFocusTemporaryTabRequest(message)) return () => temporaryTabs.focus(message.tabId);
  if (isReloadTabRequest(message)) return () => adapter.tabList.reload(message.tabId);
  if (isNavigateTabRequest(message)) {
    return async () => {
      const target = addressTarget(message.text);
      if (target === undefined) return false;
      if ("url" in target) await adapter.tabs.navigate(message.tabId, target.url);
      else await adapter.search.query(message.tabId, target.search);
      return true;
    };
  }
  return undefined;
}
