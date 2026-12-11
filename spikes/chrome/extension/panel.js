// The side panel page: reports its size, its window and whether it has the keyboard.
import { report } from "./report.js";

const state = async () => {
  const win = await chrome.windows.getCurrent();
  return { width: innerWidth, height: innerHeight, windowId: win.id, hasFocus: document.hasFocus() };
};
state().then((s) => report("panel-loaded", s));
document.getElementById("field").addEventListener("input", (e) => report("panel-typed", { value: e.target.value }));
// The runner asks for a fresh measurement through storage.session.
chrome.storage.session.onChanged.addListener((changes) => {
  if (changes.measurePanel) state().then((s) => report("panel-measured", s));
});
addEventListener("resize", () => report("panel-resized", { width: innerWidth }));
