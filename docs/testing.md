# Testing

The repository has four kinds of tests.

- **Unit tests** (`pnpm test`) run in Node with Vitest. They cover the core in `src/core/`, which never touches the browser, and the repository's own checks. They are fast and need no Firefox.
- **Component tests** (`tests/sidebar/`, also run by `pnpm test`) mount the sidebar panel's Svelte components in a [happy-dom](https://github.com/capricorn86/happy-dom) page, with a fake channel (`tests/sidebar/fake-channel.ts`) that plays the core: the test sends the panel a state, clicks, and reads what the panel sent back. A component test file starts with the comment `// @vitest-environment happy-dom`.
- **Firefox tests** (`pnpm test:firefox`) run the built extension in a real, headless Firefox. Write one when the behaviour depends on the browser: tabs, bookmarks, containers, the sidebar page, messages between the sidebar and the background script.
- **Chrome tests** (`pnpm test:chrome`) run an extension in Chrome, through Playwright. See "Running the Chrome tests" below.

The unit, component, Firefox and Chrome tests run in `pnpm gates`, and so in CI on every pull request. CI also runs the Chrome tests in a job of their own, `chrome`, under Xvfb, where the headed tests will run.

## Running the Firefox tests

```sh
pnpm test:firefox
```

The command builds the extension with `wxt build`, then runs every `tests/firefox/**/*.firefox.test.ts` file with `vitest.firefox.config.ts`, one file at a time. Each file starts its own Firefox:

1. a fresh profile in a temporary folder, with preferences that keep Firefox off the network;
2. Firefox in headless mode with WebDriver BiDi on a free port;
3. the built extension installed as a temporary add-on;
4. at the end, Firefox stopped and the profile deleted.

The Firefox is `$FIREFOX`, or `/opt/firefox/firefox` when it is unset (the cloud environment installs it there, see `factory/CONFIG.md`). On a Mac:

```sh
FIREFOX="/Applications/Firefox.app/Contents/MacOS/firefox" pnpm test:firefox
```

CI runs the Firefox tests twice: in the `gates` job against a pinned Firefox release, and in the `firefox-esr` job against Firefox ESR 140, the oldest version the extension supports. Both versions sit at the top of `.github/workflows/ci.yml`; raise them there.

## Writing a Firefox test

Put the test in `tests/firefox/`, in a file whose name ends in `.firefox.test.ts`. A file with any other name runs with the unit tests, where no Firefox is started.

The harness is `tests/firefox/harness.ts`. `startFirefox()` returns a `Firefox` with the calls below. WebDriver accepts a page's leave-page (`beforeunload`) prompt on its own; `startFirefox({ unhandledPrompts: "ignore" })` leaves every prompt open for the test to see and answer, as the user would (`quit-prompt.firefox.test.ts`). `startFirefox({ preferences })` starts the profile with a test's own preferences besides the harness's, such as `{ "extensions.background.idle.timeout": 1000 }`.

