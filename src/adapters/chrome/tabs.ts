// Tabs in Chrome (ARC-141): a tab's container is its group's Space, and a tab
// opened for a Space goes into that Space's group in its window.

import type { ActiveTab, Tab, TabAdapter } from "../../core/adapter";
import { chromeApi, type ChromeTab } from "./chrome";
import type { SpaceGroups } from "./space-groups";
import { chromeTabUpdates } from "./tab-updates";
import { onUpdated } from "../shared/tab-updates";

export class ChromeTabs implements TabAdapter {
  constructor(private readonly groups: SpaceGroups) {}

  private async toTab(tab: ChromeTab): Promise<Tab> {
    return {
      id: tab.id ?? -1,
      windowId: tab.windowId ?? -1,
      containerId: await this.groups.containerOf(tab),
      url: tab.url,
      ...(tab.title === undefined ? {} : { title: tab.title }),
    };
  }

  async open(url: string, containerId: string): Promise<Tab> {
    return this.toTab(await this.groups.open({ url, active: true }, containerId));
  }

  async focus(tab: Tab): Promise<void> {
    await chromeApi.tabs.update(tab.id, { active: true });
    await chromeApi.windows.update(tab.windowId, { focused: true });
  }

  async navigate(id: number, url: string): Promise<void> {
    await chromeApi.tabs.update(id, { url });
  }

  async get(id: number): Promise<Tab | undefined> {
    // get() rejects for an id that names no open tab.
    const tab = await chromeApi.tabs.get(id).catch(() => undefined);
    return tab && this.toTab(tab);
  }

  async all(): Promise<Tab[]> {
    return Promise.all((await chromeApi.tabs.query({})).map((tab) => this.toTab(tab)));
  }

  async active(): Promise<ActiveTab | undefined> {
    // getLastFocused rejects when Chrome has no browser window left.
    const window = await chromeApi.windows.getLastFocused({ populate: true }).catch(() => undefined);
    const tab = window?.focused ? window.tabs?.find((t) => t.active) : undefined;
    return tab && window && { ...(await this.toTab(tab)), private: window.incognito };
  }

  onRemoved(listener: (tabId: number) => void): void {
    chromeApi.tabs.onRemoved.addListener((tabId) => listener(tabId));
  }

  /**
   * Reports each tab that changed group, with its container once the
   * adapter's own groupings are done: a tab the adapter put in its Space's
   * group reports its Space, one the user dragged reports where it went (ARC-150).
   */
  onContainerChanged(listener: (tab: Tab) => void): void {
    onUpdated<ChromeTab>().addListener((tabId, changes) => {
      if (!("groupId" in changes)) return;
      void (async () => {
        await this.groups.settled();
        const tab = await this.get(tabId);
        if (tab) listener(tab);
      })();
    });
  }

  onUpdated(listener: (tab: Tab) => void): void {
    chromeTabUpdates<ChromeTab>(["url", "title"], (_tabId, _changes, tab) => {
      void this.toTab(tab).then(listener);
    });
  }
}
