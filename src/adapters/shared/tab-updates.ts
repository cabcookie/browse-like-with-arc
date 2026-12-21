// Changes of a tab through tabs.onUpdated, for drift, the tab list and the
// visited pages. Both browsers have the event; only Firefox takes a filter,
// so each browser's adapter registers its listener its own way (ARC-138,
// ARC-140).

import { browser } from "wxt/browser";

/** A tab's properties whose changes the adapter listens for. */
export type TabProperty = "url" | "title" | "favIconUrl" | "status";

export type TabChanges = { [P in TabProperty]?: string };

export type TabUpdateListener<Tab> = (tabId: number, changes: TabChanges, tab: Tab) => void;

/** Calls the listener when one of the properties of an open tab changed. */
export type ListenToTabUpdates = <Tab>(properties: TabProperty[], listener: TabUpdateListener<Tab>) => void;

interface UpdatedEvent<Tab, Filter> {
  addListener(listener: TabUpdateListener<Tab>, filter?: Filter): void;
}

/** tabs.onUpdated, with the filter the browser takes, if any. */
export const onUpdated = <Tab, Filter = never>(): UpdatedEvent<Tab, Filter> =>
  (browser.tabs as unknown as { onUpdated: UpdatedEvent<Tab, Filter> }).onUpdated;
