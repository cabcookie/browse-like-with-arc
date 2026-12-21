// The user's moves in the browser's own tab strip (ARC-150,
// docs/design/chrome.md choices 1 and 2): Chrome shows each Space as a tab
// group, and the user can act on the groups there. A click on another Space's
// chip switches to that Space, as a click on its dot in the sidebar does, so
// only the active Space's group stays open. A group renamed or recoloured
// gives its Space the new name or colour, and the Space's folder the name,
// so a Space and its group keep one name and still match after a restart.
// The core's own changes come back as reports too; they match the Space and
// change nothing. Firefox reports no such move.

import type { BrowserAdapter, SpaceColor } from "../adapter";
import type { Spaces } from "./spaces";

/**
 * Registers the listeners at once, so no report is lost; a report that comes
 * before the core has started is handled after `ready`. `changed` runs after
 * every change the listeners make.
 */
export function followStripMoves(
  adapter: BrowserAdapter,
  spaces: Spaces,
  ready: Promise<unknown>,
  changed: () => void,
): void {
  const spaceOf = (containerId: string) => spaces.list().find((space) => space.containerId === containerId);
  const later = (work: () => Promise<boolean>) =>
    void ready
      .then(work)
      .then((didChange) => didChange && changed())
      .catch((error: unknown) => console.error("Browse-like-with-Arc: a move in the tab strip was not followed", error));

  adapter.containers.onOpened?.((containerId) =>
    later(async () => {
      const space = spaceOf(containerId);
      // The core's own switch opens the arriving Space's group: it is active by then.
      if (!space || spaces.switching() || space.id === spaces.active()?.id) return false;
      await spaces.switchTo(space.id);
      return true;
    }),
  );

  adapter.containers.onChanged?.((containerId, changes: { name?: string; color?: SpaceColor }) =>
    later(async () => {
      const space = spaceOf(containerId);
      if (!space) return false;
      const name = changes.name?.trim();
      const renamed = name !== undefined && name !== "" && name !== space.name;
      const recoloured = changes.color !== undefined && changes.color !== space.color;
      if (renamed) await spaces.rename(space.id, name);
      if (recoloured) await spaces.recolor(space.id, changes.color!);
      return renamed || recoloured;
    }),
  );
}
