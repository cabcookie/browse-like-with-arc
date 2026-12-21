// The command bar page's end of its messages to the core (ARC-91): runtime
// messages, answered by the core's handler in the background script.

import type { CommandBarChannel, NewTabChannel } from "../../command-bar/channel";
import type { CloseNewTabRequest, CommandBarState, CommandBarStateRequest } from "../../core/command-bar/messages";
import type { OpenSearchResultRequest, SearchSpaceRequest, SearchTarget } from "../../core/visits/messages";
import type { SearchResult } from "../../core/visits/search";
import type { CloseOverlayMessage } from "../shared/command-bar-overlay-names";
import { firefox } from "./firefox";

/**
 * Asks the overlay's script in the bar page's tab to close the overlay
 * (ARC-94). Firefox gives an extension page in a web page's iframe no `tabs`,
 * so the background script passes the request on to the page's tab.
 */
export async function closeOverlay(): Promise<void> {
  const message: CloseOverlayMessage = { type: "closeCommandBarOverlay" };
  await firefox.runtime.sendMessage(message);
}

export class FirefoxCommandBarChannel implements CommandBarChannel {
  async barState(): Promise<CommandBarState> {
    const request: CommandBarStateRequest = { type: "commandBarState" };
    return (await firefox.runtime.sendMessage(request)) as CommandBarState;
  }

  async search(query: string, limit: number): Promise<SearchResult[]> {
    const request: SearchSpaceRequest = { type: "searchSpace", query, limit };
    return (await firefox.runtime.sendMessage(request)) as SearchResult[];
  }

  async open(target: SearchTarget): Promise<void> {
    const request: OpenSearchResultRequest = { type: "openSearchResult", result: target };
    await firefox.runtime.sendMessage(request);
  }
}

/** The tab the page runs in; a new tab page always has one. */
async function ownTab(): Promise<number> {
  const tab = await firefox.tabs.getCurrent();
  if (tab?.id === undefined) throw new Error("The new tab page runs in no tab");
  return tab.id;
}

/** The new tab page's end (ARC-95): every request names the page's own tab. */
export class FirefoxNewTabChannel extends FirefoxCommandBarChannel implements NewTabChannel {
  override async open(target: SearchTarget): Promise<void> {
    const request: OpenSearchResultRequest = { type: "openSearchResult", result: target, newTab: await ownTab() };
    await firefox.runtime.sendMessage(request);
  }

  async closeTab(): Promise<boolean> {
    const request: CloseNewTabRequest = { type: "closeNewTab", tabId: await ownTab() };
    return ((await firefox.runtime.sendMessage(request)) as { closed: boolean }).closed;
  }
}
