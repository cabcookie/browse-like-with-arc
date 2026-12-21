// The core's answers to the sidebar's Space messages (ARC-49).

import type { SpaceColor } from "../adapter";
import { PICKABLE_COLORS } from "../spaces/colors";
import type { Spaces } from "../spaces/spaces";
import {
  isDeleteSpaceRequest,
  isEditSpaceRequest,
  isMoveSpaceRequest,
  isNewSpaceRequest,
  isSpacePinnedCountRequest,
} from "./space-messages";

/**
 * The work that answers a Space message, or undefined when the message is not
 * one; a Space's colour is one of `colors`, the browser's pickable colours.
 */
export function spaceAction(
  message: unknown,
  spaces: Spaces,
  colors: readonly SpaceColor[] = PICKABLE_COLORS,
): (() => Promise<unknown>) | undefined {
  if (isNewSpaceRequest(message, colors)) {
    return async () => {
      const space = await spaces.create({ name: message.name.trim(), color: message.color });
      await spaces.switchTo(space.id);
      return space.id;
    };
  }
  if (isEditSpaceRequest(message, colors)) {
    return async () => {
      const space = spaces.list().find((s) => s.id === message.spaceId);
      if (!space) throw new Error(`No Space with id ${message.spaceId}`);
      const name = message.name.trim();
      if (name !== space.name) await spaces.rename(space.id, name);
      if (message.color !== space.color) await spaces.recolor(space.id, message.color);
    };
  }
  if (isDeleteSpaceRequest(message)) {
    return async () => {
      if (message.confirmed !== true) throw new Error("Deleting a Space needs confirmed: true");
      if (spaces.list().length <= 1) throw new Error("The last Space cannot be deleted");
      await spaces.delete(message.spaceId, { deleteFolder: true });
    };
  }
  if (isSpacePinnedCountRequest(message)) return () => spaces.pinnedCount(message.spaceId);
  if (isMoveSpaceRequest(message)) return () => spaces.move(message.spaceId, message.index);
  return undefined;
}
