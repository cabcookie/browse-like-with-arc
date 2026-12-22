import { defineConfig } from "vitest/config";

// The Chrome Web Store's screenshots (ARC-166): `pnpm store:screenshots`
// runs tests/store/screenshots.store.ts in a headed Chrome under Xvfb at
// 1280 × 800. It is no test: no gate and no CI job runs it.
export default defineConfig({
  test: {
    include: ["tests/store/**/*.store.ts"],
    fileParallelism: false,
  },
});
