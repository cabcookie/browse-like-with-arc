// What the Firefox and the Chrome adapter have in common (ARC-140): the parts
// whose calls both browsers have, and the channels to the sidebar panel and
// the options page. Each browser's adapter adds its own parts.

import type { BrowserAdapter, MessageHandler, SidebarPort } from "../../core/adapter";
import { webExtension } from "./browser";
import { buildInfo } from "./build";
import { SharedImages } from "./images";
import { SharedLifecycle } from "./lifecycle";
import { OPTIONS_PORT } from "./options";
import { SharedPages } from "./pages";
import { SIDEBAR_PORT, sidebarPort } from "./sidebar";
import { SharedStorage } from "./storage";
import { SharedTabTitles } from "./tab-titles";

export abstract class SharedAdapter implements BrowserAdapter {
  readonly storage = new SharedStorage();
  readonly session = new SharedStorage("session");
  readonly lifecycle = new SharedLifecycle();
  readonly pages = new SharedPages();
  readonly images = new SharedImages();
  readonly tabTitles = new SharedTabTitles();

  abstract readonly containers: BrowserAdapter["containers"];
  abstract readonly bookmarks: BrowserAdapter["bookmarks"];
  abstract readonly tabs: BrowserAdapter["tabs"];
  abstract readonly tabList: BrowserAdapter["tabList"];
  abstract readonly commands: BrowserAdapter["commands"];
  abstract readonly copyUrl: BrowserAdapter["copyUrl"];
  abstract readonly tabVisibility: BrowserAdapter["tabVisibility"];
  abstract readonly search: BrowserAdapter["search"];
  abstract readonly visits: BrowserAdapter["visits"];
  abstract readonly commandBar: BrowserAdapter["commandBar"];

  /** The build's version and channel, read when asked. */
  get build() {
    return buildInfo();
  }

  onMessage(handler: MessageHandler): void {
    webExtension.runtime.onMessage.addListener((message: unknown) => handler(message));
  }

  onSidebarConnect(listener: (port: SidebarPort) => void): void {
    webExtension.runtime.onConnect.addListener((port) => {
      if (port.name === SIDEBAR_PORT) listener(sidebarPort(port));
    });
  }

  onOptionsConnect(listener: (port: SidebarPort) => void): void {
    webExtension.runtime.onConnect.addListener((port) => {
      if (port.name === OPTIONS_PORT) listener(sidebarPort(port));
    });
  }
}
