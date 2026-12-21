<script lang="ts">
  // The guided setup (requirement 12, ARC-41): one step per screen, with a
  // picture, Next and Skip setup. It changes no setting and calls no browser
  // API: the user makes each change in Firefox. The Chrome build shows
  // Chrome's steps (ARC-149), whose "Bind your keys" asks the core for the keys.
  import { BUILD_CHANNEL } from "./channel";
  import { chromeSetupSteps } from "./chrome-steps";
  import ChromeStep from "./ChromeStep.svelte";
  import Picture from "./Picture.svelte";
  import { setupSteps } from "./steps";
  import { pageWords, stepCount } from "./words";

  const chrome = import.meta.env.BROWSER === "chrome";
  const WORDS = pageWords();
  const firefoxSteps = setupSteps(BUILD_CHANNEL);
  const chromeSteps = chromeSetupSteps(BUILD_CHANNEL);
  const steps: { title: string }[] = chrome ? chromeSteps : firefoxSteps;
  let index = $state(0);
  let ended = $state<"done" | "skipped" | undefined>(undefined);
  const step = $derived(steps[index]);

  const next = () => {
    if (index < steps.length - 1) index += 1;
    else ended = "done";
  };

  const skip = () => {
    ended = "skipped";
  };
</script>

<svelte:head>
  <!-- The tab's title is the heading's words, Chrome's in the Chrome build (ARC-161). -->
  <title>{WORDS.title}</title>
</svelte:head>

<main>
  <h1>{WORDS.title}</h1>
  {#if ended || !step}
    <section>
      <h2>{ended === "skipped" ? WORDS.skipped : WORDS.done}</h2>
      <p>{WORDS.reopen}</p>
    </section>
  {:else}
    <p class="intro">{WORDS.intro}</p>
    <section aria-labelledby="step-title">
      <p class="count" data-step-count>{stepCount(index + 1, steps.length)}</p>
      <h2 id="step-title">{step.title}</h2>
      {#if chrome}
        <ChromeStep step={chromeSteps[index]!} />
      {:else}
        {@const firefoxStep = firefoxSteps[index]!}
        <figure>
          <Picture id={firefoxStep.picture} label={firefoxStep.title} />
        </figure>
        <p>{firefoxStep.why}</p>
        <dl>
          {#each firefoxStep.places as place, i (place.versions + place.path)}
            {#if place.versions !== firefoxStep.places[i - 1]?.versions}
              <dt>{place.versions}</dt>
            {/if}
            <dd>{place.path}</dd>
          {/each}
        </dl>
        {#each firefoxStep.notes as note (note)}
          <p class="note">{note}</p>
        {/each}
      {/if}
      <nav>
        <button type="button" class="primary" data-action="next" onclick={next}>{WORDS.next}</button>
        <button type="button" data-action="skip" onclick={skip}>{WORDS.skip}</button>
      </nav>
    </section>
  {/if}
</main>

<style>
  :global(:root) {
    color-scheme: light dark;
    --text: #15141a;
    --muted: #5b5b66;
    --surface: #f9f9fb;
    --line: #cfcfd8;
    --accent: #0061e0;
    --accent-text: #ffffff;
  }

  @media (prefers-color-scheme: dark) {
    :global(:root) {
      --text: #fbfbfe;
      --muted: #bfbfc9;
      --surface: #2b2a33;
      --line: #52525e;
      --accent: #00ddff;
      --accent-text: #15141a;
    }
  }

  :global(body) {
    margin: 0;
    background: var(--surface);
    color: var(--text);
    font: menu;
    font-size: 15px;
    line-height: 1.5;
  }

  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 2rem 1rem;
  }

  h1 {
    font-size: 1.5rem;
    margin: 0 0 0.5rem;
  }

  h2 {
    font-size: 1.25rem;
    margin: 0 0 1rem;
  }

  .intro,
  .count,
  .note {
    color: var(--muted);
  }

  .count {
    margin: 1.5rem 0 0.25rem;
  }

  figure {
    margin: 0 0 1rem;
  }

  dl {
    margin: 0 0 1rem;
  }

  dt {
    font-weight: 600;
  }

  dd {
    margin: 0 0 0.5rem;
  }

  nav {
    display: flex;
    gap: 0.5rem;
    margin-top: 1.5rem;
  }

  button {
    font: inherit;
    padding: 0.4rem 1rem;
    border-radius: 4px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--text);
    cursor: pointer;
  }

  button.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
  }
</style>
