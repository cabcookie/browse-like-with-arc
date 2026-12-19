import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import unit from "../vitest.config";

// The Chrome test harness (ARC-139, docs/design/chrome.md "Build and tests"):
// `pnpm test:chrome` runs tests/chrome/ in Chrome's new headless mode with
// Playwright, CI runs it in a job of its own, and docs/testing.md says how.
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};
const ci = readFileSync(".github/workflows/ci.yml", "utf8");

/** The text of one CI job: from `  <name>:` to the next job or the end. */
const job = (name: string) => {
  const start = ci.search(new RegExp(`^  ${name}:\\n`, "m"));
  expect(start, `job ${name}`).toBeGreaterThan(-1);
  const rest = ci.slice(start + 1);
  const end = rest.search(/^ {2}[\w-]+:\n/m);
  return end === -1 ? rest : rest.slice(0, end);
};

describe("the Chrome tests (ARC-139)", () => {
  it("have Playwright as a pinned dev dependency", () => {
    expect(pkg.devDependencies.playwright).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("run with pnpm test:chrome on a fresh Chrome build (ARC-138) and a Vitest config of their own, one file at a time", async () => {
    expect(pkg.scripts["build:chrome"]).toBe("wxt build -b chrome");
    expect(pkg.scripts["test:chrome"]).toBe("pnpm build:chrome && vitest run --config vitest.chrome.config.ts");
    const { default: chrome } = await import("../vitest.chrome.config");
    expect(chrome.test?.include).toEqual(["tests/chrome/**/*.chrome.test.ts"]);
    expect(chrome.test?.fileParallelism).toBe(false);
  });

  it("stay out of the unit tests", () => {
    expect(unit.test?.exclude).toContain("tests/**/*.chrome.test.ts");
  });

  it("run in CI in a job of their own, under Xvfb, with Playwright's Chromium cached", () => {
    const chrome = job("chrome");
    expect(chrome).toMatch(/pnpm install --frozen-lockfile/);
    expect(chrome).toMatch(/uses: actions\/cache@/);
    expect(chrome).toMatch(/path: ~\/\.cache\/ms-playwright$/m);
    expect(chrome).toMatch(/run: pnpm exec playwright install --with-deps chromium$/m);
    expect(chrome).toMatch(/run: xvfb-run -a pnpm test:chrome$/m);
  });

  // docs/design/chrome.md, "Build and tests": pnpm gates builds and tests
  // both browsers, so no PR breaks either (ARC-138).
  it("run in the CI gates job too, which installs Playwright's Chromium for them", () => {
    const gates = job("gates");
    expect(gates).toMatch(/path: ~\/\.cache\/ms-playwright$/m);
    expect(gates).toMatch(/run: pnpm exec playwright install --with-deps chromium$/m);
    expect(gates.indexOf("playwright install")).toBeLessThan(gates.indexOf("run: pnpm gates"));
  });

  it("are described in docs/testing.md: the command, the harness and where the headed tests run", () => {
    expect(existsSync("docs/testing.md")).toBe(true);
    const text = readFileSync("docs/testing.md", "utf8");
    expect(text).toContain("pnpm test:chrome");
    expect(text).toContain("tests/chrome/harness.ts");
    expect(text).toContain("*.chrome.test.ts");
    expect(text).toContain("startChrome(");
    expect(text).toContain("Xvfb");
  });
});
