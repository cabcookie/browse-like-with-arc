<script lang="ts">
  import type { SidebarSpace } from "../../core/sidebar/state";
  import { spaceColorValue } from "./display";
  import type { SpaceDragging } from "./space-dragging.svelte";

  let {
    spaces,
    activeSpaceId,
    creating,
    dragging,
    onswitch,
    onmenu,
    onnew,
  }: {
    spaces: SidebarSpace[];
    activeSpaceId: string;
    /** Whether the New Space card is open: the plus shows pressed. */
    creating: boolean;
    /** The drag of a Space's dot (frame 13). */
    dragging: SpaceDragging;
    onswitch: (spaceId: string) => void;
    /** A right-click on a Space's dot, or the menu key on it: the Space menu, at that place. */
    onmenu: (space: SidebarSpace, x: number, y: number) => void;
    onnew: () => void;
  } = $props();

  function menu(event: MouseEvent, space: SidebarSpace): void {
    event.preventDefault();
    onmenu(space, event.clientX, event.clientY);
  }

  /** The menu key or Shift+F10 on a focused dot opens the Space menu above it (choice 14). */
  function keydown(event: KeyboardEvent, space: SidebarSpace): void {
    const menuKey = event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
    if (!menuKey) return;
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    onmenu(space, box.left + box.width / 2, box.top);
  }
</script>

<nav class="spaces" aria-label="Spaces">
  {#each spaces as space (space.id)}
    {@const active = space.id === activeSpaceId}
    <button
      class="space"
      class:active
      class:dragging={dragging.dragged === space.id}
      class:drop-before={dragging.placeOn(space.id) === "before"}
      class:drop-after={dragging.placeOn(space.id) === "after"}
      draggable="true"
      title={space.name}
      aria-label={space.name}
      aria-current={active ? "true" : undefined}
      style:--c={spaceColorValue(space.color)}
      onclick={() => onswitch(space.id)}
      oncontextmenu={(event) => menu(event, space)}
      onkeydown={(event) => keydown(event, space)}
      ondragstart={(event) => dragging.start(space.id, event)}
      ondragover={(event) => dragging.over(space.id, event)}
      ondragleave={(event) => dragging.leave(space.id, event)}
      ondrop={(event) => dragging.drop(space.id, event)}
      ondragend={() => dragging.end()}><span class="dot"></span></button
    >
  {/each}
  <button class="space add" class:pressed={creating} title="New Space" aria-label="New Space" onclick={onnew}
    ><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg></button
  >
</nav>

<style>
  .spaces {
    display: flex;
    gap: 6px;
    justify-content: center;
    align-items: center;
    padding: 8px;
    border-top: 1px solid var(--line);
  }

  .space {
    position: relative;
    width: 26px;
    height: 26px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--c);
  }

  .space:hover {
    background: var(--hover);
  }

  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c);
  }

  .space.active {
    box-shadow: inset 0 0 0 2px var(--c);
  }

  .space.active .dot {
    width: 12px;
    height: 12px;
  }

  /* Dragging a dot (frame 13): it fades, and the 2 px accent line of ARC-45
     stands upright in the gap where it would land. */
  .space.dragging {
    opacity: 0.4;
  }

  .space.drop-before::before,
  .space.drop-after::after {
    content: "";
    position: absolute;
    top: 2px;
    width: 2px;
    height: 22px;
    border-radius: 1px;
    background: var(--accent);
  }

  .space.drop-before::before {
    left: -4px;
  }

  .space.drop-after::after {
    right: -4px;
  }

  .space.add {
    color: var(--text-muted);
  }

  .space.pressed {
    background: var(--selected);
  }
</style>
