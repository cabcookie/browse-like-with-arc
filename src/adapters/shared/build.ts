// The build that runs (ARC-114): the manifest's version, and the channel
// wxt.config.ts sets from ARC_RELEASE, as the setup page reads it (ARC-41).

import type { BuildInfo } from "../../core/adapter";
import { webExtension } from "./browser";

declare const __ARC_CHANNEL__: string | undefined;

export function buildInfo(): BuildInfo {
  return {
    version: webExtension.runtime.getManifest().version,
    channel: typeof __ARC_CHANNEL__ === "string" ? __ARC_CHANNEL__ : "development",
  };
}
