// A Space's colour as Chrome's group colour (docs/design/chrome.md, "Spaces
// as tab groups"): the Space keeps Firefox's colour names, so its settings
// move between the two browsers, and the Chrome adapter maps them one to one.

import type { SpaceColor } from "../../core/adapter";
import type { GroupColor } from "./chrome";

const GROUP_COLORS: Record<SpaceColor, GroupColor> = {
  blue: "blue",
  turquoise: "cyan",
  green: "green",
  yellow: "yellow",
  orange: "orange",
  red: "red",
  pink: "pink",
  purple: "purple",
  toolbar: "grey",
};

export const groupColor = (color: SpaceColor): GroupColor => GROUP_COLORS[color];

/** A group's colour as the Space's: the one Space colour that maps to it. */
export const spaceColor = (color: GroupColor): SpaceColor =>
  (Object.keys(GROUP_COLORS) as SpaceColor[]).find((space) => GROUP_COLORS[space] === color) ?? "blue";
