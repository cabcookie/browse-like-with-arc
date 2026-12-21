// The calls of Chrome's extension API that Firefox lacks and the Chrome
// adapter uses (ARC-141, ARC-144, ARC-145): tab groups, a tab's group, the
// side panel, and the offscreen document. Typed after Chrome's API docs, on
// top of the API both browsers have (src/adapters/shared/browser.ts).

import { browser } from "wxt/browser";
import type { BrowserTab, Event, WebExtension } from "../shared/browser";

/** Chrome's tab group colours (`tabGroups.Color`). */
export type GroupColor = "blue" | "cyan" | "green" | "grey" | "orange" | "pink" | "purple" | "red" | "yellow";

/** No group: `tabs.TAB_GROUP_ID_NONE`. */
export const NO_GROUP = -1;

export interface ChromeTab extends BrowserTab {
  index?: number;
  /** The tab's group, or NO_GROUP. */
  groupId?: number;
  favIconUrl?: string;
  status?: string;
}

export interface TabGroup {
  id: number;
  windowId: number;
  title?: string;
  color: GroupColor;
  collapsed: boolean;
}

type Shared = WebExtension<ChromeTab>;

export interface Chrome extends Shared {
  tabs: Shared["tabs"] & {
    create(details: { url?: string; windowId?: number; index?: number; active: boolean }): Promise<ChromeTab>;
    remove(tabId: number): Promise<void>;
    reload(tabId: number): Promise<void>;
    query(filter: Record<string, never>): Promise<ChromeTab[]>;
    /** Adds tabs to a group, or to a new group in a window, and resolves with the group's id. */
    group(details: { tabIds: number[]; groupId?: number; createProperties?: { windowId: number } }): Promise<number>;
    onCreated: Event<(tab: ChromeTab) => void>;
    onActivated: Event<(activeInfo: { tabId: number; windowId: number }) => void>;
    onMoved: Event<(tabId: number) => void>;
    onAttached: Event<(tabId: number) => void>;
  };
  commands: Omit<Shared["commands"], "onCommand" | "getAll"> & {
    /** Chrome passes the tab the user pressed the key on, when there is one. */
    onCommand: Event<(name: string, tab?: ChromeTab) => void>;
    /** Every command with the key the user set, and the manifest's description of it. */
    getAll(): Promise<{ name?: string; shortcut?: string; description?: string }[]>;
  };
  action: Shared["action"] & {
    /** Sets the page the toolbar button opens as its popup; an empty one takes the popup off the button. */
    setPopup(details: { popup: string }): Promise<void>;
  };
  runtime: Shared["runtime"] & {
    /** The extension's open documents of the given kinds, such as its offscreen document. */
    getContexts(filter: { contextTypes: "OFFSCREEN_DOCUMENT"[] }): Promise<{ documentUrl?: string }[]>;
  };
  offscreen: {
    /** Opens the extension's one offscreen document; rejects when one is open already. */
    createDocument(details: { url: string; reasons: "CLIPBOARD"[]; justification: string }): Promise<void>;
  };
  sidePanel: {
    /** Opens the panel in the window; only in response to a user action (spike §3). */
    open(options: { windowId: number }): Promise<void>;
    close(options: { windowId: number }): Promise<void>;
    setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void>;
    onOpened: Event<(info: { windowId: number }) => void>;
    onClosed: Event<(info: { windowId: number }) => void>;
  };
  tabGroups: {
    get(groupId: number): Promise<TabGroup>;
    query(filter: Record<string, never>): Promise<TabGroup[]>;
    update(groupId: number, changes: { title?: string; color?: GroupColor; collapsed?: boolean }): Promise<TabGroup>;
    onCreated: Event<(group: TabGroup) => void>;
    onUpdated: Event<(group: TabGroup) => void>;
    onRemoved: Event<(group: TabGroup) => void>;
  };
}

export const chromeApi = browser as unknown as Chrome;