| Call | What it does |
| --- | --- |
| `openSidebarPage()` | Opens the extension's sidebar page (`sidepanel.html`) in a new tab and returns it as a `Page`. |
| `openTab(url)` | Opens a page in a new tab: `http(s):`, `data:` or `about:blank`. |
| `openTabIn(url, containerId)` | Opens a page in a new tab in a container (a Space's `cookieStoreId`), as the extension does, and returns it once loaded. The URL must be one no other tab shows. |
| `allowPrivateWindows()` | Lets the extension run in private windows, as the user allows it in the add-on's settings, and reloads the extension so the setting takes effect. |
| `openPrivateWindow(url)` | Opens a page in a new private window and returns its tab once loaded. The URL must be one no other tab shows. |
| `openSidebar()` | Shows the extension's sidebar page in Firefox's own sidebar, not in a tab, and returns a `SidebarPanel`: `evaluate(fn)` runs a function such as `"(window) => window.document.title"` with the sidebar page's window and returns its value, and `focus()` gives Firefox's sidebar the keyboard focus. Use it when a key must reach the sidebar as the user presses it (`keyboard-move.firefox.test.ts`). |
| `focusPage()` | Gives the selected tab's page the keyboard focus, as a click into it does. |
| `sendToCore(message)` | Sends a message to the core in the background script, the way the sidebar does, and returns the answer. |
| `pressKey(combo)` | Presses a key combination such as `"Alt+Shift+C"`, `"Ctrl+1"` or `"Alt+ArrowLeft"` in the browser window, the way the user does, so Firefox fires the extension's command bound to it, or the focused page or sidebar gets the key. The last key is a letter A to Z, a digit, an arrow key, Enter or Escape. A key goes to the selected tab's page first, and Firefox ESR 140 loses one pressed while that page is still loading, with no command fired: wait until the tab has loaded its page, as `openTabIn()` does, before you press a key there (`command-bar.firefox.test.ts`, ARC-109). |
| `runPrivileged(expression)` | Runs a JavaScript expression with the browser's own privileges (Firefox's `Services`, `ChromeUtils`) and returns its value, for set-up the extension cannot do itself, such as a local search engine as the default one (`search.firefox.test.ts`). |
| `reloadExtension()` | Reloads the extension, as an update does while Firefox runs on, and resolves once the new core answers. It compares the background script's `performance.timeOrigin` before and after, and fails when the background script did not start again, so a test of what the core does after a restart cannot pass without one. Firefox closes the extension's pages, so open the sidebar page again afterwards. |
| `reinstallExtension(meanwhile)` | Removes the extension, as the user does in Extensions and Themes, so Firefox deletes its `storage.local`. Then it runs `meanwhile` while no extension is running, for example to change the bookmarks without a core reacting, installs the same build again and resolves once the new core answers. Start Firefox with the preference `extensions.webextensions.keepUuidOnUninstall` set to true, so the extension keeps its address and the harness reaches its pages again. Example: `found-spaces.firefox.test.ts`. |
| `suspendBackground()` | Suspends the background script as Firefox does once it has been idle (an event page), and resolves once a new core answers. `storage.session` and the extension's pages stay, as after a real suspend. It fails, as `reloadExtension()` does, when the background script did not start again. |
| `waitForSuspend({ timeoutMs })` | Closes the extension page the harness opened for `sendToCore()`, and resolves once Firefox itself has suspended the idle background script, as it does after the idle timeout. Start Firefox with `extensions.background.idle.timeout` set low (`startFirefox({ preferences })`), and close the extension pages the test opened, since an open sidebar page keeps the background script awake. Fails when the background script still runs after `timeoutMs` (10 s unless given) (`idle-wake.firefox.test.ts`). |
| `backgroundState()` | The state Firefox gives the background script: `"starting"`, `"running"`, `"suspending"` or `"stopped"`. |
| `log` | What Firefox has written to its error output so far, such as the errors its own scripts report (`JavaScript error: …`). It stays readable after `quit()`. |
| `quit({ shortcut, timeoutMs })` | Quits Firefox as the user does: with `Services.startup.quit`, or with Ctrl+Q when `shortcut` is `true`. Resolves once the process has exited, with its exit `code`, the `signal` that ended it, and the `crashReports` Firefox's crash reporter left in the profile. A Firefox that has not exited within `timeoutMs` (30 s unless given) hangs on quit: the harness stops it with SIGABRT, so the crash reporter records where it hung, and reports `hungFor`. `checkCleanExit()` in `tests/firefox/quit.ts` fails unless Firefox exited in time with code 0, no signal and no report (`quit.firefox.test.ts`). The harness starts Firefox with the crash reporter on, sending nothing. Call `close()` afterwards, which deletes the profile. |
| `close()` | Stops Firefox and deletes the profile. |

