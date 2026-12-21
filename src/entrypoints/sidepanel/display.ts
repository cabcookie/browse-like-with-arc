// How the sidebar shows addresses, favicons and Space colours (ARC-33); in
// Chrome, the colours of the Spaces' tab groups (ARC-148).

import { SPACE_COLORS, type SpaceColor } from "../../core/adapter";
import { PICKABLE_COLORS } from "../../core/spaces/colors";

/** Pages that show no address of their own: the header leaves its field empty. */
const BLANK_PAGES = new Set(["about:blank", "about:newtab", "about:home", "about:privatebrowsing"]);

/** The address as the header shows it while the user is not editing: no scheme, no lone slash. */
export function shownAddress(url: string | undefined): string {
  if (url === undefined || BLANK_PAGES.has(url)) return "";
  const web = /^https?:\/\//i.exec(url);
  if (!web) return url;
  const rest = url.slice(web[0].length);
  return rest.endsWith("/") && rest.indexOf("/") === rest.length - 1 ? rest.slice(0, -1) : rest;
}

/** The address the user edits: the full URL, or nothing on a page without one. */
export function editedAddress(url: string | undefined): string {
  return url === undefined || BLANK_PAGES.has(url) ? "" : url;
}

/**
 * The favicon the sidebar may show. Only a data: image is shown, the tab's
 * own or the one the core kept for a closed pinned entry (ARC-68): loading a
 * favicon from the web would be a network call of the extension's own,
 * outside every Space's container (principles 2, 3).
 */
export function shownFavicon(url: string | undefined): string | undefined {
  return url?.startsWith("data:image/") ? url : undefined;
}

/** Firefox's container colours, which the Space icons take. */
const FIREFOX_COLOR_VALUES: Record<SpaceColor, string> = {
  blue: "#37adff",
  turquoise: "#00c79a",
  green: "#51cd00",
  yellow: "#ffcb00",
  orange: "#ff9f00",
  red: "#ff613d",
  pink: "#ff4bda",
  purple: "#af51f5",
  toolbar: "#8f8f9d",
};

/**
 * Chrome's tab group colours, light and dark, so a Space's dot matches its
 * group's chip (docs/design/chrome.md, choice 6): turquoise is Chrome's cyan,
 * toolbar its grey.
 */
const CHROME_COLOR_VALUES: Record<SpaceColor, string> = {
  blue: "light-dark(#1a73e8, #8ab4f8)",
  turquoise: "light-dark(#007b83, #78d9ec)",
  green: "light-dark(#1e8e3e, #81c995)",
  yellow: "light-dark(#f9ab00, #fdd663)",
  orange: "light-dark(#fa903e, #fcad70)",
  red: "light-dark(#d93025, #f28b82)",
  pink: "light-dark(#d01884, #ff8bcb)",
  purple: "light-dark(#a142f4, #d7aefb)",
  toolbar: "light-dark(#5f6368, #dadce0)",
};

const inChrome = () => import.meta.env.BROWSER === "chrome";

/** The colours the Space card offers: Firefox's eight, or Chrome's nine with grey last (frame new-space). */
export const cardColors = (): readonly SpaceColor[] => (inChrome() ? SPACE_COLORS : PICKABLE_COLORS);

/** A Space's colour as the build's browser draws it. */
export const spaceColorValue = (color: SpaceColor): string =>
  (inChrome() ? CHROME_COLOR_VALUES : FIREFOX_COLOR_VALUES)[color];
