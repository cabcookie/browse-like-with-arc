import { defineConfig } from "vitest/config";

// The Chrome tests (ARC-139, docs/testing.md): each file starts its own
// Chrome in the new headless mode with an extension loaded. One file at a
// time, so the Chrome instances do not compete for the machine.
export default defineConfig({
  test: {
    include: ["tests/chrome/**/*.chrome.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