A `Page` has `evaluate(expression, { userActivation })`, which runs a JavaScript expression in the page and returns its value (a promise is awaited; the value travels as JSON), `navigate(url)`, which loads another page in the tab so that Back returns to the one before, `click(selector, { alt })`, which clicks the element's centre with the main mouse button as the user does, holding Alt (Option on macOS) with `alt: true`, `clickAt(x, y, { alt })`, which clicks the same way at a point of the tab's viewport, `frame(path)`, which returns the frame in the page whose address ends with the path, such as the extension's page in an iframe, as a `Page`, or `undefined` when there is none, `activate()`, which selects the tab, and `close()`, which closes the tab. With `userActivation: true` the page runs the expression as if the user had just clicked, which APIs such as `navigator.clipboard` ask for. On the sidebar page, the expression can use the extension's `browser.*` APIs with the extension's permissions.

The options page as the user finds it, inside about:addons, is not a frame that WebDriver BiDi lists. `tests/firefox/addons.ts` reaches it: `openAddonsOptions(firefox, extensionPage)` opens about:addons at the extension's Preferences and returns the page, whose `evaluate(expression)` runs with `options` as its window and whose `click(selector)` clicks an element as the user does. `pickFileWith(firefox, path)` puts a file picker in place of Firefox's own that answers with the file at `path` and counts how often it opened, and `finishedDownloads(firefox)` lists the downloads Firefox finished (`switch-versions.firefox.test.ts`).

```ts
import { afterAll, beforeAll, expect, it } from "vitest";
import { startFirefox, type Firefox } from "./harness";

let firefox: Firefox;

beforeAll(async () => {
  firefox = await startFirefox();
});

afterAll(() => firefox?.close());

it("shows the first Space's name on the sidebar page", async () => {
  const sidebar = await firefox.openSidebarPage();
  await expect
    .poll(() => sidebar.evaluate("document.querySelector('.space-name')?.textContent"))
    .toBe("Personal");
});

it("reads the core's state", async () => {
  expect(await firefox.sendToCore({ type: "getState" })).toEqual({ name: "Browse-like-with-Arc" });
});

it("sees a tab the test opens", async () => {
  const sidebar = await firefox.openSidebarPage();
  const tab = await firefox.openTab("data:text/html,<title>A temporary tab</title>");
  expect(await sidebar.evaluate("browser.tabs.query({}).then((tabs) => tabs.length)")).toBeGreaterThan(1);
  await tab.close();
});
```

`tests/firefox/sidebar.firefox.test.ts` and `tests/firefox/background.firefox.test.ts` are working examples.

## How the harness works

The harness talks to Firefox over WebDriver BiDi with the small client in `tests/firefox/bidi.ts`; there is no geckodriver, Selenium or Playwright. It installs a copy of the build with a fixed add-on id (`tests/firefox/profile.ts`), and the profile pins that id's `moz-extension://` host, so a test knows the URL of every extension page. The product build itself carries no add-on id.

Recent Firefox releases refuse WebDriver navigation to `moz-extension://` pages unless the remote agent has system access, so the harness starts Firefox with `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1`. Only the test Firefox gets it. The same access lets `pressKey()` reach the browser window. WebDriver BiDi's own key input reaches only the page and never fires the browser's shortcuts, and BiDi reaches the browser window itself only from Firefox 141 on. So `tests/firefox/keys.ts` opens Firefox's settings page (`about:preferences`, which runs with the browser's privileges) in a background tab, and presses the keys from there through Firefox's test input processor.

When a feature needs more from the browser, such as a click with a modifier key or a second window, add a call to the harness instead of sending BiDi commands from a test, and list it in the table above.

## Running the Chrome tests

```sh
pnpm test:chrome
```

The command builds the Chrome package with `pnpm build:chrome` (`wxt build -b chrome`, into `.output/chrome-mv3`, ARC-138), then runs every `tests/chrome/**/*.chrome.test.ts` file with `vitest.chrome.config.ts`, one file at a time. Each file starts its own Chrome with `startChrome()` from `tests/chrome/harness.ts`:

