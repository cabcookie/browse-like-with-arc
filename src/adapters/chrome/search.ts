// Searching with Chrome's default engine (ARC-151, docs/design/chrome.md
// "Adapter plan"), with the `search` permission the owner approved in ARC-34.
// Chrome's search.query, like Firefox's, takes no engine and loads the
// results page itself; Chrome has no search.get, so the engine's name is not
// known and the command bar names none.

import type { SearchAdapter } from "../../core/adapter";
import { chromeApi } from "./chrome";

export class ChromeSearch implements SearchAdapter {
  async query(tabId: number, text: string): Promise<void> {
    await chromeApi.search.query({ text, tabId });
  }

  async defaultEngine(): Promise<undefined> {
    return undefined;
  }
}
