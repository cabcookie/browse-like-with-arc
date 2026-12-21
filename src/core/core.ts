// The core: owns all state and answers the sidebar. It runs in the background
// script and reaches the browser only through a BrowserAdapter.

import type { BrowserAdapter } from "./adapter";
import type { CommandTab } from "./command-bar/adapter";
import { barAddress } from "./command-bar/address";
import { isCloseNewTabRequest, isCommandBarStateRequest, type CommandBarState } from "./command-bar/messages";
import { closeNewTab, newTabAddress, NO_NEW_TAB_PAGE } from "./command-bar/new-tab";
import { openCommandBar } from "./command-bar/open";
import { COMMAND_BAR_COMMAND, followCommandBarKey } from "./command-bar/popup";
import { COPY_URL_COMMAND, copyUrl } from "./copy-url/copy-url";
import { COMMAND_BAR_FEATURE } from "./experimental/features";
import { ExperimentalFlags } from "./experimental/flags";
import {
  isExperimentalFeaturesRequest,
  isExperimentalSettingRequest,
  isSetExperimentalRequest,
} from "./experimental/messages";
import {
  isCoreRequest,
  isCreateSpaceRequest,
  isOpenEntryRequest,
  isPinnedTreeRequest,
  isTakeBackEntryRequest,
  isUndoUnpinRequest,
  type CoreState,
} from "./messages";
import { followPageKeys, watchPageKeys } from "./page-keys";
import { Favicons } from "./pinned/favicons";
import { Pinned } from "./pinned/pinned";
import { openSetupGuideOnInstall } from "./setup-guide";
import { isOpenShortcutsPageRequest, isSetupKeysRequest, setupKeys } from "./setup-keys";
import { followSelectedTabs } from "./spaces/follow-tab";
import { followStripMoves } from "./spaces/strip-moves";
import { spaceKeyPosition, switchToPosition } from "./spaces/keys";
import { Spaces } from "./spaces/spaces";
import { FolderState } from "./sidebar/folders";
import { sidebarAction } from "./sidebar/actions";
import { SidebarBroadcast } from "./sidebar/broadcast";
import { isSidebarStateRequest } from "./sidebar/messages";
import { sidebarState } from "./sidebar/state";
import { Adoption } from "./tabs/adoption";
import { TemporaryTabCleanUp } from "./tabs/clean-up";
import { CleanUpPeriodSetting } from "./tabs/clean-up-period";
import { triggerCleanUp } from "./tabs/clean-up-trigger";
import {
  isAdoptionSettingRequest,
  isCleanUpPeriodRequest,
  isSetCleanUpPeriodRequest,
  isOpenTemporaryTabRequest,
  isSetAdoptionRequest,
  isTemporaryTabsRequest,
} from "./tabs/messages";
import { TemporaryTabs } from "./tabs/temporary";
import { SpaceTabVisibility } from "./tabs/visibility";
import { openSearchTarget, searchActiveSpace } from "./visits/command-bar";
import {
  isForgetVisitedPagesRequest,
  isOpenSearchResultRequest,
  isSearchSpaceRequest,
  isVisitedPagesHeldRequest,
} from "./visits/messages";
import { OptionsReports } from "./options-reports";
import { exportSettings } from "./settings-file/export";
import { importSettings } from "./settings-file/import";
import { isExportSettingsRequest, isImportSettingsRequest } from "./settings-file/messages";
import { VisitedPages } from "./visits/visited";

export interface Core {
  spaces: Spaces;
  pinned: Pinned;
  temporaryTabs: TemporaryTabs;
  adoption: Adoption;
  tabVisibility: SpaceTabVisibility;
  visited: VisitedPages;
  experimental: ExperimentalFlags;
  cleanUp: TemporaryTabCleanUp;
}

/**
 * Starts the core. The message handler and the tab and bookmark listeners are
 * registered at once, so no event that wakes the background script is lost;
 * a message waits until the parts it needs have started. The returned promise
 * resolves once they have.
 */
