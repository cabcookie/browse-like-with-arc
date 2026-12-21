# Releases

The extension ships in three channels (GENESIS.md, "Releases and website"). This page says how the alpha and the beta channel work, step by step, and how a stable tag builds the Chrome Web Store package; stable on addons.mozilla.org follows a later ticket.

## Channels

Each channel is its own add-on, with its own id (`scripts/release/channels.mjs`). A build gets a channel only when `ARC_RELEASE` names the tag it is for:

```sh
ARC_RELEASE=v0.1.0-alpha.4 pnpm build   # alpha: "Browse-like-with-Arc Alpha", version 0.1.0.4, version name 0.1.0-alpha.4
pnpm build                              # development: "Browse-like-with-Arc", no add-on id, the version in package.json
```

The beta carries an `update_url` to `updates/beta.json` on the website, and stable updates from addons.mozilla.org. The alpha carries none: it is unsigned, release Firefox does not install it, and it does not update on its own (ARC-66). Every build declares that it collects no data.

Firefox ignores `version_name`: its manifest schema has no such key (checked in Firefox 161), so `browser.management.getSelf()` reports no `versionName`, and about:addons shows only the numeric version, `0.1.0.1` for `v0.1.0-alpha.1`. The build still writes `version_name`, for the Chrome port and for the day Firefox reads it; `tests/firefox/release.firefox.test.ts` pins what Firefox reports today and fails when that changes.

So the stage shows in the add-on's name instead (ARC-27): an alpha build is "Browse-like-with-Arc Alpha", a beta build "Browse-like-with-Arc Beta", and stable and development builds keep "Browse-like-with-Arc". `scripts/release/channels.mjs` holds the name per channel, next to its id. Firefox shows that name in about:addons, in the toolbar's extension menu and as the sidebar's title (`sidebar_action.default_title`, which the build sets to the same name). The full version with its stage shows on the website and in the GitHub release.

`web-ext lint` passes every channel's build without errors. Two warnings are expected and need no fix:

- `UNSAFE_VAR_ASSIGNMENT`: an `innerHTML` assignment inside Svelte's runtime in the sidebar's bundle, not in our code; Svelte only assigns its own compiled templates there.
- `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`: `data_collection_permissions` needs a newer Firefox for Android than `strict_min_version` 140; the extension does not target Android.

## An unsigned alpha on every product change

The alpha is an unsigned build for testing (GENESIS.md, "Releases and website"). It never goes to addons.mozilla.org, so it never uses the signing budget, which stays for the beta. The Alpha workflow (`.github/workflows/alpha.yml`) runs on every push to `main`, and when started by hand:

1. `scripts/release/plan.mjs` compares `HEAD` with the last alpha tag. When nothing in `src/`, `public/` or `wxt.config.ts` changed, the run stops. Otherwise it names the next tag, `vX.Y.Z-alpha.N`, for the X.Y.Z in `package.json`.
2. The extension is built for that tag and linted with `web-ext lint --self-hosted`.
3. `web-ext build` packs the build, unsigned, as `browse-like-with-arc-X.Y.Z-alpha.N.xpi`. Then `pnpm build:chrome` builds the Chrome package for the same tag (version `X.Y.Z.N`, version name `X.Y.Z-alpha.N`), and `zip` packs it as `browse-like-with-arc-X.Y.Z-alpha.N-chrome.zip` (ARC-152). Chrome loads it unzipped, with "Load unpacked" on `chrome://extensions` in developer mode.
4. `scripts/release/notes.mjs` writes the notes from the change fragments added since the last alpha.
5. `gh release create` tags the commit and creates a prerelease with the unsigned `.xpi`, the Chrome zip and the notes. The website takes only the `.xpi` (`scripts/release/site.mjs`), so it shows Firefox only until the owner wants Chrome shown (GENESIS.md, "Releases and website").
6. The workflow starts the Pages workflow, which deploys the website again. `scripts/release/site.mjs` reads the GitHub releases and writes into a copy of `site/` the newest alpha and beta on the install page (their files under `downloads/`), their release notes, and the beta's update manifest. Nothing is committed back to `main`.

No step of the Alpha workflow gets the signing secrets, and `scripts/release/sign.mjs` refuses an alpha build. Release Firefox installs only signed add-ons, so the alpha installs only in Firefox Developer Edition or Nightly with `xpinstall.signatures.required` set to `false` in `about:config`, or as a temporary add-on in `about:debugging`, which Firefox removes when it restarts. It does not update on its own; the install page says so, and lists the beta first, as the version for everyday use.