1. a fresh profile in a temporary folder;
2. Playwright's Chromium (Chrome for Testing) in Chrome's new headless mode (`channel: "chromium"`, `headless: true`), with the extension loaded by `--load-extension`. Playwright's default headless browser, the headless shell, does not load extensions (ARC-125 spike, `docs/spikes/chrome.md` §6);
3. the call resolves once the extension's service worker runs;
4. `close()` stops Chrome and deletes the profile.

Playwright is a pinned dev dependency, and it runs the Chromium that belongs to its version. Install that Chromium once on a new machine with `pnpm exec playwright install chromium`. The cloud environment has it already, in `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH`): do not install it there. Raise Playwright and its Chromium together.

`startChrome({ extensionDir })` loads an unpacked extension; without it, it loads the Chrome build in `.output/chrome-mv3`, as every test does today.

| Call | What it does |
| --- | --- |
| `extensionId` | The extension's id, the host of its `chrome-extension://` pages. |
| `evaluateInWorker(expression)` | Runs a JavaScript expression in the extension's service worker and returns its value. Chrome stops an idle worker; the call wakes it first by opening an extension page. |
| `report()` | Switches on developer mode on `chrome://extensions`, where Chrome keeps an extension's errors, reloads the extension and returns what that page knows of the new start: its `state`, the `installWarnings` and `manifestErrors` Chrome gave for the manifest, and the `runtimeErrors` the service worker and pages threw or logged with `console.error`, such as "the core did not start" (`start.chrome.test.ts`). |
| `context` | Playwright's browser context, for pages (`context.newPage()`) and events. |
| `close()` | Stops Chrome and deletes the profile. |

Pass the expression as a string: the `chrome` it names is the worker's, and the lint rule keeps `chrome.*` out of code outside `src/adapters/`.

### Headed tests: real keys and the side panel

Chrome fires an extension's keyboard commands only for real key presses on its window, and opens the side panel only on a user action. A test of either needs a headed Chrome on an X display, a window manager that gives Chrome's window the focus, and `xdotool` to press the keys, as the ARC-125 spike ran (`spikes/chrome/`). Such a test starts Chrome with `startChrome({ headed: true })`.

They run in the same `chrome` CI job as the headless ones: that job installs openbox, `xdotool` and `xclip` and runs `pnpm test:chrome` under Xvfb (`xvfb-run -a`), so a headed Chrome finds a display there. Starting a headed Chrome under Xvfb takes about one second, no more than a headless one. A headed Chrome starts its own openbox and stops it on `close()`. Without an X display (no `DISPLAY`), as in a plain `pnpm gates`, the headed tests are skipped (`side-panel.chrome.test.ts`); the `chrome` job runs them on every pull request.

What a headed Chrome adds to the harness (ARC-144):

| Call or option | What it does |
| --- | --- |
| `press(keys, { wait })` | Brings Chrome's last window to the front and presses the keys for real through the X server, in `xdotool`'s names, such as `ctrl+shift+y`. It resolves `wait` ms after the press (300 by default) with the time just before the key went out, for timings such as Copy URL's key to clipboard (`copy-url.chrome.test.ts`, which reads the X clipboard with `xclip`). |
| `startChrome({ pinButton: true })` | Pins the extension's button to the toolbar, through Chrome's preference `extensions.pinned_extensions`, as the setup asks the user to. |
| `clickToolbarButton({ panelOpen })` | Clicks the pinned button for real. It finds the button from the window's top right corner, at an offset measured for Playwright's Chromium 158, and the button sits further left while the side panel is open. After a Playwright update, measure again from a screenshot. |

Any Chrome, headed or not (ARC-143):

| Call or option | What it does |
| --- | --- |
| `startChrome({ continueWhereLeftOff: true })` | Sets Chrome's "Continue where you left off" (`session.restore_on_startup: 1`) in the profile. |
| `restart()` | Quits Chrome and starts it again with the same profile; `context` is the new browser's afterwards. |

Locally, on Linux:

```sh
xvfb-run -a pnpm test:chrome
```
