// Changes of a tab in Chrome, whose tabs.onUpdated takes no filter
// (docs/spikes/chrome.md, §6): the listener hears every change and passes on
// only those of the properties asked for.

import {
  onUpdated,
  type ListenToTabUpdates,
  type TabProperty,
  type TabUpdateListener,
} from "../firefox/tab-updates";

export const chromeTabUpdates: ListenToTabUpdates = <Tab>(
  properties: TabProperty[],
  listener: TabUpdateListener<Tab>,
) => {
  onUpdated<Tab>().addListener((tabId, changes, tab) => {
    if (properties.some((property) => changes[property] !== undefined)) listener(tabId, changes, tab);
  });
};
