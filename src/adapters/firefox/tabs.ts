// Tabs through Firefox's tabs and windows APIs.

import type { ActiveTab, Tab, TabAdapter } from "../../core/adapter";
import { firefox, type FirefoxTab } from "./firefox";
import { firefoxTabUpdates, type ListenToTabUpdates } from "./tab-updates";

/** Firefox's default container, for a tab that names none. */
const DEFAULT_CONTAINER = "firefox-default";

const toTab = (tab: FirefoxTab): Tab => ({
  id: tab.id ?? -1,
  windowId: tab.windowId ?? -1,
  containerId: tab.cookieStoreId ?? DEFAULT_CONTAINER,
  url: tab.url,
  ...(tab.title === undefined ? {} : { title: tab.title }),
});

export class FirefoxTabs implements TabAdapter {
  constructor(private readonly updates: ListenToTabUpdates = firefoxTabUpdates) {}

  async open(url: string, containerId: string): Promise<Tab> {
    return toTab(await firefox.tabs.create({ url, cookieStoreId: containerId, active: true }));
  }

  async focus(tab: Tab): Promise<void> {
    await firefox.tabs.update(tab.id, { active: true });
    await firefox.windows.update(tab.windowId, { focused: true });
  }

  async navigate(id: number, url: string): Promise<void> {
    await firefox.tabs.update(id, { url });
  }

  async get(id: number): Promise<Tab | undefined> {
    // get() rejects for an id that names no open tab.
    return firefox.tabs.get(id).then(toTab, () => undefined);
  }

  async all(): Promise<Tab[]> {
    return (await firefox.tabs.query({})).map(toTab);
  }

  async active(): Promise<ActiveTab | undefined> {
    // The bookmark manager and other apps are no browser windows: while one
    // has focus, the last focused browser window is not focused.
    const window = await firefox.windows.getLastFocused({ populate: true });
    const tab = window.focused ? window.tabs?.find((t) => t.active) : undefined;
    return tab && { ...toTab(tab), private: window.incognito };
  }

  onRemoved(listener: (tabId: number) => void): void {
    firefox.tabs.onRemoved.addListener((tabId) => listener(tabId));
  }

  onUpdated(listener: (tab: Tab) => void): void {
    // Only a new URL or title matters to drift; in Firefox the filter keeps
    // the core asleep through loading states, favicons and the like.
    this.updates<FirefoxTab>(["url", "title"], (_tabId, _changes, tab) => listener(toTab(tab)));
  }
}
