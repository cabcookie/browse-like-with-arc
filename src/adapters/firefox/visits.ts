// Pages a tab finished loading, and favicons a tab shows later, through
// Firefox's tabs.onUpdated, for each Space's list of visited pages (ARC-79,
// ARC-101). Firefox's history is never read.

import type { PageVisit, TabFavicon, VisitAdapter } from "../../core/visits/adapter";
import type { FirefoxTab } from "./firefox";
import { firefoxTabUpdates, type ListenToTabUpdates } from "./tab-updates";

/** Firefox's default cookie store: a tab outside every container. */
const DEFAULT_CONTAINER = "firefox-default";

type UpdatedTab = FirefoxTab & { status?: string; favIconUrl?: string };

const containerOf = (tab: UpdatedTab): string | undefined =>
  tab.cookieStoreId === undefined || tab.cookieStoreId === DEFAULT_CONTAINER ? undefined : tab.cookieStoreId;

export class FirefoxVisits implements VisitAdapter {
  constructor(private readonly updates: ListenToTabUpdates = firefoxTabUpdates) {}

  onVisited(listener: (visit: PageVisit) => void): void {
    this.updates<UpdatedTab>(["status"], (tabId, changes, tab) => {
        if (changes.status !== "complete" || tab.url === undefined) return;
        listener({
          tabId,
          containerId: containerOf(tab),
          url: tab.url,
          title: tab.title ?? "",
          private: tab.incognito === true,
          ...(tab.favIconUrl === undefined ? {} : { favIconUrl: tab.favIconUrl }),
        });
    });
  }

  onFavicon(listener: (change: TabFavicon) => void): void {
    this.updates<UpdatedTab>(["favIconUrl"], (tabId, changes, tab) => {
        if (changes.favIconUrl === undefined || tab.url === undefined) return;
        listener({
          tabId,
          containerId: containerOf(tab),
          url: tab.url,
          private: tab.incognito === true,
          favIconUrl: changes.favIconUrl,
        });
    });
  }
}