export async function startCore(adapter: BrowserAdapter): Promise<Core> {
  const state: CoreState = { name: "Browse-like-with-Arc" };
  openSetupGuideOnInstall(adapter);
  const spaces = new Spaces(adapter);
  const pinned = new Pinned(adapter, spaces);
  const bound = {
    has: (tabId: number) => pinned.isBoundTab(tabId),
    shownName: (tabId: number) => pinned.shownName(tabId),
  };
  const temporaryTabs = new TemporaryTabs(adapter, spaces, bound);
  const experimental = new ExperimentalFlags(adapter.storage);
  const page = adapter.commandBar.newTabPage();
  // Chrome keeps its own new tab page (ARC-151): the New tab row opens it, as ⌘T does.
  const newTabPage = page ? newTabAddress(page, () => experimental.isOn(COMMAND_BAR_FEATURE)) : NO_NEW_TAB_PAGE;
  const adoption = new Adoption(adapter, spaces, newTabPage);
  const tabVisibility = new SpaceTabVisibility(adapter, spaces);
  const folders = new FolderState(adapter.storage);
  const favicons = new Favicons(adapter.storage, adapter.bookmarks, adapter.images);
  const cleanUpPeriod = new CleanUpPeriodSetting(adapter.storage);
  const cleanUp = new TemporaryTabCleanUp(adapter, spaces, bound, experimental, cleanUpPeriod);
  const visited = new VisitedPages(adapter, spaces, {
    shownName: (tabId) => pinned.shownName(tabId),
    ownTitle: (tabId) => pinned.ownTitle(tabId),
    recording: () => experimental.isOn(COMMAND_BAR_FEATURE),
  });
  const commandBar = { spaces, pinned, temporaryTabs, visited, favicons, search: adapter.search, tabList: adapter.tabList };
  const parts = { spaces, pinned, temporaryTabs, folders, favicons };
  const settingsFile = { adapter, spaces, adoption, cleanUpPeriod, experimental, folders };
  const ready = spaces
    .start()
    .then(() => spaces.ensureOne())
    .then(() =>
      Promise.all([
        pinned.start(),
        temporaryTabs.start(),
        folders.start(),
        tabVisibility.start(),
        favicons.start(),
        // Visits that came before the start are recorded once the switch is read,
        // and so are the tabs that opened before it: a new tab page opens with
        // its address only while the command bar is on (ARC-95, ARC-108).
        experimental
          .start()
          .then(() =>
            Promise.all([
              adoption.start(),
              visited.start(),
              followPageKeys(adapter.commands, experimental, adapter.storage),
              watchPageKeys(adapter.commandBar),
            ]),
          ),
        cleanUpPeriod.start(),
      ]),
    );
  triggerCleanUp(
    {
      tabList: adapter.tabList,
      onSettingChange: (listener) => {
        cleanUpPeriod.onChange(listener);
        experimental.onChange(listener);
      },
    },
    ready,
    () => cleanUp.run(),
  );
  /** Whether the parts have started, so a command can act without waiting. */
  let started = false;
  ready.then(
    () => (started = true),
    () => undefined,
  );
  const broadcast = new SidebarBroadcast(() => ready.then(() => sidebarState(parts)));
  followSelectedTabs(adapter, spaces, ready, () => broadcast.changed());
  followStripMoves(adapter, spaces, ready, () => broadcast.changed());
  // A closed entry keeps the favicon its bound tab last showed (ARC-68); a
  // burst of tab changes keeps them once.
  let keeping = false;
  const keepFavicons = () => {
    if (keeping) return;
    keeping = true;
    setTimeout(() => {
      keeping = false;
      void ready
        .then(() => pinned.tree())
        .then((tree) => tree && favicons.keepFrom(tree, (tabId) => temporaryTabs.favicon(tabId)))
        .catch(() => undefined);
    }, 0);
  };
  pinned.onChange(() => {
    broadcast.changed();
    keepFavicons();
  });
  temporaryTabs.onChange(() => {
    broadcast.changed();
    keepFavicons();
  });
  adapter.bookmarks.onRemoved((removed) => void favicons.drop(removed.removedIds));
  const report = broadcast.report.bind(broadcast);
  pinned.onReport(report);
  experimental.onChange((on) => {
    report({ type: "experimentalChanged", on });
  });
  adapter.onSidebarConnect((port) => broadcast.connect(port));
  const optionsReports = new OptionsReports();
  adapter.onOptionsConnect((port) => optionsReports.connect(port));
  visited.onHeldChange((held) => optionsReports.report({ type: "visitedPagesChanged", held }));

  followCommandBarKey(adapter.commandBar, adapter.storage);
  /** Opens the bar for a key pressed in the tab; only a core the key woke waits for the flag. */
  const openBar = (tab?: CommandTab) => {
    const open = () => openCommandBar(adapter.commandBar, experimental, tab);
    return started ? open() : ready.then(open);
  };
  adapter.commandBar.onCommandKey((tab) => openBar(tab));
  /** Runs a command for its key, which Firefox fired, or which the script in a web page took (ARC-123). */
  const runCommand = (name: string) => {
    // The copy waits for nothing (spikes/copy-url/); clipboardWrite lets it
    // write after the script in a page took the key too (ARC-127).
    if (name === COPY_URL_COMMAND) return copyUrl(adapter, report).then(() => undefined);
    const position = spaceKeyPosition(name);
    if (position === undefined) return;
    return ready.then(() => switchToPosition(spaces, position)).finally(() => broadcast.changed());
  };
  adapter.commands.onCommand((name) => {
    // Firefox fires the command only where no web page with the script has
    // the keyboard, so the popup opens, before anything waits: Firefox ESR 140
    // opens it only while it handles the key press.
    if (name === COMMAND_BAR_COMMAND) return openBar();
    return runCommand(name);
  });
  // The command bar's keys in a page take their own path, onCommandKey.
  adapter.commands.onPageCommand((name) => (name === COMMAND_BAR_COMMAND ? undefined : runCommand(name)));

  adapter.onMessage((message) => {
    if (isCoreRequest(message)) return Promise.resolve(state);
    if (isCreateSpaceRequest(message)) {
      return ready.then(() => spaces.create({ name: message.name, color: message.color }));
    }
    if (isPinnedTreeRequest(message)) return ready.then(async () => (await pinned.tree()) ?? null);
    if (isOpenEntryRequest(message)) return ready.then(() => pinned.open(message.entryId));
    if (isTakeBackEntryRequest(message)) return ready.then(() => pinned.takeBack(message.entryId));
    if (isUndoUnpinRequest(message)) {
      return ready.then(async () => ({ entryId: await pinned.undoUnpin(message.entryId) }));
    }
    if (isTemporaryTabsRequest(message)) return ready.then(() => temporaryTabs.list());
    if (isOpenTemporaryTabRequest(message)) {
      // The sidebar's New tab row opens the same page as ⌘T (ARC-95, choice 29).
      return ready.then(() => temporaryTabs.open(message.url ?? newTabPage.opening()));
    }
    if (isSearchSpaceRequest(message)) {
      return ready.then(() => searchActiveSpace(commandBar, message.query, message.limit));
    }
    if (isCommandBarStateRequest(message)) {
      return ready.then(
        async (): Promise<CommandBarState> => ({
          on: experimental.isOn(COMMAND_BAR_FEATURE),
          space: spaces.active()?.name,
          engine: await adapter.search.defaultEngine(),
          address: barAddress((await adapter.tabList.current())?.url),
        }),
      );
    }
    if (isForgetVisitedPagesRequest(message)) return ready.then(() => visited.forgetAll());
    if (isVisitedPagesHeldRequest(message)) return ready.then(() => ({ held: visited.held() }));
    if (isOpenSearchResultRequest(message)) {
      return ready.then(() => openSearchTarget(commandBar, message.result, message.newTab));
    }
    if (isCloseNewTabRequest(message)) return ready.then(() => closeNewTab(adapter, message.tabId));
    if (isAdoptionSettingRequest(message)) return ready.then(() => ({ on: adoption.enabled() }));
    if (isSetAdoptionRequest(message)) return ready.then(() => adoption.setEnabled(message.on));
    if (isExperimentalSettingRequest(message)) return ready.then(() => ({ on: experimental.switchedOn() }));
    if (isSetExperimentalRequest(message)) return ready.then(() => experimental.setSwitch(message.on));
    if (isCleanUpPeriodRequest(message)) return ready.then(() => ({ period: cleanUpPeriod.period() }));
    if (isSetCleanUpPeriodRequest(message)) return ready.then(() => cleanUpPeriod.setPeriod(message.period));
    if (isExperimentalFeaturesRequest(message)) return ready.then(() => experimental.features());
    if (isExportSettingsRequest(message)) return ready.then(() => exportSettings(settingsFile));
    if (isSetupKeysRequest(message)) {
      return ready.then(() => setupKeys(adapter.commands, experimental.isOn(COMMAND_BAR_FEATURE)));
    }
    const { openShortcutsPage } = adapter.pages;
    if (isOpenShortcutsPageRequest(message) && openShortcutsPage) return openShortcutsPage.call(adapter.pages);
    if (isImportSettingsRequest(message)) {
      return ready.then(() => importSettings(settingsFile, message.text)).finally(() => broadcast.changed());
    }
    const action = sidebarAction(message, adapter, parts);
    if (!action || isSidebarStateRequest(message)) return action && ready.then(action);
    // Switching Space or collapsing a folder changes what the sidebar shows
    // without a browser event, so every other sidebar action ends with an update.
    return ready.then(action).finally(() => broadcast.changed());
  });

  await ready;
  return { spaces, pinned, temporaryTabs, adoption, tabVisibility, visited, experimental, cleanUp };
}
