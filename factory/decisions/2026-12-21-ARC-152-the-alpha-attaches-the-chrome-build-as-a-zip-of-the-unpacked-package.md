# 2026-12-21 · ARC-152 · The alpha attaches the Chrome build as a zip of the unpacked package

- Decided by: coding agent (ARC-152)
- Why: an alpha is for testing, and Chrome installs an unpublished extension only unpacked, with "Load unpacked" in developer mode, so the release carries the build folder as a plain zip (`zip -r -X` inside `.output/chrome-mv3`) that the tester unzips. It is built with the same `ARC_RELEASE` tag, so it has the alpha's name, numeric version and version name. The name ends in `-chrome.zip`, and the website keeps reading the `.xpi` only, so the install page does not change
- Instead of: `wxt zip -b chrome`, whose file name WXT sets and which also packs a sources zip for review; or a `.crx`, which needs a signing key of its own and which Chrome on Windows and macOS does not install from outside the Chrome Web Store
- Topics: chrome, releases
