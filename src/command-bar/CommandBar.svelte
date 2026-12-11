<script lang="ts">
  // The command bar (ARC-91), as frames 27 to 29 and 31 draw it: a field
  // that names the active Space, and under it one list, the results best
  // first and then the last line (choices 31 to 34). It knows nothing of
  // where it is mounted: the page that mounts it closes it with `onclose` on
  // Esc, and with `onopen`, or else `onclose`, once a result opened. Opened
  // on a page, the field shows the page's address, selected (ARC-124): while
  // it is unchanged, the bar lists nothing and Enter closes it. An address
  // that arrives after the user typed is dropped (ARC-126).
  import { onMount } from "svelte";
  import type { CommandBarState } from "../core/command-bar/messages";
  import type { SearchTarget } from "../core/visits/messages";
  import type { SearchResult } from "../core/visits/search";
  import Favicon from "../entrypoints/sidepanel/Favicon.svelte";
  import { shownAddress } from "../entrypoints/sidepanel/display";
  import type { CommandBarChannel } from "./channel";
  import { barKey } from "./keys";
  import { barList, BAR_RESULTS, lastLine, type LastLine } from "./list";
  import { KIND, lastLineWords, nothingMatches, OFF, placeholder, runLastHint } from "./words";

  let {
    channel,
    mac,
    onclose,
    onopen = onclose,
  }: { channel: CommandBarChannel; mac: boolean; onclose: () => void; onopen?: () => void } = $props();

  let bar = $state<CommandBarState>();
  let list = $state(barList("", []));
  let field = $state<HTMLInputElement>();
  /** The number of the latest query: an older answer that comes late is dropped. */
  let query = 0;
  /** The search for the text typed last, which Enter waits for. */
  let searching: Promise<unknown> = Promise.resolve();
  /** Whether the bar is opening something: a second Enter opens nothing more. */
  let opening = false;
  /** Whether the user has typed: the page's address then no longer fills the field. */
  let typed = false;

  const rows = $derived(list.results.length + (list.last ? 1 : 0));

  /** Whether the field shows the page's address as the bar opened with it. */
  const unchanged = (text: string) => bar?.address !== undefined && text === bar.address;

  onMount(() => {
    channel.barState().then(
      (answer) => {
        bar = answer;
        if (answer.address === undefined || !field || typed || field.value !== "") return;
        field.value = answer.address;
        field.select();
      },
      (error: unknown) => console.error("Browse-like-with-Arc: the command bar could not reach the core", error),
    );
  });

  $effect(() => field?.focus());

  // Firefox loads a toolbar popup before it shows it, and then gives the
  // keyboard to the page, not to the field the page focused while hidden.
  function onwindowfocus() {
    field?.focus();
    if (field && unchanged(field.value)) field.select();
  }

  function oninput() {
    typed = true;
    const text = field?.value ?? "";
    const id = ++query;
    if (text.trim() === "" || unchanged(text)) {
      list = barList(unchanged(text) ? "" : text, []);
      searching = Promise.resolve();
      return;
    }
    searching = channel.search(text, BAR_RESULTS).then(
      (results) => {
        if (id === query) list = barList(text, results);
      },
      (error: unknown) => console.error("Browse-like-with-Arc: the command bar's search failed", error),
    );
  }

  /** Resolves once the search for the text typed last has its answer. */
  async function searched(): Promise<void> {
    let waited: Promise<unknown>;
    do {
      waited = searching;
      await waited;
    } while (waited !== searching);
  }

  const lastTarget = (last: LastLine): SearchTarget => ({
    kind: "text",
    text: last.kind === "open" ? last.address : last.text,
  });

  function resultTarget(result: SearchResult): SearchTarget {
    switch (result.kind) {
      case "entry":
        return { kind: "entry", entryId: result.entryId };
      case "tab":
        return { kind: "tab", tabId: result.tabId };
      case "page":
        return { kind: "page", url: result.url };
    }
  }

  /** What the row opens: a result, or the last line after the results. */
  function rowTarget(index: number): SearchTarget | undefined {
    const result = list.results[index];
    if (result) return resultTarget(result);
    return index === list.results.length && list.last ? lastTarget(list.last) : undefined;
  }

  async function open(target: SearchTarget | undefined) {
    if (!target || opening) return;
    opening = true;
    try {
      await channel.open(target);
      onopen();
    } catch (error) {
      console.error("Browse-like-with-Arc: the command bar could not open its result", error);
    } finally {
      opening = false;
    }
  }

  async function openSelection() {
    await searched();
    await open(rowTarget(list.selected));
  }

  function runLast() {
    const last = lastLine(field?.value ?? "");
    void open(last && lastTarget(last));
  }

  function onkeydown(event: KeyboardEvent) {
    const command = barKey(event, { selected: list.selected, rows, mac });
    if (!command) return;
    event.preventDefault();
    // Enter on the unchanged address leaves the page as it is.
    if ((command.type === "open" || command.type === "runLast") && unchanged(field?.value ?? "")) {
      onclose();
      return;
    }
    switch (command.type) {
      case "select":
        list.selected = command.index;
        return;
      case "open":
        void openSelection();
        return;
      case "runLast":
        runLast();
        return;
      case "close":
        onclose();
        return;
      case "stay":
        return;
    }
  }

  const rowId = (index: number) => `command-bar-row-${index}`;