To build and pack an alpha locally:

```sh
ARC_RELEASE=v0.1.0-alpha.1 pnpm build
pnpm exec web-ext build --source-dir .output/firefox-mv3 --artifacts-dir web-ext-artifacts --filename browse-like-with-arc-0.1.0-alpha.1.xpi
```

Once X.Y.Z is released as stable, the plan refuses further alphas of it: raise the version in `package.json`.

## A beta for a planned release

A beta is a planned release whose scope is met. pm proposes it, the owner approves it, and pm cuts and tags it (GENESIS.md). The examples use `0.2`; put in the X.Y of the release.

### 1. Cut the release branch

Check that `package.json` on `main` holds the release's plain X.Y.Z, here `0.2.0`, then cut `release/X.Y` from `main`:

```sh
git fetch origin main
git switch --create release/0.2 origin/main
git push --set-upstream origin release/0.2
```

Then raise the version in `package.json` on `main` to the next release, here `0.3.0`, in a PR of its own, so the alphas go on towards the next release while the beta waits. The alpha plan refuses a version that is released as stable, so `main` must not stay at `0.2.0` once `v0.2.0` exists.

### 2. Write the curated notes

The beta's notes are curated, not generated: an agent writes `release-notes/0.2.md` in a PR against `release/0.2`, and pm merges it. The file holds the notes of the whole X.Y release in Markdown (headings, lists and paragraphs), written for users; the change fragments under `changes/` are its raw material. Each beta of `0.2.x` publishes the file as it stands on the tagged commit, so a later beta updates the same file.

Without the file, or with an empty one, the Beta workflow stops with: `release-notes/0.2.md is missing or empty on release/0.2: write the curated beta notes there`.

### 3. Tag the beta

On the release branch, ask for the next tag and push it:

```sh
git fetch origin release/0.2 --tags
git switch release/0.2 && git pull
node scripts/release/beta.mjs --next     # prints v0.2.0-beta.1
git tag v0.2.0-beta.1
git push origin v0.2.0-beta.1
```

Pushing the tag starts the Beta workflow (`.github/workflows/beta.yml`):

1. `scripts/release/beta.mjs --tag` checks the tag and stops the run, saying why, when the tag is not on `release/0.2`, names another X.Y.Z than `package.json`, skips a number or repeats one, follows a stable `v0.2.0`, or the notes are missing.
2. The extension is built for the tag, as "Browse-like-with-Arc Beta" with the add-on id `browse-like-with-arc-beta@cabcookie.github.io` and version `0.2.0.1`, and linted with `web-ext lint --self-hosted`.
3. `scripts/release/sign.mjs` signs the build through addons.mozilla.org's unlisted channel, with the secrets `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` (factory/CONFIG.md). It is the only workflow that signs.
4. `gh release create` makes a prerelease of the tag with the signed `.xpi` and `release-notes/0.2.md` as its notes.

The Pages workflow then deploys the website again: the beta appears first on the install page, in the release notes, and in `updates/beta.json`, from which Firefox updates installed betas on its own. The beta has its own add-on id and its own update manifest, so a beta never updates into another channel.

When the workflow stops before the release for any other reason than a throttle, nothing was published. Fix the cause on `release/0.2`, delete the tag and push it again on the fixed commit:

```sh
git push origin :refs/tags/v0.2.0-beta.1
git tag --force v0.2.0-beta.1 origin/release/0.2
git push origin v0.2.0-beta.1
```

### 4. Fix a beta

A fix lands on `main` first, as every change does: its own ticket, test and change fragment. Then it is brought onto the release branch in a PR against `release/0.2`:

```sh
git fetch origin release/0.2 main
git switch --create fix/ARC-123-on-0.2 origin/release/0.2
git cherry-pick -x <commit of the fix on main>
```

The same PR updates `release-notes/0.2.md` for the fix. Once pm merges it, pm tags the next beta, `v0.2.0-beta.2`, as in step 3.

### 5. Re-run a throttled beta

