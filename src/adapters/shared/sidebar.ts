// Both ends of the channel between the sidebar panel and the core (ARC-33): a
// runtime port named "sidebar" carries the core's state and reports (ARC-46)
// to the panel, and runtime messages carry the panel's actions to the core.

import type { SidebarPort } from "../../core/adapter";
import type { Report, SidebarChannel, SidebarReport, SidebarRequest } from "../../core/sidebar/channel";
import type { SidebarState } from "../../core/sidebar/state";
import { webExtension, type RuntimePort } from "./browser";

export const SIDEBAR_PORT = "sidebar";

/** How long the panel waits before it connects again after its port closed. */
const RECONNECT_MS = 100;

/** The core's end: a connected panel's port, as the core sees it. */
export function sidebarPort(port: RuntimePort): SidebarPort {
  return {
    post: (message) => port.postMessage(message),
    onDisconnect: (listener) => port.onDisconnect.addListener(() => listener()),
  };
}

const isStateMessage = (message: unknown): message is { type: "sidebarState"; state: SidebarState } =>
  typeof message === "object" && message !== null && (message as { type?: unknown }).type === "sidebarState";

const REPORTS: readonly unknown[] = ["pinned", "unpinned", "linkCopied"] satisfies SidebarReport["type"][];

const isReport = (message: unknown): message is SidebarReport =>
  typeof message === "object" && message !== null && REPORTS.includes((message as { type?: unknown }).type);

/** The panel's end. */
export class SharedSidebarChannel implements SidebarChannel {
  private readonly reportListeners: Report[] = [];

  async windowId(): Promise<number> {
    const window = await webExtension.windows.getCurrent();
    if (window.id === undefined) throw new Error("The sidebar's window has no id");
    return window.id;
  }

  onState(listener: (state: SidebarState) => void): void {
    // The port closes when the background script stops, for example after
    // an update; the panel then connects to the new one.
    const connect = () => {
      const port = webExtension.runtime.connect({ name: SIDEBAR_PORT });
      port.onMessage.addListener((message) => {
        if (isStateMessage(message)) listener(message.state);
        else if (isReport(message)) for (const report of this.reportListeners) report(message);
      });
      port.onDisconnect.addListener(() => setTimeout(connect, RECONNECT_MS));
    };
    connect();
  }

  onReport(listener: Report): void {
    this.reportListeners.push(listener);
  }

  send(request: SidebarRequest): Promise<unknown> {
    return webExtension.runtime.sendMessage(request);
  }

  async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
  }
}
