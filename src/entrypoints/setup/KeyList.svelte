<script lang="ts">
  // The setup step "Bind your keys" in Chrome (ARC-149, frame setup-keys):
  // the button that opens Chrome's shortcut page, and the commands to bind,
  // each with its keys on this system and "Done" or "Not set yet". The list
  // is asked again each time the page gets the focus, so it shows the keys the
  // user just gave on Chrome's page.
  import { onMount } from "svelte";
  import type { SetupKey } from "../../core/setup-keys";
  import { KEY_WORDS, keyRows, keySystem, type KeyRow } from "./chrome-keys";

  let { send }: { send: (message: unknown) => Promise<unknown> } = $props();

  const system = keySystem(navigator.platform);
  let rows = $state<KeyRow[]>([]);

  const load = async () => {
    rows = keyRows(((await send({ type: "setupKeys" })) as SetupKey[] | undefined) ?? [], system);
  };

  onMount(() => {
    void load();
    const focused = () => void load();
    window.addEventListener("focus", focused);
    return () => window.removeEventListener("focus", focused);
  });
</script>

<p>
  <button type="button" data-action="shortcuts" onclick={() => void send({ type: "openShortcutsPage" })}>
    {KEY_WORDS.button}
  </button>
</p>
<table data-keys>
  <tbody>
    {#each rows as row (row.name)}
      <tr data-command={row.name}>
        <td>{row.description}</td>
        <td>{row.keys}</td>
        <td class:done={row.state === KEY_WORDS.set}>{row.state}</td>
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table {
    border-collapse: collapse;
    margin: 0 0 1rem;
  }

  td {
    padding: 0.25rem 1rem 0.25rem 0;
    border-bottom: 1px solid var(--line);
  }

  td:last-child {
    color: var(--muted);
  }

  td.done {
    color: var(--text);
    font-weight: 600;
  }

  button {
    font: inherit;
    padding: 0.4rem 1rem;
    border-radius: 4px;
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--accent-text);
    cursor: pointer;
  }
</style>
