// A pinned tab's name as its page's title (ARC-76), with `scripting` and the
// host permission `<all_urls>` the owner approved in ARC-75. The script runs
// in the bound tab's top page only, and gets the entry's name and the page's
// own title the core kept, and nothing else.

import type { ShownName, TabTitleAdapter } from "../../core/adapter";
import { webExtension } from "./browser";
import { nameInPage, restoreInPage } from "./page-title";

/**
 * Firefox refuses a script in its own pages (about:, view-source:, reader
 * view, the PDF viewer), in file: pages and on restricted domains such as
 * addons.mozilla.org; the tab then keeps its own title, which is all that
 * should happen there.
 */
const refused = () => undefined;

export class SharedTabTitles implements TabTitleAdapter {
  async name(tabId: number, name: string, ownTitle?: string): Promise<void> {
    const args: [string] | [string, string] = ownTitle === undefined ? [name] : [name, ownTitle];
    await webExtension.scripting.executeScript({ target: { tabId }, func: nameInPage, args }).then(refused, refused);
  }

  async restore(tabId: number, shown?: ShownName): Promise<void> {
    const target = { tabId };
    const run = shown
      ? webExtension.scripting.executeScript({ target, func: restoreInPage, args: [shown.name, shown.ownTitle] })
      : webExtension.scripting.executeScript({ target, func: restoreInPage });
    await run.then(refused, refused);
  }
}
