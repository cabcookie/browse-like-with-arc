// The command bar over a web page (ARC-94, frame 27, choices 28 and 34): the
// same bar as the popup's, 640 px wide, in the iframe the overlay's script
// put over the dimmed page. Esc, a click outside the card and an opened
// result close the overlay.

import { mount } from "svelte";
import { closeOverlay, FirefoxCommandBarChannel } from "../../adapters/firefox/command-bar-page";
import CommandBar from "../../command-bar/CommandBar.svelte";
import { commandBarKeys } from "../../adapters/shared/command-key";
import "../../command-bar/command-bar.css";
import "./overlay.css";

const target = document.getElementById("app");
if (!target) throw new Error("The overlay page has no #app element");

// The hint at the end of the last line says ⌘↵ on a Mac and Ctrl+Enter elsewhere.
const mac = /Mac/i.test(navigator.platform);

const close = () => {
  closeOverlay().catch((error: unknown) => console.error("Browse-like-with-Arc: the command bar could not close", error));
};

// The iframe is as tall as the bar can grow; a click below the card is on the dimmed page.
document.addEventListener("click", (event) => {
  if (event.target instanceof Element && !event.target.closest(".bar")) close();
});

// ⌘L and the command bar's own key in the bar keep the keyboard in the bar,
// as in the page under it, and open no popup over it.
const isBarKey = commandBarKeys();
window.addEventListener(
  "keydown",
  (event) => {
    if (isBarKey(event)) event.preventDefault();
  },
  true,
);

export default mount(CommandBar, {
  target,
  props: { channel: new FirefoxCommandBarChannel(), mac, onclose: close },
});
