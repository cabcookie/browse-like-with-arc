import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The Chrome Web Store workflow (ARC-164). Read as text, as alpha-workflow.test.ts
// reads alpha.yml: these lines are what GitHub runs.
const store = readFileSync(".github/workflows/chrome-store.yml", "utf8");

/** The step named `name`, as text. */
const step = (name: string) => {
  const start = store.search(new RegExp(`^ {6}- name: ${name}$`, "m"));
  expect(start, `step ${name}`).toBeGreaterThan(-1);
  const rest = store.slice(start + 1);
  const end = rest.search(/^ {6}- /m);
  return end === -1 ? rest : rest.slice(0, end);
};

const position = (name: string) => store.search(new RegExp(`^ {6}- name: ${name}$`, "m"));

describe("the Chrome Web Store workflow", () => {
  it("runs for a pushed stable tag vX.Y.Z and dry on every pull request, and may write releases", () => {
    expect(store).toMatch(
      /^on:\n {2}push:\n {4}tags: \["v\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+"\]\n {2}pull_request:\n\n/m,
    );
    expect(store).toMatch(/^permissions:\n {2}contents: write\n/m);
    expect(store).toMatch(/fetch-depth: 0/);
  });

  it("plans the pushed tag, or the stable package of package.json in a dry run", () => {
    const plan = step("Plan the store package");
    expect(plan).toMatch(/node scripts\/release\/store\.mjs --tag "\$TAG" >> "\$GITHUB_OUTPUT"/);
    expect(plan).toMatch(/node scripts\/release\/store\.mjs --dry-run >> "\$GITHUB_OUTPUT"/);
  });

  it("builds Chrome for the planned tag, checks the manifest and zips the build folder", () => {
    const build = step("Build for Chrome");
    expect(build).toMatch(/ARC_RELEASE: \$\{\{ steps\.plan\.outputs\.tag \}\}$/m);
    expect(build).toMatch(/run: pnpm build:chrome$/m);
    const check = step("Check the manifest");
    expect(check).toMatch(/VERSION: \$\{\{ steps\.plan\.outputs\.version \}\}$/m);
    expect(check).toMatch(
      /run: node scripts\/release\/store\.mjs --check \.output\/chrome-mv3\/manifest\.json --version "\$VERSION"$/m,
    );
    const pack = step("Package for Chrome");
    expect(pack).toMatch(/ARCHIVE: \$\{\{ steps\.plan\.outputs\.zip \}\}$/m);
    expect(pack).toMatch(/working-directory: \.output\/chrome-mv3$/m);
    expect(pack).toMatch(/run: zip -r -X "\.\.\/\.\.\/\$ARCHIVE" \.$/m);
    expect(position("Build for Chrome")).toBeGreaterThan(position("Plan the store package"));
    expect(position("Check the manifest")).toBeGreaterThan(position("Build for Chrome"));
    expect(position("Package for Chrome")).toBeGreaterThan(position("Check the manifest"));
  });

  it("finds the zip at the repository root, with the manifest at its root, in every run, dry runs included (ARC-172)", () => {
    const check = step("Check the package");
    expect(check).toMatch(/ARCHIVE: \$\{\{ steps\.plan\.outputs\.zip \}\}$/m);
    expect(check).toMatch(/run: unzip -l "\$ARCHIVE" manifest\.json$/m);
    expect(check).not.toMatch(/if:|working-directory:/);
    expect(position("Check the package")).toBeGreaterThan(position("Package for Chrome"));
    expect(position("Attach to the release")).toBeGreaterThan(position("Check the package"));
  });

  it("attaches the zip to the tag's release only for a pushed tag, as a draft when there is none yet", () => {
    const release = step("Attach to the release");
    expect(release).toMatch(/if: github\.event_name == 'push'$/m);
    expect(release).toMatch(/gh release upload "\$TAG" "\$ARCHIVE" --clobber/);
    expect(release).toMatch(/gh release create "\$TAG" "\$ARCHIVE" --verify-tag --draft --title "\$TAG"/);
    expect(position("Attach to the release")).toBeGreaterThan(position("Package for Chrome"));
  });

  it("never uploads to the Chrome Web Store and gets no secrets: the owner publishes (GENESIS.md)", () => {
    expect(store).not.toMatch(/secrets\./);
    expect(store).not.toMatch(/chromewebstore|googleapis/i);
  });

  it("does not build, sign or release Firefox", () => {
    expect(store).not.toMatch(/firefox-mv3|web-ext|sign\.mjs|\.xpi/);
    expect(store).not.toMatch(/run: pnpm build$/m);
  });

  it("names no variable ZIP or ZIPOPT, which zip reads as its own options (ARC-172)", () => {
    expect(store).not.toMatch(/^\s+(ZIP|ZIPOPT):/m);
  });

  it("passes values to the shell as variables, never as code", () => {
    expect(store).not.toMatch(/run: .*\$\{\{/);
  });
});
