// Spaces as tab groups (ARC-141, docs/design/chrome.md "Spaces as tab
// groups"): Chrome has no containers, so a Space's id is the adapter's own
// (`space:<uuid>`), and its open tabs live in one tab group per window, named
// and coloured as the Space. The Space's name and colour are kept in
// storage.local, to name the groups the adapter makes; which group is whose
// is kept per browser session in storage.session, since Chrome's group ids
// last only as long as the session (API docs) and the service worker may
// stop in between (spike §6).

import type { ContainerAdapter, SpaceColor } from "../../core/adapter";
import { webExtension } from "../shared/browser";
import { chromeApi, NO_GROUP, type ChromeTab } from "./chrome";
import { groupColor } from "./colors";

/** The prefix of a Space's id in Chrome. */
const SPACE_ID = "space:";

/** A tab outside every group: Chrome's counterpart of Firefox's default container. */
export const UNGROUPED = "chrome-ungrouped";

/**
 * A tab outside every group that the extension leaves alone: pinned with
 * Chrome's own pinning, or in an incognito window (docs/design/chrome.md,
 * "Tabs the extension leaves alone"). Being in no Space's container, it is
 * never moved into one.
 */
export const LEFT_ALONE = "chrome-left-alone";

/** The container id of a tab in a group no Space owns, such as one the user made. */
const otherGroup = (groupId: number) => `chrome-group:${groupId}`;

const SPACES_KEY = "chromeSpaces";
const GROUPS_KEY = "chromeSpaceGroups";

type SpaceLook = { name: string; color: SpaceColor };
type GroupOwner = { spaceId: string; windowId: number };

export class SpaceGroups implements ContainerAdapter {
  private looks: Promise<Record<string, SpaceLook>> | undefined;
  private owners: Promise<Record<string, GroupOwner>> | undefined;
  /** Groupings in progress, one after the other, so two never make two groups for one Space and window. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Tabs the adapter opened and has not yet put in their group. */
  private readonly opening = new Set<Promise<unknown>>();

  constructor() {
    chromeApi.tabGroups.onRemoved.addListener((group) => {
      void this.forgetGroups((owner, groupId) => groupId === String(group.id));
    });
  }

  async create(name: string, color: SpaceColor): Promise<string> {
    const id = `${SPACE_ID}${crypto.randomUUID()}`;
    const looks = await this.spaceLooks();
    looks[id] = { name, color };
    await this.saveLooks(looks);
    return id;
  }

  async update(id: string, changes: { name?: string; color?: SpaceColor }): Promise<void> {
    const looks = await this.spaceLooks();
    const look = looks[id];
    if (!look) return;
    looks[id] = { ...look, ...changes };
    await this.saveLooks(looks);
    const owners = await this.groupOwners();
    const groupIds = Object.keys(owners).filter((groupId) => owners[groupId]?.spaceId === id);
    const update = {
      ...(changes.name === undefined ? {} : { title: changes.name }),
      ...(changes.color === undefined ? {} : { color: groupColor(changes.color) }),
    };
    await Promise.all(groupIds.map((groupId) => chromeApi.tabGroups.update(Number(groupId), update).catch(() => undefined)));
  }

  async remove(id: string): Promise<void> {
    const looks = await this.spaceLooks();
    delete looks[id];
    await this.saveLooks(looks);
    await this.forgetGroups((owner) => owner.spaceId === id);
  }

  async exists(id: string): Promise<boolean> {
    return (await this.spaceLooks())[id] !== undefined;
  }

  /** The id of the Space whose tab this is, UNGROUPED, LEFT_ALONE, or the id of a group no Space owns. */
  async containerOf(tab: ChromeTab): Promise<string> {
    const groupId = tab.groupId ?? NO_GROUP;
    if (groupId === NO_GROUP) return tab.pinned || tab.incognito ? LEFT_ALONE : UNGROUPED;
    return (await this.groupOwners())[String(groupId)]?.spaceId ?? otherGroup(groupId);
  }

