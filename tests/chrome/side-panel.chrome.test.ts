import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startChrome, type Chrome } from "./harness";

// The sidebar as Chrome's side panel (ARC-144, docs/design/chrome.md "The side
// panel"): the suggested key Ctrl+Shift+Y and the toolbar button open and close
// it in their window, every window's panel shows the same state, no field takes
// the keyboard when it opens, and it stays open, without reloading, across a
// Space switch. Chrome opens the panel only on a user action, so these tests
// run a headed Chrome and press real keys (docs/testing.md, "Headed tests").
// Without an X display, as in a plain `pnpm gates`, they are skipped; CI runs
// them under Xvfb.
const display = Boolean(process.env.DISPLAY);

interface PanelView {
  /** The page's text, as the user reads it. */
  text: string;
  /** The tag of the element that has the keyboard: BODY when no field has it. */
  focused: string;
  /** Whether the page still holds the mark a test set on it, so it did not reload. */
  marked: boolean;
}

interface Space {
  id: string;
}

describe.skipIf(!display)("the side panel in Chrome", () => {
  let chrome: Chrome;

  beforeAll(async () => {
    chrome = await startChrome({ headed: true, pinButton: true });
    await chrome.sendToCore({ type: "getState" });
    // What the worker heard, for a failure's message: CI's runs fail where local ones pass.
    await chrome.evaluateInWorker(`(() => {
      self.arcTestHeard = [];
      const heard = (...entry) => self.arcTestHeard.push([Math.round(performance.now()), ...entry]);
      chrome.commands.onCommand.addListener((name, tab) => heard("command", name, tab?.windowId ?? null));
      chrome.sidePanel.onOpened.addListener(({ windowId }) => heard("opened", windowId));
      chrome.sidePanel.onClosed.addListener(({ windowId }) => heard("closed", windowId));
    })()`);
  });

  /** Chrome's visible X windows, each as id, name and size, and the X window with the keyboard focus. */
  const xWindows = () => {
    const xdotool = (...args: string[]) => {
      try {
        return execFileSync("xdotool", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      } catch (error) {
        return `failed: ${String(error)}`;
      }
    };
    const ids = xdotool("search", "--onlyvisible", "--class", "chrom").split("\n");
    return {
      visible: ids.map((id) => [id, xdotool("getwindowname", id), xdotool("getwindowgeometry", id).split("\n").slice(1).join(" ")]),
      focus: xdotool("getwindowfocus"),
    };
  };

  /** What the worker heard, the windows it knows, the panels it keeps as open, and the X windows. */
  const heard = async () => ({
    ...(await chrome.evaluateInWorker<object>(`(async () => ({
      heard: self.arcTestHeard ?? "the worker restarted",
      windows: (await chrome.windows.getAll()).map((w) => [w.id, w.focused, w.type]),
      open: (await chrome.storage.session.get("chromeSidePanels")).chromeSidePanels,
    }))()`)),
    panelFocus: await panelFocus(),
    x: xWindows(),
  });

  afterAll(() => chrome?.close());

  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

  /** Whether each open panel's page has the keyboard focus. */
  const panelFocus = async () => {
    const messenger = chrome.context.pages().find((page) => page.url().endsWith("/options.html"));
    return messenger?.evaluate(() =>
      (chrome as unknown as { extension: { getViews(): Window[] } }).extension
        .getViews()
        .filter((view) => view.location.pathname === "/sidepanel.html")
        .map((view) => view.document.hasFocus()),
    );
  };

  /** The open panels: every extension page at sidepanel.html, read from the harness's messenger page. */
  const panels = async (): Promise<PanelView[]> => {
    const messenger = chrome.context.pages().find((page) => page.url().endsWith("/options.html"));
    if (!messenger) throw new Error("The harness's messenger page is not open");
    return messenger.evaluate(() =>
      (chrome as unknown as { extension: { getViews(): Window[] } }).extension
        .getViews()
        .filter((view) => view.location.pathname === "/sidepanel.html")
        .map((view) => ({
          text: view.document.body.innerText,
          focused: view.document.activeElement?.tagName ?? "",
          marked: (view as Window & { arcTestMark?: boolean }).arcTestMark === true,
        })),
    );
  };

  /** Marks every open panel's page, so a reload shows. */
  const markPanels = async () => {
    const messenger = chrome.context.pages().find((page) => page.url().endsWith("/options.html"))!;
    await messenger.evaluate(() => {
      for (const view of (chrome as unknown as { extension: { getViews(): Window[] } }).extension.getViews()) {
        if (view.location.pathname === "/sidepanel.html") Object.assign(view, { arcTestMark: true });
      }
    });
  };

  /** Resolves once the number of open panels is the one given, checking for up to 5 s. */
  const panelCount = async (count: number) => {
    for (let tries = 0; tries < 100; tries++) {
      if ((await panels()).length === count) return;
      await sleep(50);
    }
    throw new Error(`Expected ${count} open panels, found ${(await panels()).length}; ${JSON.stringify(await heard())}`);
  };

  it("opens on Ctrl+Shift+Y, showing the active Space, with no field taking the keyboard", async () => {
    await chrome.press("ctrl+shift+y");
    await panelCount(1);

    const [panel] = await panels();
    expect(panel?.text).toContain("Personal");
    expect(panel?.focused).toBe("BODY");
  });

  /**
   * Resolves once the extension heard that a panel opened (sidePanel.onOpened),
   * as it has long before a person presses the key a second time.
   */
  const panelKnown = async () => {
    for (let tries = 0; tries < 100; tries++) {
      const open = await chrome.evaluateInWorker<number[] | undefined>(
        'chrome.storage.session.get("chromeSidePanels").then((items) => items.chromeSidePanels)',
      );
      if (open && open.length > 0) return;
      await sleep(50);
    }
    throw new Error("The extension did not hear that the panel opened");
  };

  /**
   * Resolves once the panels' keyboard focus stayed the same for 500 ms, at
   * most after 3 s, as it has long before a person presses the key again. In
   * CI, a key pressed while the focus still moved into the opening panel was
   * lost (ARC-159); a person's second press comes later.
   */
  const focusSettled = async () => {
    let last = JSON.stringify(await panelFocus());
    let since = Date.now();
    for (const start = Date.now(); Date.now() - start < 3000 && Date.now() - since < 500; ) {
      await sleep(50);
      const now = JSON.stringify(await panelFocus());
      if (now !== last) [last, since] = [now, Date.now()];
    }
  };

  it("closes on the same key", async () => {
    await panelKnown();
    await focusSettled();
    await chrome.press("ctrl+shift+y");
    await panelCount(0);
  });

  it("opens and closes on the toolbar button", async () => {
    expect(await chrome.evaluateInWorker("chrome.sidePanel.getPanelBehavior()")).toEqual({ openPanelOnActionClick: true });

    await chrome.clickToolbarButton();
    await panelCount(1);
    await chrome.clickToolbarButton({ panelOpen: true });
    await panelCount(0);
  });

  it("opens in a second window on the key there, with the same state, and the first window's panel stays", async () => {
    await chrome.press("ctrl+shift+y");
    await panelCount(1);
    await chrome.evaluateInWorker('chrome.windows.create({ url: "about:blank#second-window", focused: true })');
    await sleep(500);
    expect(await panels()).toHaveLength(1);

    await chrome.press("ctrl+shift+y");
    await panelCount(2);

    const [first, second] = await panels();
    expect(second?.text).toBe(first?.text);
  });

  it("stays open, without reloading, across a Space switch, and shows the arriving Space", async () => {
    const work = await chrome.sendToCore<Space>({ type: "createSpace", name: "Work", color: "green" });
    await markPanels();

    await chrome.sendToCore({ type: "switchSpace", spaceId: work.id });

    for (let tries = 0; tries < 100; tries++) {
      if ((await panels()).every((panel) => panel.text.startsWith("Work"))) break;
      await sleep(50);
    }
    const after = await panels();
    expect(after).toHaveLength(2);
    expect(after.every((panel) => panel.marked && panel.text.startsWith("Work"))).toBe(true);
  });
});
