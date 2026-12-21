// Hiding a Space's tabs in Chrome (ARC-141): Chrome has no tabs.hide, so the
// Space's group collapses, and a tab is hidden while its Space's group is
// collapsed (spike §2). A tab outside every Space's group is never hidden.

import type { TabVisibilityAdapter, VisibleTab } from "../../core/tabs/adapter";
import { chromeApi, NO_GROUP } from "./chrome";
import type { SpaceGroups } from "./space-groups";

export class ChromeTabVisibility implements TabVisibilityAdapter {
  constructor(private readonly groups: SpaceGroups) {}

  async all(): Promise<VisibleTab[]> {
    const [tabs, groups, spaceGroups] = await Promise.all([
      chromeApi.tabs.query({}),
      chromeApi.tabGroups.query({}),
      this.groups.spaceOfGroups(),
    ]);
    const collapsed = new Set(groups.filter((group) => group.collapsed).map((group) => group.id));
    return Promise.all(
      tabs.map(async (tab) => {
        const groupId = tab.groupId ?? NO_GROUP;
        return {
          id: tab.id ?? -1,
          windowId: tab.windowId ?? -1,
          containerId: await this.groups.containerOf(tab),
          url: tab.url,
          hidden: spaceGroups.has(groupId) && collapsed.has(groupId),
          lastAccessed: tab.lastAccessed ?? 0,
          active: tab.active ?? false,
          audible: tab.audible ?? false,
          pinned: tab.pinned ?? false,
        };
      }),
    );
  }

  async hide(tabIds: number[]): Promise<void> {
    await this.setCollapsed(tabIds, true);
  }

  async show(tabIds: number[]): Promise<void> {
    await this.setCollapsed(tabIds, false);
  }

  /** Collapses or expands the Spaces' groups that hold the tabs. */
  private async setCollapsed(tabIds: number[], collapsed: boolean): Promise<void> {
    const ids = new Set(tabIds);
    const spaceGroups = await this.groups.spaceOfGroups();
    const groupIds = new Set(
      (await chromeApi.tabs.query({}))
        .filter((tab) => tab.id !== undefined && ids.has(tab.id) && spaceGroups.has(tab.groupId ?? NO_GROUP))
        .map((tab) => tab.groupId ?? NO_GROUP),
    );
    await Promise.all(
      [...groupIds].map((groupId) => chromeApi.tabGroups.update(groupId, { collapsed }).catch(() => undefined)),
    );
  }
}
