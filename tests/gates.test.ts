import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
  engines: { node: string };
};

describe("pnpm gates", () => {
  const steps = pkg.scripts.gates?.split(" && ") ?? [];

  it("runs type check, lint, the repository checks, unit tests, the decision log check, the build, the Firefox tests and the Chrome tests, in that order", () => {
    expect(steps).toEqual([
      "pnpm typecheck",
      "pnpm lint",
      "pnpm repo:file-size",
      "pnpm repo:test-changes",
      "pnpm test",
      "node scripts/decisions.mjs --check",
      "pnpm build",
      "pnpm test:firefox",
      "pnpm test:chrome",
    ]);
  });

  it("stops at the first failing step: every step is joined by &&", () => {
    for (const step of steps) {
      expect(step).not.toMatch(/[;|&]/);
    }
  });

  it("type-checks the TypeScript and the Svelte components", () => {
    expect(pkg.scripts.typecheck).toMatch(/\btsc --noEmit\b/);
    expect(pkg.scripts.typecheck).toMatch(/\bsvelte-check\b/);
  });

  it("lints the whole repository", () => {
    expect(pkg.scripts.lint).toBe("eslint .");
  });

  it("runs Vitest and the node --test tests of scripts/", () => {
    expect(pkg.scripts.test).toBe(
      'vitest run && node --test "scripts/**/*.test.mjs"',
    );
  });

  it("checks the file size limit and the test changes with the scripts in scripts/", () => {
    expect(pkg.scripts["repo:file-size"]).toBe("node scripts/file-size.mjs");
    expect(pkg.scripts["repo:test-changes"]).toBe(
      "node scripts/test-changes.mjs",
    );
  });

  it("runs the Firefox tests on a fresh build, with their own Vitest config", () => {
    expect(pkg.scripts["test:firefox"]).toBe(
      "wxt build && vitest run --config vitest.firefox.config.ts",
    );
  });

  it("builds the extension with WXT", () => {
    expect(pkg.scripts.build).toBe("wxt build");
  });

  it("builds the Chrome package with WXT (ARC-138)", () => {
    expect(pkg.scripts["build:chrome"]).toBe("wxt build -b chrome");
  });

  it("runs the Chrome tests on a fresh Chrome build, with their own Vitest config", () => {
    expect(pkg.scripts["test:chrome"]).toBe(
      "pnpm build:chrome && vitest run --config vitest.chrome.config.ts",
    );
  });

  it("keeps Node 22 or newer", () => {
    expect(pkg.engines.node).toBe(">=22");
  });
});
