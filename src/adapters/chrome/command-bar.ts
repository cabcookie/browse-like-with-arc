// The command bar in Chrome (ARC-151, docs/design/chrome.md "The command bar"
// and choice 5). The toolbar button opens the side panel, so the action has
// no popup: the adapter sets the bar's popup only while it opens it, and a
// click on the button opens the side panel again. The button's tooltip is the
// side panel's, so the command bar's key is not shown there. Chrome fires the
// key the user bound on its shortcut page as a command, with the tab it was
// pressed on, everywhere, web pages included: the core shows the overlay over
// a web page and the popup elsewhere. Chrome keeps its own new tab page, and
// has no commands.onChanged, so a changed key is not heard.

import type { CommandTab } from "../../core/command-bar/adapter";
import { COMMAND_BAR_COMMAND } from "../../core/command-bar/popup";
import { SharedCommandBar } from "../shared/command-bar";
import { chromeApi } from "./chrome";

/** The command bar's page, as WXT writes the popup entrypoint. */
const POPUP = "popup.html";

export class ChromeCommandBar extends SharedCommandBar {
  override async openPopup(): Promise<void> {
    await chromeApi.action.setPopup({ popup: POPUP });
    try {
      await chromeApi.action.openPopup();
    } finally {
      // The open popup stays; the button's next click opens the side panel.
      await chromeApi.action.setPopup({ popup: "" });
    }
  }

  override onCommandKey(listener: (tab?: CommandTab) => Promise<void> | void): void {
    super.onCommandKey(listener);
    chromeApi.commands.onCommand.addListener((name, tab) => {
      if (name !== COMMAND_BAR_COMMAND) return;
      const pressedOn = tab?.id === undefined ? undefined : { id: tab.id, url: tab.url };
      void Promise.resolve(listener(pressedOn)).catch((error: unknown) => {
        console.error("Browse-like-with-Arc: the command bar did not open", error);
      });
    });
  }

  /** The tooltip stays the side panel's. */
  override async setTooltip(): Promise<void> {}

  onShortcutChange(): void {}

  override newTabPage(): undefined {
    return undefined;
  }
}
