// The browser's report of why the background script started (ARC-32).

import type { LifecycleAdapter, StartReport } from "../../core/adapter";
import { webExtension } from "./browser";

/** runtime.onInstalled's reasons; an update of a shared module says nothing about tabs. */
const INSTALLED: Record<string, StartReport | undefined> = {
  install: "installed",
  update: "updated",
  // The browser updated itself, so it restarted.
  browser_update: "browserStarted",
};

export class SharedLifecycle implements LifecycleAdapter {
  onStarted(listener: (report: StartReport) => void): void {
    webExtension.runtime.onInstalled.addListener(({ reason }) => {
      const report = INSTALLED[reason];
      if (report) listener(report);
    });
    webExtension.runtime.onStartup.addListener(() => listener("browserStarted"));
  }
}
