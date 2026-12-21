// The command bar in Firefox, which tells the extension when the user
// changes a key (commands.onChanged).

import { COMMAND_BAR_COMMAND } from "../../core/command-bar/popup";
import { SharedCommandBar } from "../shared/command-bar";
import { firefox } from "./firefox";

export class FirefoxCommandBar extends SharedCommandBar {
  onShortcutChange(listener: () => void): void {
    firefox.commands.onChanged.addListener(({ name }) => {
      if (name === COMMAND_BAR_COMMAND) listener();
    });
  }
}
