// The script in a bound tab's page that shows its entry's name as the page's
// title (ARC-76; docs/spikes/tab-titles.md). Firefox runs each function with
// scripting.executeScript in the extension's isolated world, where the page
// cannot see its state. Each function must stand alone: Firefox sends its
// source to the page, without the module around it. It gets the entry's name
// and the page's own title the core kept, and nothing else, and sends and
// fetches nothing (GENESIS.md, principle 3). An extension reload or update
// drops its state while the page still shows the name (ARC-77): the new
// script then takes the kept title as the page's own.

/** What the script keeps in the page, between its calls. */
interface PageTitleState {
  /** The entry's name the page shows. */
  name: string;
  /** The page's own latest title, for a restore. */
  pageTitle: string;
  /** Watches `<head>` while the name is shown; null once restored or stopped. */
  observer: MutationObserver | null;
  /** When the script set the name again, within the last second. */
  recent: number[];
  /** Whether the page fought back and keeps its own title until it loads anew. */
  gaveUp: boolean;
}

/**
 * Shows the name as the page's title and keeps it there: whenever the page
 * sets its own title, or replaces its `<title>`, the script remembers that
 * title and sets the name again. A page that fights back, so that the script
 * sets the name more than 20 times within one second, gets its own title back
 * and keeps it. Called again, with the same or a new name, it shows that name.
 * A page that shows the name with no state of the script's (the extension
 * reloaded) takes `ownTitle`, the title the core kept, as its own.
 */
export function nameInPage(name: string, ownTitle?: string): void {
  const page = window as unknown as { __browseLikeWithArcTitle?: PageTitleState };
  const known = page.__browseLikeWithArcTitle;
  if (known?.gaveUp) return;
  const pageTitle = !known && document.title === name && ownTitle !== undefined ? ownTitle : document.title;
  const state: PageTitleState = known ?? { name, pageTitle, observer: null, recent: [], gaveUp: false };
  page.__browseLikeWithArcTitle = state;
  // Back on the pinned page after a restore: the page's title is its own again.
  if (known && !known.observer) state.pageTitle = document.title;
  state.name = name;
  const apply = () => {
    if (document.title !== state.name) document.title = state.name;
  };
  if (!state.observer) {
    const observer = new MutationObserver(() => {
      if (document.title === state.name) return;
      state.pageTitle = document.title;
      const now = performance.now();
      state.recent = state.recent.filter((time) => now - time < 1000);
      state.recent.push(now);
      if (state.recent.length > 20) {
        observer.disconnect();
        state.observer = null;
        state.gaveUp = true;
        document.title = state.pageTitle;
        return;
      }
      apply();
    });
    // A page can replace its <title>, not just change its text: watch all of <head>.
    observer.observe(document.head ?? document.documentElement, { subtree: true, childList: true, characterData: true });
    state.observer = observer;
  }
  apply();
}

/**
 * Gives the page its own latest title back and stops watching it; a page that
 * shows no name is left as it is. A page with no state of the script's (the
 * extension reloaded) that shows `name` gets `ownTitle`, the title the core
 * kept.
 */
export function restoreInPage(name?: string, ownTitle?: string): void {
  const page = window as unknown as { __browseLikeWithArcTitle?: PageTitleState };
  const state = page.__browseLikeWithArcTitle;
  if (!state && name !== undefined && ownTitle !== undefined && document.title === name) document.title = ownTitle;
  if (!state?.observer) return;
  state.observer.disconnect();
  state.observer = null;
  if (document.title === state.name) document.title = state.pageTitle;
}
