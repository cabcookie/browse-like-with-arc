// The messages the sidebar sends to create, edit and delete Spaces (ARC-49).

import { ofType } from "../messages";
import type { SpaceColor } from "../adapter";
import { PICKABLE_COLORS } from "../spaces/colors";

/** Asks the core to create a Space and switch to it; the answer is its id. */
export type NewSpaceRequest = { type: "newSpace"; name: string; color: SpaceColor };

/** Asks the core to give a Space this name and colour; its container and folder follow. */
export type EditSpaceRequest = { type: "editSpace"; spaceId: string; name: string; color: SpaceColor };

/**
 * Asks the core to delete a Space with its tabs, its container and its folder
 * (ARC-25, option B); only with `confirmed` true, after the user said yes, and
 * never the last Space.
 */
export type DeleteSpaceRequest = { type: "deleteSpace"; spaceId: string; confirmed?: boolean };

/** Asks how many pinned entries a Space holds, counting its folders; the answer is a number. */
export type SpacePinnedCountRequest = { type: "spacePinnedCount"; spaceId: string };

/**
 * Asks the core to move a Space to another place in the order (ARC-58): `index`
 * is its place once it has moved, as in a move of a pinned entry (ARC-45).
 */
export type MoveSpaceRequest = { type: "moveSpace"; spaceId: string; index: number };

export type SpaceRequest =
  | NewSpaceRequest
  | EditSpaceRequest
  | DeleteSpaceRequest
  | SpacePinnedCountRequest
  | MoveSpaceRequest;

/** A Space's name: text that is more than spaces. */
const isName = (name: unknown): name is string => typeof name === "string" && name.trim() !== "";

/** The colours the user may pick: the browser's, or Firefox's eight. */
type Pickable = readonly SpaceColor[];

const isOneOf = (colors: Pickable, color: unknown): color is SpaceColor =>
  (colors as readonly unknown[]).includes(color);

export function isNewSpaceRequest(message: unknown, colors: Pickable = PICKABLE_COLORS): message is NewSpaceRequest {
  return ofType(message, "newSpace") && isName(message.name) && isOneOf(colors, message.color);
}

export function isEditSpaceRequest(message: unknown, colors: Pickable = PICKABLE_COLORS): message is EditSpaceRequest {
  return (
    ofType(message, "editSpace") &&
    typeof message.spaceId === "string" &&
    isName(message.name) &&
    isOneOf(colors, message.color)
  );
}

export function isDeleteSpaceRequest(message: unknown): message is DeleteSpaceRequest {
  return (
    ofType(message, "deleteSpace") &&
    typeof message.spaceId === "string" &&
    (message.confirmed === undefined || typeof message.confirmed === "boolean")
  );
}

export function isSpacePinnedCountRequest(message: unknown): message is SpacePinnedCountRequest {
  return ofType(message, "spacePinnedCount") && typeof message.spaceId === "string";
}

export function isMoveSpaceRequest(message: unknown): message is MoveSpaceRequest {
  return ofType(message, "moveSpace") && typeof message.spaceId === "string" && Number.isInteger(message.index);
}
