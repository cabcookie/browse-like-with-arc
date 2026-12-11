# ARC-125 Chrome spike

Experiment code for `docs/spikes/chrome.md`. Not part of the build or the gate.

- `extension/`: a throwaway Manifest V3 extension. Its service worker writes down what happens (commands, new tabs, bookmarks Chrome creates, reports from its pages) in `storage.session`, so the runner can read it back after Chrome has stopped and restarted the worker. `panel.html` is its side panel and reports its size. `newtab.html` overrides the new tab page, reports whether it has the keyboard, and loads favicons on request.
- `lib.mjs`: the local test server on `127.0.0.1:8767` (a login page that sets a cookie and `localStorage`, a page that says who is logged in, pages with a favicon), Chromium with the extension through Playwright, real key presses with `xdotool`, and screenshots of the X screen with ImageMagick's `import`.
- `probes/`: one file per question of the ticket. `isolation.mjs` (1), `spaces.mjs` (2), `sidebar.mjs` (3), `keys.mjs` and `shortcuts-page.mjs` (4), `pages.mjs` (5), `worker.mjs` and `product.mjs` (6).
- `run.mjs`: runs the probes and writes `results/<label>.json`, with screenshots `results/<label>-*.png`.
- `results/linux-chrome-158.json`: Chrome for Testing 158.0.8127.88 (Playwright 1.63's Chromium) on Linux, under Xvfb (1600×1000) with the openbox window manager.

Run it (needs Playwright with its Chromium, `xvfb-run`, `openbox`, `xdotool` and ImageMagick). `probes/product.mjs` loads the product as WXT builds it for Chrome, so build that first:

```sh
pnpm exec wxt build -b chrome          # in the repository root, writes .output/chrome-mv3
cd spikes/chrome
xvfb-run -a -s "-screen 0 1600x1000x24" node run.mjs linux-chrome-158
xvfb-run -a -s "-screen 0 1600x1000x24" node run.mjs dev --only=keys   # one probe
```

Traps the run works around:

- **Headless.** Playwright's default headless browser (`chromium_headless_shell`) does not load extensions: no service worker starts. Chrome's new headless mode does (`channel: "chromium"`, `headless: true`). The run uses a headed Chrome under Xvfb anyway, because only there do the X server's key presses reach Chrome's own shortcuts.
- **A window manager.** Without one, Chrome's window does not get the input focus, and key presses do nothing. `run.mjs` starts openbox.
- **More than four suggested keys.** Chrome refuses to load the extension and shows a modal dialog, and Playwright's launch then never finishes. `tryLoad()` in `lib.mjs` screenshots the dialog and gives up after 12 s.
- **Developer mode.** Chrome for Testing disables an extension loaded with `--load-extension` when it reloads (for example after "Allow in incognito" is switched on), unless developer mode is on. It also keeps an extension's errors only in developer mode. The probes switch it on through `chrome.developerPrivate` on `chrome://extensions`, which only Chrome's own pages can call.
- **The broken favicon.** A favicon that Chrome cannot decode leaves `tab.favIconUrl` empty and `_favicon` answering with the default icon. The test server's PNG is generated to be valid.
