// Changes of a tab through tabs.onUpdated, for drift, the tab list and the
// visited pages. Firefox takes a filter, so it wakes the background script
// only for the changes asked for; Chrome takes none (ARC-138).

import { browser } from "wxt/browser";

/** A tab's properties whose changes the adapter listens for. */
export type TabProperty = "url" | "title" | "favIconUrl" | "status";

export type TabChanges = { [P in TabProperty]?: string };

export type TabUpdateListener<Tab> = (tabId: number, changes: TabChanges, tab: Tab) => void;

/** Calls the listener when one of the properties of an open tab changed. */
export type ListenToTabUpdates = <Tab>(properties: TabProperty[], listener: TabUpdateListener<Tab>) => void;

interface UpdatedEvent<Tab> {
  addListener(listener: TabUpdateListener<Tab>, filter?: { properties: TabProperty[] }): void;
}

export const onUpdated = <Tab>(): UpdatedEvent<Tab> => (browser.tabs as unknown as { onUpdated: UpdatedEvent<Tab> }).onUpdated;

/** Firefox filters the changes itself. */
export const firefoxTabUpdates: ListenToTabUpdates = <Tab>(
  properties: TabProperty[],
  listener: TabUpdateListener<Tab>,
) => {
  onUpdated<Tab>().addListener(listener, { properties });
};
