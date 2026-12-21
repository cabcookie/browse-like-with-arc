// Open tabs in Chrome, for the temporary tabs and adoption (ARC-141): a tab's
// container is its group's Space, or none outside every group. A tab the
// adapter opens is reported only once it is in its Space's group, so the core
// never takes it for a tab outside every Space. Adoption moves a tab into the
// Space's group (ARC-142); a tab whose group changed is reported as moved. A
// tab's favicon is reported as a data: image (ARC-146).

import type { NewTab, OpenTab, TabListAdapter } from "../../core/tabs/adapter";
import { onUpdated } from "../shared/tab-updates";
import { chromeApi, type ChromeTab } from "./chrome";
import type { ChromeFavicons } from "./favicons";
import { UNGROUPED, type SpaceGroups } from "./space-groups";
import { chromeTabUpdates } from "./tab-updates";

export class ChromeTabList implements TabListAdapter {
  constructor(
    private readonly groups: SpaceGroups,
    private readonly favicons: ChromeFavicons,
  ) {}

  private async toOpenTab(tab: ChromeTab): Promise<OpenTab> {
    const [container, favIconUrl] = await Promise.all([
      this.groups.containerOf(tab),
      this.favicons.dataImage(tab.url, tab.favIconUrl),
    ]);
    return {
      id: tab.id ?? -1,
      windowId: tab.windowId ?? -1,
      index: tab.index ?? -1,
      active: tab.active ?? false,
      containerId: container === UNGROUPED ? undefined : container,
      url: tab.url ?? "",
      title: tab.title ?? "",
      favIconUrl,
    };
  }

  /** The tab as it is now, once every tab the adapter is opening is in its group. */
  private async fresh(tabId: number): Promise<OpenTab | undefined> {
    await this.groups.settled();
    // get() rejects when the tab closed in the meantime; its removal is reported.
    const tab = await chromeApi.tabs.get(tabId).catch(() => undefined);
    return tab && this.toOpenTab(tab);
  }

  async all(): Promise<OpenTab[]> {
    return Promise.all((await chromeApi.tabs.query({})).map((tab) => this.toOpenTab(tab)));
  }

  async create({ containerId, ...details }: NewTab): Promise<OpenTab> {
    return this.toOpenTab(await this.groups.open(details, containerId));
  }

  async join(tabId: number, containerId: string): Promise<void> {
    await this.groups.join(await chromeApi.tabs.get(tabId), containerId);
  }

  async remove(tabId: number): Promise<void> {
    await chromeApi.tabs.remove(tabId);
  }

  async navigate(tabId: number, url: string): Promise<void> {
    await chromeApi.tabs.update(tabId, { url });
  }

  async activate(tabId: number): Promise<void> {
    await chromeApi.tabs.update(tabId, { active: true });
  }

  async focusWindow(windowId: number): Promise<void> {
    await chromeApi.windows.update(windowId, { focused: true });
  }

  async current(): Promise<OpenTab | undefined> {
    // getLastFocused rejects when Chrome has no browser window left.
    const window = await chromeApi.windows.getLastFocused({ populate: true }).catch(() => undefined);
    if (!window || window.incognito) return undefined;
    const tab = window.tabs?.find((t) => t.active);
    return tab && this.toOpenTab(tab);
  }

  async reload(tabId: number): Promise<void> {
    await chromeApi.tabs.reload(tabId);
  }

  onActivated(listener: (tabId: number, windowId: number) => void): void {
    chromeApi.tabs.onActivated.addListener(({ tabId, windowId }) => listener(tabId, windowId));
  }

  onCreated(listener: (tab: OpenTab) => void): void {
    chromeApi.tabs.onCreated.addListener((tab) => {
      if (tab.id === undefined) return;
      void this.fresh(tab.id).then((open) => open && listener(open));
    });
  }

  onUpdated(listener: (tab: OpenTab) => void): void {
    chromeTabUpdates<ChromeTab>(["url", "title", "favIconUrl"], (_tabId, _changes, tab) => {
      void this.toOpenTab(tab).then(listener);
    });
  }

  onLoaded(listener: (tabId: number) => void): void {
    chromeTabUpdates(["status"], (tabId, changes) => {
      if (changes.status === "complete") listener(tabId);
    });
  }

  onMoved(listener: (tab: OpenTab) => void): void {
    // Both events give only the tab's id; the tab is read again after them.
    const moved = (tabId: number) => void this.fresh(tabId).then((open) => open && listener(open));
    chromeApi.tabs.onMoved.addListener(moved);
    chromeApi.tabs.onAttached.addListener(moved);
    // A tab put in a group, or taken out of one, changed its container.
    onUpdated<ChromeTab>().addListener((tabId, changes) => {
      if ("groupId" in changes) moved(tabId);
    });
  }

  onRemoved(listener: (tabId: number) => void): void {
    chromeApi.tabs.onRemoved.addListener((tabId) => listener(tabId));
  }
}
