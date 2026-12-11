import { defineConfig } from "vitest/config";

// The Chrome tests (ARC-138, docs/testing.md): each file starts its own
// headless Chromium with the Chrome build. One file at a time, so the
// Chromium instances do not compete for the machine.
export default defineConfig({
  test: {
    include: ["tests/chrome/**/*.chrome.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
