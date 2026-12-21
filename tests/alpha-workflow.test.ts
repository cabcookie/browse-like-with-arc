import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The Alpha workflow and the website's release pages (ARC-8, ARC-66). Read as text,
// as ci.test.ts reads ci.yml: these lines are what GitHub runs.
const alpha = readFileSync(".github/workflows/alpha.yml", "utf8");
const pages = readFileSync(".github/workflows/pages.yml", "utf8");

/** The `run:` line of the step named `name`, and the step's text. */
const step = (workflow: string, name: string) => {
  const start = workflow.search(new RegExp(`^ {6}- name: ${name}$`, "m"));
  expect(start, `step ${name}`).toBeGreaterThan(-1);
  const rest = workflow.slice(start + 1);
  const end = rest.search(/^ {6}- /m);
  return end === -1 ? rest : rest.slice(0, end);
};

const position = (workflow: string, name: string) =>
  workflow.search(new RegExp(`^ {6}- name: ${name}$`, "m"));

describe("the Alpha workflow", () => {
  it("runs on every push to main and when started by hand, one run at a time, and may write tags and releases", () => {
    expect(alpha).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/m);
    expect(alpha).not.toMatch(/schedule:|cron:/);
    expect(alpha).toMatch(/^permissions:\n {2}contents: write\n {2}actions: write\n/m);
    expect(alpha).toMatch(/^concurrency:\n {2}group: alpha\n {2}cancel-in-progress: false\n/m);
    expect(alpha).toMatch(/fetch-depth: 0/);
  });

  it("plans first, and does the rest only for an alpha", () => {
    expect(step(alpha, "Plan the alpha")).toMatch(/run: node scripts\/release\/plan\.mjs >> "\$GITHUB_OUTPUT"$/m);
    for (const name of [
      "Install dependencies",
      "Build",
      "Lint",
      "Package",
      "Build for Chrome",
      "Package for Chrome",
      "Release notes",
      "Release",
      "Website",
    ]) {
      expect(step(alpha, name)).toMatch(/if: steps\.plan\.outputs\.release == 'true'$/m);
      expect(position(alpha, name)).toBeGreaterThan(position(alpha, "Plan the alpha"));
    }
  });

  it("builds for the planned tag and lints the build as a self-hosted add-on", () => {
    const build = step(alpha, "Build");
    expect(build).toMatch(/ARC_RELEASE: \$\{\{ steps\.plan\.outputs\.tag \}\}$/m);
    expect(build).toMatch(/run: pnpm build$/m);
    expect(step(alpha, "Lint")).toMatch(
      /run: pnpm exec web-ext lint --self-hosted --source-dir \.output\/firefox-mv3$/m,
    );
  });

  it("packs the unsigned build as browse-like-with-arc-X.Y.Z-alpha.N.xpi, after the lint", () => {
    const pack = step(alpha, "Package");
    expect(pack).toMatch(/VERSION_NAME: \$\{\{ steps\.plan\.outputs\.version-name \}\}$/m);
    expect(pack).toMatch(
      /run: pnpm exec web-ext build --source-dir \.output\/firefox-mv3 --artifacts-dir web-ext-artifacts --filename "browse-like-with-arc-\$VERSION_NAME\.xpi"$/m,
    );
    expect(position(alpha, "Package")).toBeGreaterThan(position(alpha, "Lint"));
  });

  it("builds the Chrome package for the same tag and zips it as browse-like-with-arc-X.Y.Z-alpha.N-chrome.zip (ARC-152)", () => {
    const build = step(alpha, "Build for Chrome");
    expect(build).toMatch(/ARC_RELEASE: \$\{\{ steps\.plan\.outputs\.tag \}\}$/m);
    expect(build).toMatch(/run: pnpm build:chrome$/m);
    const pack = step(alpha, "Package for Chrome");
    expect(pack).toMatch(/VERSION_NAME: \$\{\{ steps\.plan\.outputs\.version-name \}\}$/m);
    expect(pack).toMatch(/working-directory: \.output\/chrome-mv3$/m);
    expect(pack).toMatch(/run: zip -r -X "\.\.\/\.\.\/web-ext-artifacts\/browse-like-with-arc-\$VERSION_NAME-chrome\.zip" \.$/m);
    expect(position(alpha, "Build for Chrome")).toBeGreaterThan(position(alpha, "Package"));
    expect(position(alpha, "Package for Chrome")).toBeGreaterThan(position(alpha, "Build for Chrome"));
  });

  it("never signs: no step calls addons.mozilla.org or gets the signing secrets", () => {
    expect(alpha).not.toMatch(/secrets\./);
    expect(alpha).not.toMatch(/WEB_EXT_API_(KEY|SECRET)/);
    expect(alpha).not.toMatch(/sign\.mjs|web-ext sign/);
    expect(alpha).not.toMatch(/amo-throttle|actions\/cache/);
  });

  it("tags the pushed commit and creates a prerelease with the unsigned file, the Chrome zip and the notes", () => {
    expect(step(alpha, "Release notes")).toMatch(/run: node scripts\/release\/notes\.mjs > notes\.md$/m);
    const release = step(alpha, "Release");
    expect(release).toMatch(/TAG: \$\{\{ steps\.plan\.outputs\.tag \}\}$/m);
    expect(release).toMatch(/GH_TOKEN: \$\{\{ github\.token \}\}$/m);
    expect(release).toMatch(
      /run: gh release create "\$TAG" web-ext-artifacts\/\*\.xpi web-ext-artifacts\/\*-chrome\.zip --target "\$GITHUB_SHA" --title "\$TAG" --notes-file notes\.md --prerelease$/m,
    );
    expect(position(alpha, "Release")).toBeGreaterThan(position(alpha, "Package for Chrome"));
  });

  it("deploys the website after a new alpha, and only then", () => {
    const website = step(alpha, "Website");
    expect(website).toMatch(/GH_TOKEN: \$\{\{ github\.token \}\}$/m);
    expect(website).toMatch(/run: gh workflow run pages\.yml --ref main$/m);
    expect(position(alpha, "Website")).toBeGreaterThan(position(alpha, "Release"));
    expect(pages).toMatch(/^ {2}workflow_run:\n {4}workflows: \[Beta\]\n/m);
  });

  it("passes values to the shell as variables, never as code", () => {
    expect(alpha).not.toMatch(/run: .*\$\{\{/);
  });
});

describe("the Pages workflow's release pages", () => {
  it("writes the release pages from the GitHub releases and publishes the result", () => {
    expect(step(pages, "Fetch the releases")).toMatch(
      /run: gh api --paginate --slurp "repos\/\$GITHUB_REPOSITORY\/releases\?per_page=100" > releases\.json$/m,
    );
    expect(step(pages, "Write the release pages")).toMatch(
      /run: node scripts\/release\/site\.mjs --releases releases\.json --out _site$/m,
    );
    expect(pages).toMatch(/uses: actions\/upload-pages-artifact@.*\n\s+with:\n\s+path: _site\n/);
    expect(position(pages, "Write the release pages")).toBeGreaterThan(
      position(pages, "Fetch the releases"),
    );
  });

  it("passes values to the shell as variables, never as code", () => {
    expect(pages).not.toMatch(/run: .*\$\{\{/);
  });
});
