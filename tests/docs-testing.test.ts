import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// docs/testing.md (ARC-3) tells the next agent how to write a Firefox test.
describe("docs/testing.md", () => {
  const path = "docs/testing.md";

  it("exists", () => {
    expect(existsSync(path)).toBe(true);
  });

  it("names the command, the file pattern, the harness and the Firefox it uses", () => {
    const text = readFileSync(path, "utf8");
    expect(text).toContain("pnpm test:firefox");
    expect(text).toContain("*.firefox.test.ts");
    expect(text).toContain("tests/firefox/harness.ts");
    expect(text).toContain("FIREFOX");
  });

  it("shows the harness's calls in an example", () => {
    const text = readFileSync(path, "utf8");
    for (const call of ["startFirefox()", "openSidebarPage()", "sendToCore(", "openTab(", "evaluate"]) {
      expect(text).toContain(call);
    }
  });

  it("names the Chrome tests' command, file pattern, harness and Chromium (ARC-138)", () => {
    const text = readFileSync(path, "utf8");
    for (const part of ["pnpm test:chrome", "pnpm build:chrome", "*.chrome.test.ts", "tests/chrome/harness.ts", "startChrome()", "report()", "inWorker("]) {
      expect(text).toContain(part);
    }
  });
});
