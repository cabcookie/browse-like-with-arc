// The extension's own pages, opened in a tab.

import type { PageAdapter } from "../../core/adapter";
import { webExtension } from "./browser";

/** The setup page's path in the build (src/entrypoints/setup/). */
export const SETUP_GUIDE_PATH = "/setup.html";

export class SharedPages implements PageAdapter {
  async openSetupGuide(): Promise<void> {
    // An extension page belongs to no Space, so it opens outside every Space.
    await webExtension.tabs.create({ url: webExtension.runtime.getURL(SETUP_GUIDE_PATH), active: true });
  }
}
