// Where the command bar opens (ARC-94, choices 28 and 30): over the web page
// whose script took the key, as an overlay, and as the toolbar button's popup
// where the overlay cannot run: where no such page has the keyboard (Firefox's
// address bar, its own pages, the sidebar), where the page refuses the
// overlay, and where its field does not get the keyboard. Nothing opens while
// the flag "command-bar" is off.

import { COMMAND_BAR_FEATURE } from "../experimental/features";
import type { ExperimentalFlags } from "../experimental/flags";
import type { CommandBarAdapter, CommandTab } from "./adapter";

/** Whether the overlay may run in a page at the address: a web page or a file. */
export function overlayMayRun(url: string | undefined): boolean {
  return url !== undefined && /^(https?|file):/i.test(url);
}

/**
 * Opens the command bar for a key the script took in a page of the tab, or,
 * with no tab, for the key's command. Where no overlay can run, the popup
 * opens before anything waits: Firefox ESR 140 opens it only while it
 * handles the key press.
 */
export async function openCommandBar(
  adapter: CommandBarAdapter,
  flags: ExperimentalFlags,
  tab?: CommandTab,
): Promise<void> {
  if (!flags.isOn(COMMAND_BAR_FEATURE)) return;
  if (tab && overlayMayRun(tab.url) && (await adapter.showOverlay(tab.id))) return;
  await adapter.openPopup();
}
