// The words of the Space cards and the delete Space confirmation (ARC-49,
// frames 4, 10 and 12 of the mock-up approved in ARC-24, ARC-25 and ARC-35;
// the "Every word" table in docs/design/sidebar.md). Chrome's Spaces share
// their logins, so in the Chrome build the cards say so and the confirmation
// promises no logout (ARC-148, docs/design/chrome.md "Logins").

import type { PickableColor } from "../../core/spaces/colors";

/** Firefox's names for its container colours: the tooltips of the colour dots. */
export const COLOR_NAMES: Record<PickableColor, string> = {
  blue: "Blue",
  turquoise: "Turquoise",
  green: "Green",
  yellow: "Yellow",
  orange: "Orange",
  red: "Red",
  pink: "Pink",
  purple: "Purple",
};

const inChrome = () => import.meta.env.BROWSER === "chrome";

/** The Space cards' line under the colour dots: only in Chrome, where Spaces share logins. */
export const loginsLine = (): string | undefined =>
  inChrome() ? "Spaces in Chrome share your logins. To keep logins apart, use a separate Chrome profile." : undefined;

/** The delete Space confirmation's heading, its line, and the red line unless nothing is pinned. */
export function deleteSpaceWords(name: string, pinned: number): { heading: string; lines: string[]; warning?: string } {
  const words = {
    heading: `Delete the Space “${name}”?`,
    lines: [inChrome() ? "Its tabs close." : "Its tabs close, and you are logged out of every site you used in it."],
  };
  if (pinned === 0) return words;
  const tabs = pinned === 1 ? "1 pinned tab is" : `${pinned} pinned tabs are`;
  return { ...words, warning: `Its ${tabs} deleted with it. You cannot undo this.` };
}
