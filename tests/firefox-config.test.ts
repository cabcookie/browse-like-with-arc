import { describe, expect, it } from "vitest";
import unit from "../vitest.config";
import firefox from "../vitest.firefox.config";

// `pnpm test` runs the unit tests only; `pnpm test:firefox` runs the tests
// that need the built extension in Firefox (ARC-3), one file at a time.
describe("the Vitest configs", () => {
  it("keeps the Firefox tests out of the unit tests", () => {
    expect(unit.test?.include).toEqual(["tests/**/*.test.ts"]);
    expect(unit.test?.exclude).toContain("tests/**/*.firefox.test.ts");
  });

  it("runs only the Firefox tests in the Firefox config, one file at a time", () => {
    expect(firefox.test?.include).toEqual(["tests/firefox/**/*.firefox.test.ts"]);
    expect(firefox.test?.fileParallelism).toBe(false);
  });
});
