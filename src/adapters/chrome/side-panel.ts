// The sidebar as Chrome's side panel (ARC-144, docs/design/chrome.md "The
// side panel"): the toolbar button toggles it (openPanelOnActionClick), and so
// does the suggested key of the command "open-side-panel", in the window the
// key was pressed in. Chrome opens the panel only in response to a user
// action (spike §3), so open() is called at once in the command's listener,
// before anything waits. The panel's page is the sidebar page, with the same
// state from the core in every window. Which windows have their panel open is
// kept in storage.session, for a service worker that stopped in between.

import { webExtension } from "../shared/browser";
import { chromeApi } from "./chrome";

const OPEN_KEY = "chromeSidePanels";

/** The manifest command that opens and closes the panel (wxt.config.ts). */
export const SIDE_PANEL_COMMAND = "open-side-panel";

export class ChromeSidePanel {
  /**
   * The windows whose panel is open, as Chrome reported them. A key pressed
   * while the service worker still reads them, just after it woke, opens the
   * panel, which does nothing where it is open.
   */
  private readonly open = new Set<number>();

  constructor() {
    void chromeApi.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error: unknown) => {
      console.error("Browse-like-with-Arc: the toolbar button cannot open the side panel", error);
    });
    void webExtension.storage.session.get(OPEN_KEY).then((items) => {
      for (const windowId of (items[OPEN_KEY] as number[] | undefined) ?? []) this.open.add(windowId);
    });
    chromeApi.sidePanel.onOpened.addListener(({ windowId }) => {
      this.open.add(windowId);
      this.save();
    });
    chromeApi.sidePanel.onClosed.addListener(({ windowId }) => {
      this.open.delete(windowId);
      this.save();
    });
    chromeApi.commands.onCommand.addListener((name, tab) => {
      if (name !== SIDE_PANEL_COMMAND || tab?.windowId === undefined) return;
      this.toggle(tab.windowId);
    });
  }

  private save(): void {
    void webExtension.storage.session.set({ [OPEN_KEY]: [...this.open] });
  }

  private toggle(windowId: number): void {
    const done = this.open.has(windowId)
      ? chromeApi.sidePanel.close({ windowId })
      : chromeApi.sidePanel.open({ windowId });
    void done.catch((error: unknown) => {
      console.error("Browse-like-with-Arc: the side panel did not open or close", error);
    });
  }
}
