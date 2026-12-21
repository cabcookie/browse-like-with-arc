// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nameInPage, restoreInPage } from "../../src/adapters/shared/page-title";

// The script in a bound tab's page (ARC-76): it shows the entry's name as the
// page's title, keeps it while the page changes its own, and gives the page
// its latest own title back on a drift. Firefox runs it in the extension's
// isolated world; here it runs in a happy-dom page.

/** Lets the MutationObservers run. */
const settled = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
  document.head.innerHTML = "<title>Claude Code</title>";
});

// Each test's page is the same document: stop the script and forget its state.
afterEach(() => {
  restoreInPage();
  delete (window as { __browseLikeWithArcTitle?: unknown }).__browseLikeWithArcTitle;
});

describe("the name in the page", () => {
  it("becomes the page's title", () => {
    nameInPage("ARC-76 session");

    expect(document.title).toBe("ARC-76 session");
  });

  it("stays when the page sets its own title, and the page's latest title comes back on a restore", async () => {
    nameInPage("ARC-76 session");

    document.title = "(1) Claude Code";
    await settled();
    expect(document.title).toBe("ARC-76 session");

    restoreInPage();
    expect(document.title).toBe("(1) Claude Code");
  });

  it("stays when the page replaces its <title> element", async () => {
    nameInPage("ARC-76 session");

    document.querySelector("title")!.remove();
    const title = document.createElement("title");
    title.textContent = "Pull request #12";
    document.head.append(title);
    await settled();

    expect(document.title).toBe("ARC-76 session");
    restoreInPage();
    expect(document.title).toBe("Pull request #12");
  });

  it("changes at once when the entry is renamed", async () => {
    nameInPage("ARC-76 session");

    nameInPage("Renamed session");
    await settled();

    expect(document.title).toBe("Renamed session");
    restoreInPage();
    expect(document.title).toBe("Claude Code");
  });

  it("comes back when the tab returns to its pinned page after a restore", async () => {
    nameInPage("ARC-76 session");
    restoreInPage();
    document.title = "Another chat";
    await settled();
    expect(document.title).toBe("Another chat");

    nameInPage("ARC-76 session");
    expect(document.title).toBe("ARC-76 session");
    restoreInPage();
    expect(document.title).toBe("Another chat");
  });
});

describe("after the extension reloaded (ARC-77)", () => {
  // The old script's state is gone with the old extension; the page still shows the name.
  beforeEach(() => {
    document.title = "ARC-76 session";
  });

  it("takes the page's own title the core kept, and gives it back on a restore", () => {
    nameInPage("ARC-76 session", "Claude Code");
    expect(document.title).toBe("ARC-76 session");

    restoreInPage();

    expect(document.title).toBe("Claude Code");
  });

  it("takes a title the page sets later over the kept one", async () => {
    nameInPage("ARC-76 session", "Claude Code");
    document.title = "(1) Claude Code";
    await settled();

    restoreInPage();

    expect(document.title).toBe("(1) Claude Code");
  });

  it("gives a page whose script's state is gone the kept title back on a restore that names what it shows", () => {
    restoreInPage("ARC-76 session", "Claude Code");

    expect(document.title).toBe("Claude Code");
  });

  it("leaves a page whose script's state is gone as it is when it shows another title", () => {
    document.title = "Pull request #12";

    restoreInPage("ARC-76 session", "Claude Code");

    expect(document.title).toBe("Pull request #12");
  });

  it("ignores the kept title on a page that shows its own title", () => {
    document.title = "Pull request #12";
    nameInPage("ARC-76 session", "Claude Code");

    restoreInPage();

    expect(document.title).toBe("Pull request #12");
  });
});

describe("a page that fights back", () => {
  it("keeps its own title: after 20 re-sets within one second the script stops", async () => {
    const own = new MutationObserver(() => {
      if (document.title !== "Mine") document.title = "Mine";
    });
    own.observe(document.head, { subtree: true, childList: true, characterData: true });
    document.title = "Mine";
    await settled();

    nameInPage("ARC-76 session");
    for (let i = 0; i < 50; i++) await settled();

    expect(document.title).toBe("Mine");
    nameInPage("ARC-76 session");
    for (let i = 0; i < 5; i++) await settled();
    expect(document.title).toBe("Mine");
    own.disconnect();
  });
});

describe("a restore", () => {
  it("leaves a page that shows no name as it is", () => {
    restoreInPage();

    expect(document.title).toBe("Claude Code");
  });
});
