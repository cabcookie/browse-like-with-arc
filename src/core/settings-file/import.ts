// Imports a settings file (ARC-114, choices 54 and 55): reads and checks the
// whole file, and plans its Spaces, before it writes anything, so an import
// never stops halfway. Then the Spaces, the settings and the keys take the
// file's values at once. Where only the user sets keys (Chrome, ARC-147),
// the import sets none and names the file's keys that differ, for the user to
// bind on the browser's page.

import { readSettingsFile } from "./read";
import { applySpaces, planSpaces } from "./import-spaces";
import type { SettingsFileParts } from "./parts";
import type { CommandShortcut } from "../adapter";

/**
 * What the options page says after an import: how many Spaces came with the
 * settings and whether fields of a newer version were left out (frames 44
 * and 45), or why nothing changed (frames 46 and 47).
 */
export type ImportResult =
  | ({
      outcome: "imported";
      spaces: number;
      leftOut: boolean;
    } & Partial<KeysToBind>)
  | { outcome: "damaged" }
  | { outcome: "newer" };

/** The keys the user is to bind, and the page to bind them on. */
export interface KeysToBind {
  shortcutsPage: string;
  keysToBind: { description: string; shortcut: string }[];
}

/** The file's keys that differ from the ones set, by the words the browser's page shows. */
function keysToBind(
  current: CommandShortcut[],
  shortcuts: Record<string, string>,
) {
  return current
    .filter(
      (command) =>
        command.name in shortcuts &&
        shortcuts[command.name] !== command.shortcut,
    )
    .map((command) => ({
      description: command.description ?? command.name,
      shortcut: shortcuts[command.name]!,
    }));
}

export async function importSettings(
  parts: SettingsFileParts,
  text: string,
): Promise<ImportResult> {
  const { adapter, spaces, adoption, cleanUpPeriod, experimental, folders } =
    parts;
  const current = await adapter.commands.shortcuts();
  const reading = readSettingsFile(
    text,
    current.map((command) => command.name),
  );
  if (reading.outcome !== "read") return reading;
  const { data, leftOut } = reading;
  const plan = await planSpaces(
    adapter,
    spaces,
    data.spaces,
    data.activeSpaceId,
  );
  await applySpaces(adapter, spaces, plan);
  await adoption.setEnabled(data.adoptTabs);
  await cleanUpPeriod.startAgain(data.cleanUp);
  await experimental.setSwitch(data.experimental);
  await folders.replace(data.collapsedFolders);
  const imported = {
    outcome: "imported" as const,
    spaces: data.spaces.length,
    leftOut,
  };
  const { shortcutsPage } = adapter.commands;
  if (shortcutsPage !== undefined)
    return {
      ...imported,
      shortcutsPage,
      keysToBind: keysToBind(current, data.shortcuts),
    };
  for (const [name, shortcut] of Object.entries(data.shortcuts))
    await adapter.commands.setShortcut(name, shortcut);
  return imported;
}