</script>

<svelte:window onfocus={onwindowfocus} />

<div class="bar" role="dialog" aria-label="Command bar">
  {#if bar && !bar.on}
    <p class="off">{OFF}</p>
  {:else}
    <div class="field">
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5l3 3" /></svg>
      <input
        bind:this={field}
        type="text"
        role="combobox"
        aria-expanded={rows > 0}
        aria-controls="command-bar-results"
        aria-activedescendant={list.selected >= 0 ? rowId(list.selected) : undefined}
        aria-label="Command bar"
        placeholder={bar?.space === undefined ? "" : placeholder(bar.space)}
        autocomplete="off"
        spellcheck="false"
        {oninput}
        {onkeydown}
      />
    </div>
    {#if list.nothing && bar?.space !== undefined}
      <p class="no-result">{nothingMatches(bar.space)}</p>
    {/if}
    {#if list.last}
      <ul class="results" id="command-bar-results" role="listbox" aria-label="Command bar">
        {#each list.results as result, index (index)}
          <li
            id={rowId(index)}
            class="result"
            class:selected={index === list.selected}
            role="option"
            tabindex="-1"
            aria-selected={index === list.selected}
            onclick={() => open(rowTarget(index))}
            onkeydown={onkeydown}
          >
            <Favicon url={result.favIconUrl} title={result.title} />
            <span class="title">{result.title}</span>
            <span class="url">{shownAddress(result.url)}</span>
            <span class="kind">{KIND[result.kind]}</span>
          </li>
        {/each}
        <li
          id={rowId(list.results.length)}
          class="result last"
          class:selected={list.selected === list.results.length}
          role="option"
          tabindex="-1"
          aria-selected={list.selected === list.results.length}
          onclick={() => open(rowTarget(list.results.length))}
          onkeydown={onkeydown}
        >
          <span class="icon">
            {#if list.last.kind === "open"}
              <svg viewBox="0 0 16 16" aria-hidden="true"
                ><circle cx="8" cy="8" r="5.5" /><path d="M2.5 8h11M8 2.5c-2 2-2 9 0 11M8 2.5c2 2 2 9 0 11" /></svg
              >
            {:else}
              <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5l3 3" /></svg>
            {/if}
          </span>
          <span class="title">{lastLineWords(list.last, bar?.engine)}</span>
          <span class="kind">{runLastHint(mac)}</span>
        </li>
      </ul>
    {/if}
  {/if}
</div>

<style>
  /* After docs/design/sidebar.html's command bar (frames 27 to 31). */
  .bar {
    width: 100%;
    border-radius: 10px;
    background: var(--surface);
    color: var(--text);
    overflow: hidden;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 46px;
    padding: 0 14px;
  }

  svg {
    width: 16px;
    height: 16px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
  }

  .field svg {
    color: var(--text-muted);
  }

  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 16px;
  }

  input::placeholder {
    color: var(--text-muted);
  }

  .results {
    list-style: none;
    margin: 0;
    padding: 4px;
    border-top: 1px solid var(--line);
  }

  .result {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px;
    padding: 0 10px;
    border-radius: 6px;
    white-space: nowrap;
    cursor: default;
    outline: none;
  }

  .result.selected {
    background: var(--selected);
  }

  .title {
    flex: none;
    max-width: 46%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .url {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--text-closed);
  }

  .kind {
    flex: none;
    color: var(--text-muted);
    font-size: 12px;
  }

  .icon {
    display: grid;
    color: var(--text-muted);
  }

  .last .title {
    flex: 1;
    max-width: none;
  }

  .no-result,
  .off {
    margin: 0;
    padding: 8px 14px 4px;
    color: var(--text-muted);
    border-top: 1px solid var(--line);
  }

  .no-result + .results {
    border-top: 0;
  }

  .off {
    padding: 14px;
    border-top: 0;
  }
</style>
