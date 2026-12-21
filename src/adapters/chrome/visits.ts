// Pages a tab finished loading, and favicons a tab shows later, in Chrome
// (ARC-141): as in Firefox (ARC-79, ARC-101), with the tab's group naming
// its Space, and a favicon as a data: image (ARC-146). Chrome's history is
// never read.

import type { PageVisit, TabFavicon, VisitAdapter } from "../../core/visits/adapter";
import type { ChromeTab } from "./chrome";
import type { ChromeFavicons } from "./favicons";
import { UNGROUPED, type SpaceGroups } from "./space-groups";
import { chromeTabUpdates } from "./tab-updates";

export class ChromeVisits implements VisitAdapter {
  constructor(
    private readonly groups: SpaceGroups,
    private readonly favicons: ChromeFavicons,
  ) {}

  private async spaceOf(tab: ChromeTab): Promise<string | undefined> {
    const container = await this.groups.containerOf(tab);
    return container === UNGROUPED ? undefined : container;
  }

  onVisited(listener: (visit: PageVisit) => void): void {
    chromeTabUpdates<ChromeTab>(["status"], (tabId, changes, tab) => {
      const url = tab.url;
      if (changes.status !== "complete" || url === undefined) return;
      void Promise.all([this.spaceOf(tab), this.favicons.dataImage(url, tab.favIconUrl)]).then(([containerId, favIconUrl]) =>
        listener({
          tabId,
          containerId,
          url,
          title: tab.title ?? "",
          private: tab.incognito === true,
          ...(favIconUrl === undefined ? {} : { favIconUrl }),
        }),
      );
    });
  }

  onFavicon(listener: (change: TabFavicon) => void): void {
    chromeTabUpdates<ChromeTab>(["favIconUrl"], (tabId, changes, tab) => {
      const url = tab.url;
      if (changes.favIconUrl === undefined || url === undefined) return;
      void Promise.all([this.spaceOf(tab), this.favicons.dataImage(url, changes.favIconUrl)]).then(
        ([containerId, favIconUrl]) => {
          if (favIconUrl !== undefined) listener({ tabId, containerId, url, private: tab.incognito === true, favIconUrl });
        },
      );
    });
  }
}
