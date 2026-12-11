import { defineBackground } from "wxt/utils/define-background";
import { ChromeAdapter } from "../adapters/chrome/adapter";
import { FirefoxAdapter } from "../adapters/firefox/adapter";
import { startCore } from "../core/core";

export default defineBackground(() => {
  // WXT sets the browser at build time, so each build keeps only its own adapter.
  const adapter = import.meta.env.BROWSER === "chrome" ? new ChromeAdapter() : new FirefoxAdapter();
  startCore(adapter).catch((error: unknown) => {
    console.error("Browse-like-with-Arc: the core did not start", error);
  });
});
