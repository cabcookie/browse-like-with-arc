// The calls of Firefox's WebExtension API that Chrome lacks (docs/spikes/chrome.md,
// §6; ARC-140), typed as Firefox documents them, on top of the API both
// browsers have (src/adapters/shared/browser.ts): containers, hidden tabs,
// keys the extension sets, the installed search engines, and bookmark folders
// created with a type.

import { browser } from "wxt/browser";
import type { SpaceColor } from "../../core/adapter";
import type { BookmarkTreeNode, BrowserTab, BrowserWindow, WebExtension } from "../shared/browser";

interface ContextualIdentity {
  cookieStoreId: string;
  name: string;
  color: string;
  icon: string;
}

export interface FirefoxTab extends BrowserTab {
  cookieStoreId?: string;
  /** Whether an extension hid the tab (tabHide). */
  hidden?: boolean;
}

export type FirefoxWindow = BrowserWindow<FirefoxTab>;

type Shared = WebExtension<FirefoxTab>;

export interface Firefox extends Shared {
  commands: Shared["commands"] & {
    /** Sets a command's key; the empty shortcut removes it. */
    update(details: { name: string; shortcut: string }): Promise<void>;
    onChanged: {
      addListener(listener: (change: { name: string; newShortcut: string; oldShortcut: string }) => void): void;
    };
  };
  search: Shared["search"] & {
    /** The installed engines, the default one marked. */
    get(): Promise<{ name: string; isDefault: boolean }[]>;
  };
  contextualIdentities: {
    create(details: { name: string; color: SpaceColor; icon: string }): Promise<ContextualIdentity>;
    update(cookieStoreId: string, details: { name?: string; color?: SpaceColor }): Promise<ContextualIdentity>;
    remove(cookieStoreId: string): Promise<ContextualIdentity>;
    get(cookieStoreId: string): Promise<ContextualIdentity>;
  };
  bookmarks: Shared["bookmarks"] & {
    create(details: { parentId: string; title: string; type: "folder" }): Promise<BookmarkTreeNode>;
  };
  tabs: Shared["tabs"] & {
    create(details: { url: string; cookieStoreId?: string; active: boolean }): Promise<FirefoxTab>;
    /** Hides the tabs and resolves with the ids it hid; needs tabHide. */
    hide(tabIds: number[]): Promise<number[]>;
    show(tabIds: number[]): Promise<void>;
  };
}

export const firefox = browser as unknown as Firefox;