  /** The ids of the Spaces' groups, each with its Space's id. */
  async spaceOfGroups(): Promise<Map<number, string>> {
    const owners = await this.groupOwners();
    return new Map(Object.entries(owners).map(([groupId, owner]) => [Number(groupId), owner.spaceId]));
  }

  /**
   * Opens a tab and puts it in the Space's group in its window, making that
   * group if the window has none. A tab the listeners hear of meanwhile is
   * reported only once it is in its group (see settled()).
   */
  async open(details: { url?: string; windowId?: number; index?: number; active: boolean }, spaceId: string): Promise<ChromeTab> {
    const opened = (async () => {
      const tab = await chromeApi.tabs.create(details);
      if (tab.id === undefined || tab.windowId === undefined || !(await this.exists(spaceId))) return tab;
      const groupId = await this.groupInto(tab.id, tab.windowId, spaceId);
      return { ...tab, groupId };
    })();
    this.opening.add(opened);
    try {
      return await opened;
    } finally {
      this.opening.delete(opened);
    }
  }

  /**
   * Moves an open tab into the Space's group in its window, making that group
   * if the window has none (ARC-142). Nothing reloads. A tab that is in a
   * group by now, or that the extension leaves alone, stays where it is.
   */
  async join(tab: ChromeTab, spaceId: string): Promise<void> {
    if (tab.id === undefined || tab.windowId === undefined || !(await this.exists(spaceId))) return;
    // The tab may have changed since it opened; one now in a group, or pinned, stays.
    if ((await this.containerOf(tab)) !== UNGROUPED) return;
    await this.groupInto(tab.id, tab.windowId, spaceId);
  }

  /** Resolves once every tab the adapter is opening or moving is in its group. */
  async settled(): Promise<void> {
    await Promise.allSettled([...this.opening, this.queue]);
  }

  private groupInto(tabId: number, windowId: number, spaceId: string): Promise<number> {
    const grouping = this.queue.then(async () => {
      const owners = await this.groupOwners();
      const known = Object.entries(owners).find(([, owner]) => owner.spaceId === spaceId && owner.windowId === windowId);
      if (known) {
        const groupId = Number(known[0]);
        // The group may be gone: Chrome removes a group once its last tab closed.
        const joined = await chromeApi.tabs.group({ groupId, tabIds: [tabId] }).then(
          () => true,
          () => false,
        );
        if (joined) return groupId;
        delete owners[known[0]];
      }
      const groupId = await chromeApi.tabs.group({ tabIds: [tabId], createProperties: { windowId } });
      const look = (await this.spaceLooks())[spaceId];
      if (look) await chromeApi.tabGroups.update(groupId, { title: look.name, color: groupColor(look.color) });
      owners[String(groupId)] = { spaceId, windowId };
      await this.saveOwners(owners);
      return groupId;
    });
    this.queue = grouping.catch(() => undefined);
    return grouping;
  }

  private spaceLooks(): Promise<Record<string, SpaceLook>> {
    this.looks ??= webExtension.storage.local
      .get(SPACES_KEY)
      .then((items) => ({ ...((items[SPACES_KEY] as Record<string, SpaceLook> | undefined) ?? {}) }));
    return this.looks;
  }

  private async saveLooks(looks: Record<string, SpaceLook>): Promise<void> {
    await webExtension.storage.local.set({ [SPACES_KEY]: looks });
  }

  private groupOwners(): Promise<Record<string, GroupOwner>> {
    this.owners ??= webExtension.storage.session
      .get(GROUPS_KEY)
      .then((items) => ({ ...((items[GROUPS_KEY] as Record<string, GroupOwner> | undefined) ?? {}) }));
    return this.owners;
  }

  private async saveOwners(owners: Record<string, GroupOwner>): Promise<void> {
    await webExtension.storage.session.set({ [GROUPS_KEY]: owners });
  }

  private async forgetGroups(forget: (owner: GroupOwner, groupId: string) => boolean): Promise<void> {
    const owners = await this.groupOwners();
    const gone = Object.entries(owners).filter(([groupId, owner]) => forget(owner, groupId));
    if (gone.length === 0) return;
    for (const [groupId] of gone) delete owners[groupId];
    await this.saveOwners(owners);
  }
}
