// Open tabs through Firefox's tabs API, for the temporary tabs and adoption.

import { browser } from "wxt/browser";
import type { NewTab, OpenTab, TabListAdapter } from "../../core/tabs/adapter";
import { firefox } from "./firefox";
import { firefoxTabUpdates, type ListenToTabUpdates } from "./tab-updates";

/** Firefox's default cookie store: a tab outside every container. */
const DEFAULT_CONTAINER = "firefox-default";

/** A tab as Firefox's tabs API gives it; fields are missing without permission. */
interface FirefoxTab {
  id?: number;
  windowId?: number;
  index: number;
  active: boolean;
  cookieStoreId?: string;
  url?: string;
  title?: string;
  favIconUrl?: string;
}

interface Event<Listener, Extra = never> {
  addListener(listener: Listener, extra?: Extra): void;
}

/** The part of Firefox's tabs API this file uses, typed as Firefox documents it. */
interface FirefoxTabsApi {
  query(filter: Record<string, never>): Promise<FirefoxTab[]>;
  get(tabId: number): Promise<FirefoxTab>;
  create(details: {
    cookieStoreId: string;
    url?: string;
    windowId?: number;
    index?: number;
    active: boolean;
  }): Promise<FirefoxTab>;
  remove(tabId: number): Promise<void>;
  reload(tabId: number): Promise<void>;
  update(tabId: number, changes: { active: true } | { url: string }): Promise<FirefoxTab>;
  onActivated: Event<(activeInfo: { tabId: number; windowId: number }) => void>;
  onCreated: Event<(tab: FirefoxTab) => void>;
  onMoved: Event<(tabId: number) => Promise<void>>;
  onAttached: Event<(tabId: number) => Promise<void>>;
  onRemoved: Event<(tabId: number) => void>;
}

const tabs = (browser as unknown as { tabs: FirefoxTabsApi }).tabs;

const toOpenTab = (tab: FirefoxTab): OpenTab => ({
  id: tab.id ?? -1,
  windowId: tab.windowId ?? -1,
  index: tab.index,
  active: tab.active,
  containerId:
    tab.cookieStoreId === undefined || tab.cookieStoreId === DEFAULT_CONTAINER
      ? undefined
      : tab.cookieStoreId,
  url: tab.url ?? "",
  title: tab.title ?? "",
  favIconUrl: tab.favIconUrl,
});

export class FirefoxTabList implements TabListAdapter {
  constructor(private readonly updates: ListenToTabUpdates = firefoxTabUpdates) {}

  async all(): Promise<OpenTab[]> {
    return (await tabs.query({})).map(toOpenTab);
  }

  async create({ containerId, ...details }: NewTab): Promise<OpenTab> {
    return toOpenTab(await tabs.create({ cookieStoreId: containerId, ...details }));
  }

  async remove(tabId: number): Promise<void> {
    await tabs.remove(tabId);
  }

  async navigate(tabId: number, url: string): Promise<void> {
    await tabs.update(tabId, { url });
  }

  async activate(tabId: number): Promise<void> {
    await tabs.update(tabId, { active: true });
  }

  async focusWindow(windowId: number): Promise<void> {
    await firefox.windows.update(windowId, { focused: true });
  }

  async current(): Promise<OpenTab | undefined> {
    // getLastFocused rejects when Firefox has no browser window left.
    const window = await firefox.windows.getLastFocused({ populate: true }).catch(() => undefined);
    if (!window || window.incognito) return undefined;
    const tab = (window.tabs as FirefoxTab[] | undefined)?.find((t) => t.active);
    return tab && toOpenTab(tab);
  }

  async reload(tabId: number): Promise<void> {
    await tabs.reload(tabId);
  }

  onActivated(listener: (tabId: number, windowId: number) => void): void {
    tabs.onActivated.addListener(({ tabId, windowId }) => listener(tabId, windowId));
  }

  onCreated(listener: (tab: OpenTab) => void): void {
    tabs.onCreated.addListener((tab) => {
      ((globalThis as unknown as { arcTrace: unknown[] }).arcTrace ??= []).push(["created", tab.id, tab.url, Date.now()]);
      listener(toOpenTab(tab));
    });
  }

  onUpdated(listener: (tab: OpenTab) => void): void {
    this.updates<FirefoxTab>(["url", "title", "favIconUrl"], (_tabId, _changes, tab) => listener(toOpenTab(tab)));
  }

  onLoaded(listener: (tabId: number) => void): void {
    this.updates(["status"], (tabId, changes) => {
      if (changes.status === "complete") listener(tabId);
    });
  }

  onMoved(listener: (tab: OpenTab) => void): void {
    // Both events give only the tab's id; the tab is read again after them.
    const moved = async (tabId: number) => {
      // get() rejects when the tab closed in the meantime; its removal is reported.
      const tab = await tabs.get(tabId).catch(() => undefined);
      if (tab) listener(toOpenTab(tab));
    };
    tabs.onMoved.addListener(moved);
    tabs.onAttached.addListener(moved);
  }

  onRemoved(listener: (tabId: number) => void): void {
    tabs.onRemoved.addListener((tabId) => listener(tabId));
  }

  onFirstRequest(listener: (tabId: number, url: string) => Promise<boolean>): void {
    type Details = { tabId: number; url: string; cookieStoreId?: string };
    const webRequest = (browser as unknown as {
      webRequest: { onBeforeRequest: { addListener(l: (d: Details) => unknown, f: object, x: string[]): void } };
    }).webRequest;
    webRequest.onBeforeRequest.addListener(
      (details) => {
        ((globalThis as unknown as { arcTrace: unknown[] }).arcTrace ??= []).push(["req", details.tabId, details.url, details.cookieStoreId, Date.now()]);
        if (details.tabId < 0 || details.cookieStoreId !== "firefox-default") return undefined;
        return listener(details.tabId, details.url).then((cancel) => ({ cancel }));
      },
      { urls: ["<all_urls>"], types: ["main_frame"] },
      ["blocking"],
    );
  }
}
