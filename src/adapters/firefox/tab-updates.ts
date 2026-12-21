// Changes of a tab in Firefox, whose tabs.onUpdated takes a filter, so it
// wakes the background script only for the changes asked for.

import { onUpdated, type ListenToTabUpdates, type TabProperty, type TabUpdateListener } from "../shared/tab-updates";

export type { ListenToTabUpdates } from "../shared/tab-updates";

/** Firefox filters the changes itself. */
export const firefoxTabUpdates: ListenToTabUpdates = <Tab>(
  properties: TabProperty[],
  listener: TabUpdateListener<Tab>,
) => {
  onUpdated<Tab, { properties: TabProperty[] }>().addListener(listener, { properties });
};
