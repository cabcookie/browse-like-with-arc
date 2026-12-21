// The Space actions while the user picks and fills in (ARC-49): which Space
// menu is open, which card is shown, which delete waits for a yes. This is the
// panel's passing state only; every change goes to the core as a request, and
// the state the core sends back shows it.

import type { SidebarSpace } from "../../core/sidebar/state";
import type { SpaceRequest } from "../../core/sidebar/space-messages";
import type { SpaceColor } from "../../core/adapter";
import { firstFreeColor } from "../../core/spaces/colors";
import { cardColors } from "./display";
import type { MenuItem } from "./menu-item";

/** The card on show: New Space with its proposed colour, or Edit Space for a Space. */
export type SpaceCardState =
  | { kind: "new"; color: SpaceColor }
  | { kind: "edit"; space: SidebarSpace; color: SpaceColor };

export class SpaceEditing {
  /** The open Space menu: where it is, and the Space it acts on. */
  menu: { x: number; y: number; space: SidebarSpace } | undefined = $state.raw();
  card: SpaceCardState | undefined = $state.raw();
  /** The Space whose delete waits for the user's yes, with how many pinned tabs go with it. */
  confirming: { space: SidebarSpace; pinned: number } | undefined = $state.raw();

  constructor(
    /** The Spaces, as the core sent them last. */
    private readonly spaces: () => SidebarSpace[],
    private readonly send: (request: SpaceRequest) => Promise<unknown>,
    /** Import bookmark folder…: opens the import card for the Space (ARC-59). */
    private readonly importInto: (space: SidebarSpace) => void = () => undefined,
  ) {}

  /** The plus after the Space icons: New Space, with the first colour no other Space uses. */
  startNew(): void {
    this.card = { kind: "new", color: firstFreeColor(this.spaces().map((s) => s.color)) };
  }

  openMenu(space: SidebarSpace, x: number, y: number): void {
    this.menu = { x, y, space };
  }

  closeMenu(): void {
    this.menu = undefined;
  }

  /**
   * The open menu's items (frame 14), with Import bookmark folder… second. Move left does nothing on the first
   * Space, Move right on the last, and Delete Space… on the only one.
   */
  items(): MenuItem[] {
    const space = this.menu?.space;
    if (!space) return [];
    const count = this.spaces().length;
    const at = this.spaces().findIndex((s) => s.id === space.id);
    const move = (index: number) => () => void this.send({ type: "moveSpace", spaceId: space.id, index });
    return [
      { label: "Edit Space…", run: () => this.startEdit(space) },
      { label: "Import bookmark folder…", run: () => this.importInto(space) },
      "line",
      { label: "Move left", disabled: at <= 0, run: move(at - 1) },
      { label: "Move right", disabled: at < 0 || at >= count - 1, run: move(at + 1) },
      "line",
      { label: "Delete Space…", destructive: true, disabled: count <= 1, run: () => void this.askDelete(space) },
    ];
  }

  /** The card's accent button or Enter: creates the Space, or saves the changes. */
  save(name: string, color: SpaceColor): void {
    const card = this.card;
    this.card = undefined;
    if (card?.kind === "new") void this.send({ type: "newSpace", name, color });
    if (card?.kind === "edit" && (name !== card.space.name || color !== card.space.color)) {
      void this.send({ type: "editSpace", spaceId: card.space.id, name, color });
    }
  }

  cancelCard(): void {
    this.card = undefined;
  }

  /** The red button of the confirmation. */
  confirmDelete(): void {
    const space = this.confirming?.space;
    this.confirming = undefined;
    if (space) void this.send({ type: "deleteSpace", spaceId: space.id, confirmed: true });
  }

  cancelDelete(): void {
    this.confirming = undefined;
  }

  private startEdit(space: SidebarSpace): void {
    // In Firefox "toolbar" is no choice in the card (choice 11); a Space with it starts at the first colour.
    const colors = cardColors();
    const color = colors.includes(space.color) ? space.color : colors[0]!;
    this.card = { kind: "edit", space, color };
  }

  /**
   * Asks the core how many pinned tabs go with the Space, then asks the user.
   * Without an answer no confirmation shows, so none ever leaves out pinned
   * tabs that would be deleted.
   */
  private async askDelete(space: SidebarSpace): Promise<void> {
    const pinned = await this.send({ type: "spacePinnedCount", spaceId: space.id });
    if (typeof pinned === "number") this.confirming = { space, pinned };
  }
}
