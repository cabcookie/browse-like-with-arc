// Spaces as tab groups (ARC-141, docs/design/chrome.md "Spaces as tab
// groups"): Chrome has no containers, so a Space's id is the adapter's own
// (`space:<uuid>`), and its open tabs live in one tab group per window, named
// and coloured as the Space. The Space's name and colour are kept in
// storage.local, to name the groups the adapter makes; which group is whose
// is kept per browser session in storage.session, since Chrome's group ids
// last only as long as the session (API docs) and the service worker may
// stop in between (spike §6). After a Chrome restart, storage.session is
// empty and Chrome's restored groups have new ids: each is matched to the
// Space whose name is its title, and by colour where two Spaces share a name
// (ARC-143, docs/design/chrome.md "Chrome restart"). The user's own changes
// to a Space's group in the tab strip are reported to the core: a collapsed
// group opened, and a new title or colour (ARC-150).

import { SPACE_COLORS, type ContainerAdapter, type SpaceColor } from "../../core/adapter";
import { webExtension } from "../shared/browser";
import { chromeApi, NO_GROUP, type ChromeTab, type TabGroup } from "./chrome";
import { groupColor, spaceColor } from "./colors";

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
/** Set in storage.session once the groups open at the start of a browser session were matched to their Spaces. */
const MATCHED_KEY = "chromeGroupsMatched";
/** Each group's last collapsed state the adapter saw, kept in storage.session, as the service worker may stop. */
const COLLAPSED_KEY = "chromeGroupsCollapsed";

type SpaceLook = { name: string; color: SpaceColor };
type GroupOwner = { spaceId: string; windowId: number };

export class SpaceGroups implements ContainerAdapter {
  /** Chrome's nine group colours, grey being "toolbar" (frame new-space, ARC-148). */
  readonly pickableColors = SPACE_COLORS;
  private looks: Promise<Record<string, SpaceLook>> | undefined;
  private owners: Promise<Record<string, GroupOwner>> | undefined;
  /** Groupings in progress, one after the other, so two never make two groups for one Space and window. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Updates of the groups' last collapsed states, one after the other. */
  private collapsedStates: Promise<unknown> = Promise.resolve();
  /** Tabs the adapter opened and has not yet put in their group. */
  private readonly opening = new Set<Promise<unknown>>();

  constructor() {
    // A group Chrome brings back after the adapter started, as from a restored
    // session, comes with its title; a group the user makes comes without one.
    chromeApi.tabGroups.onCreated.addListener((group) => {
      void this.inQueue(async () => {
        const owners = await this.groupOwners();
        if (await this.claim(owners, group)) await this.saveOwners(owners);
      });
    });
    chromeApi.tabGroups.onRemoved.addListener((group) => {
      void this.forgetGroups((owner, groupId) => groupId === String(group.id));
    });
  }

  /**
   * Reports each Space's group that was collapsed and is open now, as after
   * the user clicked its collapsed chip. A group the adapter never saw
   * collapsed, as one Chrome restores open at a restart, is no click (ARC-162).
   */
  onOpened(listener: (containerId: string) => void): void {
    chromeApi.tabGroups.onUpdated.addListener((reported) => {
      void this.ownerOf(reported).then(async (owned) => {
        if (owned && (await this.collapsedBefore(owned.group)) && !owned.group.collapsed) listener(owned.spaceId);
      });
    });
  }

  /** Whether the group was collapsed when the adapter last saw it; remembers its state now. */
  private collapsedBefore(group: TabGroup): Promise<boolean> {
    const done = this.collapsedStates.then(async () => {
      const session = webExtension.storage.session;
      const states = ((await session.get(COLLAPSED_KEY))[COLLAPSED_KEY] as Record<string, boolean> | undefined) ?? {};
      const before = states[String(group.id)] === true;
      if (states[String(group.id)] !== group.collapsed) {
        await session.set({ [COLLAPSED_KEY]: { ...states, [String(group.id)]: group.collapsed } });
      }
      return before;
    });
    this.collapsedStates = done.catch(() => undefined);
    return done;
  }

