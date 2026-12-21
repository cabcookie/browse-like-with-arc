#!/usr/bin/env node
// The Chrome Web Store plan (ARC-164, GENESIS.md "Releases and website"),
// run by the Chrome Web Store workflow when pm pushes a stable tag vX.Y.Z
// the owner approved. The tag becomes a store package only when it sits on
// the branch release/X.Y and names the X.Y.Z in package.json; otherwise the
// run stops and says why. The workflow builds Chrome for the tag, checks the
// manifest with --check and zips it; the owner uploads the zip to the store
// by hand. Prints GitHub output lines: tag, version and zip.
//
// node scripts/release/store.mjs --tag <tag>                           plan the pushed tag
// node scripts/release/store.mjs --dry-run                             plan the stable package of package.json
// node scripts/release/store.mjs --check <manifest> --version <X.Y.Z>  check a built manifest

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { git } from "../git-base.mjs";
import { releaseBranch } from "./beta.mjs";
import { NAME } from "./channels.mjs";
import { parseTag } from "./version.mjs";

const result = (release) => ({
  tag: release.tag,
  version: release.version,
  zip: `browse-like-with-arc-${release.version}-chrome.zip`,
});

/**
 * The store package that the pushed `tag` makes, given the X.Y.Z in
 * package.json (`base`) and the `branches` that contain the tagged commit;
 * throws an Error that says what is wrong.
 */
export const planStore = ({ tag, base, branches }) => {
  const release = parseTag(tag);
  if (release?.channel !== "stable") {
    throw new Error(`"${tag}" is no stable tag such as v0.3.0`);
  }
  const branch = releaseBranch(release.base);
  if (!branches.some((name) => name === branch || name === `origin/${branch}`)) {
    throw new Error(`${tag} must be on the branch ${branch} (docs/releases.md)`);
  }
  if (release.base !== base) {
    throw new Error(`${tag} is for ${release.base}, but package.json on the tagged commit says ${base}`);
  }
  return result(release);
};

/** The package a pull request's dry run builds: the stable package of `base`. */
export const planStoreDryRun = ({ base }) => result(parseTag(`v${base}`));

/**
 * Throws unless `manifest` is the stable Chrome manifest of `version`: the
 * plain name, the plain X.Y.Z, and no key the store refuses or that belongs
 * to another channel or browser.
 */
export const checkStoreManifest = (manifest, version) => {
  if (manifest.manifest_version !== 3) throw new Error("the store takes only Manifest V3");
  if (manifest.name !== NAME) throw new Error(`the name is "${manifest.name}", not "${NAME}"`);
  if (manifest.version !== version) throw new Error(`the version is ${manifest.version}, not ${version}`);
  for (const key of ["version_name", "update_url", "key", "browser_specific_settings"]) {
    if (key in manifest) throw new Error(`the manifest has ${key}, which a store package must not have`);
  }
};

const lines = (output) => output.split("\n").filter(Boolean);

const output = (plan) =>
  Object.entries(plan)
    .map(([key, value]) => `${key}=${value}\n`)
    .join("");

const main = () => {
  const { values } = parseArgs({
    options: {
      tag: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      check: { type: "string" },
      version: { type: "string" },
    },
  });
  try {
    if (values.check) {
      checkStoreManifest(JSON.parse(readFileSync(values.check, "utf8")), values.version);
      console.error(`store: ${values.check} is the stable manifest of ${values.version}`);
      return;
    }
    const { version: base } = JSON.parse(readFileSync("package.json", "utf8"));
    if (values["dry-run"]) {
      const plan = planStoreDryRun({ base });
      process.stdout.write(output(plan));
      console.error(`store: dry run of ${plan.tag}`);
      return;
    }
    if (!values.tag) {
      console.error("usage: store.mjs --tag <tag> | --dry-run | --check <manifest> --version <X.Y.Z>");
      process.exit(1);
    }
    const branches = lines(git(["branch", "--all", "--format=%(refname:short)", "--contains", "HEAD"]));
    const plan = planStore({ tag: values.tag, base, branches });
    process.stdout.write(output(plan));
    console.error(`store: ${plan.tag} as ${plan.zip}`);
  } catch (error) {
    console.error(`store: ${error.message}`);
    process.exit(1);
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
