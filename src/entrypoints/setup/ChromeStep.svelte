<script lang="ts">
  // One of Chrome's setup steps (ARC-149): why, where Chrome has the setting,
  // the key list in "Bind your keys", and the notes. Chrome's steps have no
  // drawing, and their places name no Chrome versions.
  import { sendToCore } from "../../adapters/shared/options";
  import type { ChromeSetupStep } from "./chrome-steps";
  import KeyList from "./KeyList.svelte";

  let { step }: { step: ChromeSetupStep } = $props();
</script>

{#each step.why as line (line)}
  <p>{line}</p>
{/each}
{#if step.places.length > 0}
  <ul class="places">
    {#each step.places as place (place)}
      <li>{place}</li>
    {/each}
  </ul>
{/if}
{#if step.keys}
  <p class="note">{step.notes[0]}</p>
  <KeyList send={sendToCore} />
  {#each step.notes.slice(1) as note (note)}
    <p class="note">{note}</p>
  {/each}
{:else}
  {#each step.notes as note (note)}
    <p class="note">{note}</p>
  {/each}
{/if}

<style>
  .places {
    margin: 0 0 1rem;
    padding: 0 0 0 1.25rem;
  }

  .note {
    color: var(--muted);
  }
</style>
