// Tests of the Chrome Web Store plan (ARC-164): a stable tag vX.Y.Z becomes a
// store package only when it sits on release/X.Y and matches package.json,
// and the built manifest is the stable one the store takes.
import assert from "node:assert/strict";
import { test } from "node:test";

import { NAME } from "./channels.mjs";
import { checkStoreManifest, planStore, planStoreDryRun } from "./store.mjs";

const valid = { tag: "v0.3.0", base: "0.3.0", branches: ["origin/release/0.3"] };

test("a stable tag on its release branch names the store package", () => {
  assert.deepEqual(planStore(valid), {
    tag: "v0.3.0",
    version: "0.3.0",
    zip: "browse-like-with-arc-0.3.0-chrome.zip",
  });
  assert.equal(planStore({ ...valid, branches: ["main", "release/0.3"] }).tag, "v0.3.0");
});

test("an alpha or beta tag, or no tag, is no store package", () => {
  for (const tag of ["v0.3.0-alpha.4", "v0.3.0-beta.1", "0.3.0", "v0.3"]) {
    assert.throws(() => planStore({ ...valid, tag }), /no stable tag such as v0\.3\.0/);
  }
});

test("the tag must be on release/X.Y", () => {
  assert.throws(
    () => planStore({ ...valid, branches: ["main", "origin/release/0.2"] }),
    /v0\.3\.0 must be on the branch release\/0\.3/,
  );
});

test("the tag must name the X.Y.Z in package.json", () => {
  assert.throws(
    () => planStore({ ...valid, base: "0.3.1" }),
    /v0\.3\.0 is for 0\.3\.0, but package\.json on the tagged commit says 0\.3\.1/,
  );
});

test("a pull request's dry run plans the stable package of package.json", () => {
  assert.deepEqual(planStoreDryRun({ base: "0.3.0" }), {
    tag: "v0.3.0",
    version: "0.3.0",
    zip: "browse-like-with-arc-0.3.0-chrome.zip",
  });
});

const manifest = { manifest_version: 3, name: NAME, version: "0.3.0", action: { default_title: NAME } };

test("the stable manifest has the plain name and version and nothing the store refuses", () => {
  assert.doesNotThrow(() => checkStoreManifest(manifest, "0.3.0"));
  assert.throws(() => checkStoreManifest({ ...manifest, name: `${NAME} Alpha` }, "0.3.0"), /name/);
  assert.throws(() => checkStoreManifest({ ...manifest, version: "0.3.0.4" }, "0.3.0"), /version/);
  assert.throws(
    () => checkStoreManifest({ ...manifest, version_name: "0.3.0-alpha.4" }, "0.3.0"),
    /version_name/,
  );
  assert.throws(() => checkStoreManifest({ ...manifest, update_url: "https://x" }, "0.3.0"), /update_url/);
  assert.throws(() => checkStoreManifest({ ...manifest, key: "abc" }, "0.3.0"), /key/);
  assert.throws(
    () => checkStoreManifest({ ...manifest, browser_specific_settings: {} }, "0.3.0"),
    /browser_specific_settings/,
  );
  assert.throws(() => checkStoreManifest({ ...manifest, manifest_version: 2 }, "0.3.0"), /Manifest V3/);
});
