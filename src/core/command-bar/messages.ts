// What the command bar asks the core before it searches (ARC-91).

import { ofType } from "../messages";

/** Asks what the bar shows; the answer is a CommandBarState. */
export type CommandBarStateRequest = { type: "commandBarState" };

export interface CommandBarState {
  /** Whether the experimental feature "command-bar" is on; while it is off, the bar searches nothing. */
  on: boolean;
  /** The active Space's name, which the empty field and the line for no match name. */
  space: string | undefined;
  /** The name of the browser's default search engine, which the last line names. */
  engine: string | undefined;
  /**
   * The address of the page the user is looking at, which the field shows,
   * selected, when the bar opens (ARC-124); undefined where the bar opens empty.
   */
  address?: string;
}

/**
 * Esc on the extension's new tab page (ARC-95, choice 29): closes the page's
 * tab, unless it is the only tab its window shows; the answer is `{ closed }`.
 */
export type CloseNewTabRequest = { type: "closeNewTab"; tabId: number };

export function isCloseNewTabRequest(message: unknown): message is CloseNewTabRequest {
  return ofType(message, "closeNewTab") && Number.isInteger(message.tabId);
}

export function isCommandBarStateRequest(message: unknown): message is CommandBarStateRequest {
  return ofType(message, "commandBarState");
}
