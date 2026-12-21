<script lang="ts">
  // Creating or editing a Space (ARC-49, frames 10 and 12 of the mock-up
  // approved in ARC-35): a card over the sidebar, like the confirmations, with
  // a name field and a row of colour dots; the chosen dot has a ring. Enter
  // does the same as the accent button; Esc or Cancel keeps everything as it
  // was; an empty name saves nothing.
  import { onMount } from "svelte";
  import { PICKABLE_COLORS, type PickableColor } from "../../core/spaces/colors";
  import { spaceColorValue } from "./display";
  import { COLOR_NAMES, loginsLine } from "./space-words";

  let {
    heading,
    confirm,
    name,
    color,
    onsave,
    oncancel,
  }: {
    heading: string;
    /** The accent button's words. */
    confirm: string;
    /** The name the field starts with: empty for a new Space. */
    name: string;
    /** The colour ringed at the start. */
    color: PickableColor;
    onsave: (name: string, color: PickableColor) => void;
    oncancel: () => void;
  } = $props();

  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
  // The card's own passing state while the user types and picks.
  let chosen: PickableColor | undefined = $state();
  const picked = $derived(chosen ?? color);

  onMount(() => {
    input?.focus();
    input?.select();
  });

  function save(): void {
    const typed = input?.value.trim();
    if (typed) onsave(typed, picked);
  }

  function keydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      oncancel();
    } else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      save();
    }
  }
</script>

<div class="scrim">
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="{id}-heading" tabindex="-1" onkeydown={keydown}>
    <h2 id="{id}-heading">{heading}</h2>
    <label class="field-label" for="{id}-name">Name</label>
    <input class="field" id="{id}-name" type="text" value={name} bind:this={input} />
    <span class="field-label" id="{id}-colour">Colour</span>
    <div class="swatches" role="radiogroup" aria-label="Colour">
      {#each PICKABLE_COLORS as option (option)}
        <button
          class="swatch"
          role="radio"
          aria-checked={option === picked ? "true" : "false"}
          title={COLOR_NAMES[option]}
          aria-label={COLOR_NAMES[option]}
          style:--c={spaceColorValue(option)}
          onclick={() => (chosen = option)}
        ></button>
      {/each}
    </div>
    {#if loginsLine()}
      <p class="hint">{loginsLine()}</p>
    {/if}
    <div class="buttons">
      <button class="button" onclick={oncancel}>Cancel</button>
      <button class="button primary" onclick={save}>{confirm}</button>
    </div>
  </div>
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: flex-start;
    padding: 72px 10px 0;
    background: var(--scrim);
  }

  .dialog {
    width: 100%;
    padding: 14px;
    border-radius: 8px;
    background: var(--surface);
    box-shadow: var(--shadow);
  }

  h2 {
    margin: 0 0 8px;
    font-size: 14px;
  }

  .field-label {
    display: block;
    margin: 0 0 4px;
    font-weight: 600;
    font-size: 12px;
    color: var(--text-muted);
  }

  .field {
    width: 100%;
    height: 28px;
    margin: 0 0 12px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: var(--field);
    box-shadow: 0 0 0 2px var(--accent);
    color: inherit;
    font: inherit;
    outline: none;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    padding: 4px 2px;
  }

  .swatch {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--c);
  }

  .swatch[aria-checked="true"] {
    box-shadow:
      0 0 0 2px var(--surface),
      0 0 0 4px var(--c);
  }

  .hint {
    margin: 8px 0 0;
  }

  .buttons {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    margin-top: 12px;
  }

  .button {
    height: 28px;
    padding: 0 12px;
    border-radius: 6px;
    background: var(--field);
  }

  .primary {
    background: var(--accent);
    color: var(--accent-text);
    font-weight: 600;
  }
</style>