  /**
   * Reports each Space's group whose title or colour now differs from the
   * Space's: the user renamed or recoloured it. The adapter's own changes set
   * the Space's look first, so they report nothing.
   */
  onChanged(listener: (containerId: string, changes: { name?: string; color?: SpaceColor }) => void): void {
    chromeApi.tabGroups.onUpdated.addListener((reported) => {
      void (async () => {
        const owned = await this.ownerOf(reported);
        const look = owned && (await this.spaceLooks())[owned.spaceId];
        if (!owned || !look) return;
        const { spaceId, group } = owned;
        const changes = {
          ...(group.title && group.title !== look.name ? { name: group.title } : {}),
          ...(group.color !== groupColor(look.color) ? { color: spaceColor(group.color) } : {}),
        };
        if (Object.keys(changes).length > 0) listener(spaceId, changes);
      })();
    });
  }

  /**
   * The Space whose group this is, and the group as it is now, once the
   * groupings in progress are done. A report comes with the group as it was:
   * one sent while the adapter named a new group has Chrome's own colour and
   * no title, and one sent before the core collapsed a group has it open.
   */
  private async ownerOf(reported: TabGroup): Promise<{ spaceId: string; group: TabGroup } | undefined> {
    await this.queue;
    const spaceId = (await this.groupOwners())[String(reported.id)]?.spaceId;
    if (!spaceId) return undefined;
    const group = await chromeApi.tabGroups.get(reported.id).catch(() => undefined);
    return group && { spaceId, group };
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

  /** Runs the step after every grouping before it, one at a time. */
  private inQueue<T>(step: () => Promise<T>): Promise<T> {
    const run = this.queue.then(step);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Makes the group its Space's when its title is the name of a Space that has
   * no group in its window yet, preferring the Space of the group's colour
   * where two share the name. Returns whether it did.
   */
  private async claim(owners: Record<string, GroupOwner>, group: TabGroup): Promise<boolean> {
    if (!group.title || owners[String(group.id)]) return false;
    const inWindow = (spaceId: string) =>
      Object.values(owners).some((owner) => owner.spaceId === spaceId && owner.windowId === group.windowId);
    const named = Object.entries(await this.spaceLooks()).filter(
      ([spaceId, look]) => look.name === group.title && !inWindow(spaceId),
    );
    const match = named.find(([, look]) => groupColor(look.color) === group.color) ?? named[0];
    if (!match) return false;
    owners[String(group.id)] = { spaceId: match[0], windowId: group.windowId };
    // Chrome may have saved the group before the adapter coloured it, and the
    // user's own recolouring already reached the Space (ARC-150): the Space's
    // colour is the one to keep (ARC-160).
    const color = groupColor(match[1].color);
    if (group.color !== color) await chromeApi.tabGroups.update(group.id, { color }).catch(() => undefined);
    return true;
  }

  private groupInto(tabId: number, windowId: number, spaceId: string): Promise<number> {
    return this.inQueue(async () => {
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

  /**
   * Which group is whose. At the first read in a browser session, the groups
   * already open, such as those Chrome restored, are matched to their Spaces.
   */
  private groupOwners(): Promise<Record<string, GroupOwner>> {
    this.owners ??= (async () => {
      const { session } = webExtension.storage;
      const owners = { ...(((await session.get(GROUPS_KEY))[GROUPS_KEY] as Record<string, GroupOwner> | undefined) ?? {}) };
      if ((await session.get(MATCHED_KEY))[MATCHED_KEY] === true) return owners;
      for (const group of await chromeApi.tabGroups.query({})) await this.claim(owners, group);
      await session.set({ [GROUPS_KEY]: owners, [MATCHED_KEY]: true });
      return owners;
    })();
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
