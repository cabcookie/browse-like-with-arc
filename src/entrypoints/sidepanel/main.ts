import { mount } from "svelte";
import { SharedSidebarChannel } from "../../adapters/shared/sidebar";
import App from "./App.svelte";
import "./sidebar.css";

const target = document.getElementById("app");
if (!target) throw new Error("The sidebar page has no #app element");

// The shortcut hints say ⌘ on a Mac and Ctrl elsewhere (docs/design/sidebar.md).
const mac = /Mac/i.test(navigator.platform);

export default mount(App, { target, props: { channel: new SharedSidebarChannel(), mac } });
