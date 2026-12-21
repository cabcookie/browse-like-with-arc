import { onCoreReport, sendToCore } from "../../adapters/shared/options";
import { showAdoptionSetting } from "./adoption-setting";
import { showCleanUpSetting } from "./clean-up-setting";
import { showExperimentalFeatures } from "./experimental-section";
import { showForgetVisitedPages } from "./forget-visited";
import { BUILD_CHANNEL } from "../setup/channel";
import { showSwitchVersions } from "./switch-versions";

// The shortcut says ⌘ on a Mac and Ctrl elsewhere, as in the sidebar.
const mac = /Mac/i.test(navigator.platform);

// Export and import ask the core only once a button is clicked.
showSwitchVersions(document, sendToCore, BUILD_CHANNEL);

Promise.all([
  showForgetVisitedPages(document, sendToCore, onCoreReport),
  showAdoptionSetting(document, sendToCore, mac),
  showCleanUpSetting(document, sendToCore),
  showExperimentalFeatures(document, sendToCore),
]).catch((error: unknown) => {
  console.error("Browse-like-with-Arc: the options page could not read the settings", error);
});
