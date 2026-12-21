// The options page's end of its channel to the core (ARC-60, ARC-97): runtime
// messages carry its requests, and a runtime port named "options" carries the
// core's reports to it while it is open.

import { webExtension } from "./browser";

export const OPTIONS_PORT = "options";

/** How long the page waits before it connects again after its port closed. */
const RECONNECT_MS = 100;

/** Sends a message to the core in the background script and resolves with its answer. */
export const sendToCore = (message: unknown): Promise<unknown> => webExtension.runtime.sendMessage(message);

/** Connects to the core and hands every report it sends to the listener. */
export function onCoreReport(listener: (report: unknown) => void): void {
  // The port closes when the background script stops, for example after an
  // update; the page then connects to the new one.
  const connect = () => {
    const port = webExtension.runtime.connect({ name: OPTIONS_PORT });
    port.onMessage.addListener((message) => listener(message));
    port.onDisconnect.addListener(() => setTimeout(connect, RECONNECT_MS));
  };
  connect();
}
