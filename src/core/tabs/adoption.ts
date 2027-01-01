// Adoption: a tab that opens outside every Space, in the browser's default
// container, is reopened once in the active Space's container and the
// original closed (GENESIS.md, requirement 9). A new tab on Firefox's new
// tab page is opened again on that page in the Space's container, which makes
// Cmd+T open a temporary tab of the active Space (requirement 2); the
// extension's own new tab page counts as one (ARC-95). Where the browser can
// put an open tab in a container, as Chrome's tab groups can, the tab is moved
// there at once instead, whatever it shows, so nothing reloads (ARC-142). A
// setting turns it off.

import type { BrowserAdapter } from "../adapter";
import { NO_NEW_TAB_PAGE, type NewTabAddress } from "../command-bar/new-tab";
import { readSettings, writeSettings, type Settings } from "../settings";
import type { Spaces } from "../spaces/spaces";
import type { OpenTab } from "./adapter";

/** Hosts whose pages the browser refuses to open from an extension. */
const RESTRICTED_HOSTS = new Set(["addons.mozilla.org"]);

/** A tab shows no page yet: it opened blank and its page is still to come. */
const isBlank = (url: string) => url === "" || url === "about:blank";

/**
 * Firefox's new tab page, which a new tab shows. With the extension's own
 * page, the one place that decides which new tabs the active Space adopts as
 * new tabs.
 */
const NEW_TAB_PAGES = new Set(["about:newtab", "about:home"]);

/** Whether the tab shows Firefox's new tab page or the extension's (ARC-95). */
export const isNewTabPage = (url: string, extension: NewTabAddress = NO_NEW_TAB_PAGE) =>
  NEW_TAB_PAGES.has(url) || extension.is(url);

/** Whether a page can be reopened in another tab: web pages, outside restricted hosts. */
export function canReopen(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return (protocol === "http:" || protocol === "https:") && !RESTRICTED_HOSTS.has(hostname);
}

export class Adoption {
  private settings: Settings | undefined;
  /** Tabs that opened blank in the default container, whose first page decides. */
  private readonly waiting = new Map<number, OpenTab>();
  private markStarted!: () => void;
  private readonly started = new Promise<void>((resolve) => (this.markStarted = resolve));
  /**
   * New tabs on the new tab page being swapped, and whether the user left that
   * page before the swap ended, by typing an address and pressing Enter.
   */
  private readonly swapping = new Map<number, { left: boolean }>();

  /**
   * Tab events that came before start() had read the settings, in order: the
   * event that wakes a suspended background script is one of them (ARC-108).
   * Undefined once started.
   */
  private early: (() => void)[] | undefined = [];
  /** Tabs closed before start(), which are never reopened. */
  private readonly closedEarly = new Set<number>();

  /**
   * Registers the tab listeners at once. A tab whose opening the core hears
   * of is adopted, also when the event came before start(); tabs already open
   * when the background script started stay where they are.
   */
  constructor(
    private readonly adapter: BrowserAdapter,
    private readonly spaces: Spaces,
    private readonly newTabPage: NewTabAddress = NO_NEW_TAB_PAGE,
  ) {
    const { tabList } = adapter;
    tabList.onCreated((tab) => this.afterStart(() => this.opened(tab)));
    tabList.onUpdated((tab) => this.afterStart(() => this.updated(tab)));
    tabList.onFirstRequest?.((tabId, url) => this.requested(tabId, url));
    tabList.onRemoved((tabId) => {
      this.waiting.delete(tabId);
      if (this.early) this.closedEarly.add(tabId);
    });
  }

  /** Reads the setting, then handles the tab events that came before. Call once, after the Spaces have started. */
  async start(): Promise<void> {
    this.settings = await readSettings(this.adapter.storage);
    const early = this.early ?? [];
    this.early = undefined;
    for (const handle of early) handle();
    this.closedEarly.clear();
    this.markStarted();
  }

  /** SPIKE ARC-175: the waiting tab's first request is cancelled and its address opened in the Space. */
  private async requested(tabId: number, url: string): Promise<boolean> {
    await this.started;
    const tab = this.waiting.get(tabId);
    if (!tab || !this.state().adoptTabs || !this.spaces.active() || !canReopen(url)) return false;
    this.waiting.delete(tabId);
    void this.adopt({ ...tab, url });
    return true;
  }

  /** Handles a tab event now once started, or at the end of start(). */
  private afterStart(handle: () => void): void {
    if (this.early) this.early.push(handle);
    else handle();
  }

  /** Whether adoption is on. */
  enabled(): boolean {
    return this.state().adoptTabs;
  }

  /** Turns adoption on or off, and stores the setting. */
  async setEnabled(on: boolean): Promise<void> {
    const settings = this.state();
    settings.adoptTabs = on;
    await writeSettings(this.adapter.storage, settings);
  }

  private opened(tab: OpenTab): void {
    if (tab.containerId !== undefined || this.closedEarly.has(tab.id)) return;
    if (this.adapter.tabList.join) void this.join(tab);
    else if (isBlank(tab.url)) this.waiting.set(tab.id, tab);
    else void this.adopt(tab);
  }

  private updated(tab: OpenTab): void {
    const swap = this.swapping.get(tab.id);
    if (swap && !isNewTabPage(tab.url, this.newTabPage) && !isBlank(tab.url)) swap.left = true;
    if (!this.waiting.has(tab.id) || isBlank(tab.url)) return;
    this.waiting.delete(tab.id);
    void this.adopt(tab);
  }

  /**
   * Reopens the tab's page in the active Space's container, in the tab's
   * place, and closes the original only once the new tab exists. The new tab
   * is in a container, so it is never adopted again. A new tab on the new tab
   * page that the user navigated during the swap stays, and the new one closes,
   * so nothing the user typed is lost. A new tab opens with the extension's
   * new tab page's address while the command bar is on, so its field gets
   * the keyboard, and without one otherwise.
   */
  private async adopt(tab: OpenTab): Promise<void> {
    const space = this.spaces.active();
    const newTab = isNewTabPage(tab.url, this.newTabPage);
    if (!this.state().adoptTabs || !space || !(newTab || canReopen(tab.url))) return;
    const swap = { left: false };
    if (newTab) this.swapping.set(tab.id, swap);
    let adopted: OpenTab;
    try {
      adopted = await this.adapter.tabList.create({
        containerId: space.containerId,
        // Without a URL the browser shows its new tab page in the container.
        ...this.reopenedAt(newTab ? this.newTabPage.opening() : tab.url),
        windowId: tab.windowId,
        index: tab.index,
        active: tab.active,
      });
    } catch (error) {
      console.warn("Browse-like-with-Arc: a tab could not be adopted and stays where it is", error);
      return;
    } finally {
      this.swapping.delete(tab.id);
    }
    await this.adapter.tabList.remove(swap.left ? adopted.id : tab.id);
  }

  /** Moves the tab into the active Space's container, where the browser can (ARC-142). */
  private async join(tab: OpenTab): Promise<void> {
    const space = this.spaces.active();
    if (!this.state().adoptTabs || !space) return;
    try {
      await this.adapter.tabList.join?.(tab.id, space.containerId);
    } catch (error) {
      console.warn("Browse-like-with-Arc: a tab could not be adopted and stays where it is", error);
    }
  }

  private reopenedAt(url: string | undefined): { url?: string } {
    return url === undefined ? {} : { url };
  }

  private state(): Settings {
    if (!this.settings) throw new Error("Adoption.start() has not finished");
    return this.settings;
  }
}