When addons.mozilla.org throttles the beta's signing, the Sign step fails with the wait and the time the throttle lifts (the signing budget, below), for example `sign: addons.mozilla.org throttled the signing; it accepts the next submission in 16 h 59 min, at 2026-12-01 11:08 UTC. Nothing was published; re-run the failed job after that time (docs/releases.md).` Nothing was published and the tag is right, so do not delete or move it: once that time has passed, re-run the failed job, in the run's page on GitHub ("Re-run jobs", "Re-run failed jobs") or with:

```sh
gh run rerun <run id> --failed
```

### The signing budget

addons.mozilla.org limits how often one API key may submit an add-on version for signing: 3 a minute, 10 an hour and 24 submissions a day, counted over the last 24 hours ([`throttling.py` in addons-server](https://github.com/mozilla/addons-server/blob/master/src/olympia/api/throttling.py), the `addon_submission_throttles`; the file upload before each submission has its own limits of 6 a minute, 20 an hour and 48 a day). addons.mozilla.org's API documentation names no numbers; it only answers a submission over a limit with `Request was throttled. Expected available in N seconds.` On 2026-11-30, when every alpha was still signed, 24 alphas between 11:00 and 17:30 UTC used up the day, and the first beta at 18:08 had to wait 61124 seconds.

Since then only betas are signed, and pm tags at most three betas a day (GENESIS.md), so the 24 submissions a day cover the betas, their fixes and every re-run with room to spare. A re-run of a failed job is not a new beta: it signs the same tag again and does not count as one of the three.

### The dry run on pull requests

The Beta workflow also runs on every pull request, without signing: it plans the next beta of `package.json`, builds and lints it, and prints the command `sign.mjs` would run. The secrets appear only in the Sign step, which runs only for a pushed tag, and `web-ext` reads them from the environment, so no step prints them. A Beta dry run never deploys the website. To run the dry run locally:

```sh
ARC_RELEASE=$(node scripts/release/beta.mjs --next) pnpm build
pnpm exec web-ext lint --self-hosted --source-dir .output/firefox-mv3
node scripts/release/sign.mjs --dry-run --source-dir .output/firefox-mv3 --artifacts-dir web-ext-artifacts
```

## The Chrome Web Store package

The Chrome port's stable channel is the Chrome Web Store (GENESIS.md, "Releases and website"). Publishing there and the listing text are the owner's (GENESIS.md, "Reserved for the owner"), so no workflow uploads to the store and none gets a store secret: the release scripts only build the package the owner uploads (ARC-164).

When pm pushes a stable tag `vX.Y.Z` that the owner approved, on `release/X.Y`, the Chrome Web Store workflow (`.github/workflows/chrome-store.yml`) runs:

1. `scripts/release/store.mjs --tag` checks the tag and stops the run, saying why, when it is no stable tag, is not on `release/X.Y`, or names another X.Y.Z than `package.json`.
2. `pnpm build:chrome` builds Chrome for the tag: "Browse-like-with-Arc", version `X.Y.Z`, no version name.
3. `scripts/release/store.mjs --check` stops the run unless the manifest has that name and version and none of `version_name`, `update_url`, `key` or `browser_specific_settings`.
4. `zip` packs the build folder as `browse-like-with-arc-X.Y.Z-chrome.zip`, with `manifest.json` at its root, as the store takes it.
5. The zip is attached to the tag's GitHub release. When the tag has no release yet, the workflow creates a draft release with the zip; the owner writes the stable notes and publishes it. The website reads no draft (`scripts/release/site.mjs`).

The workflow does not build, sign or release Firefox. A stable tag also ends the alphas and betas of X.Y.Z (above), so `package.json` on `main` must already name the next release.

On every pull request the workflow runs dry for the X.Y.Z in `package.json` and attaches nothing. To build and check the package locally:

```sh
ARC_RELEASE=v0.3.0 pnpm build:chrome
node scripts/release/store.mjs --check .output/chrome-mv3/manifest.json --version 0.3.0
(cd .output/chrome-mv3 && zip -r -X ../../browse-like-with-arc-0.3.0-chrome.zip .)
```

### Uploading to the store (the owner)

1. Download `browse-like-with-arc-X.Y.Z-chrome.zip` from the tag's GitHub release.
2. In the Chrome Web Store Developer Console, choose the item (for the first release, "New item") and upload the zip as a new package. The store refuses a version that is not higher than the last one it took.
3. Fill in or check the store listing, the privacy practices (single purpose, each permission's justification, the data-use answers) and the privacy policy URL, then submit the item for review.

The store keeps the extension id it assigns on the first upload; every later version is uploaded to the same item.
