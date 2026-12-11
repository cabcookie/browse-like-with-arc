import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// The unit tests. The Firefox tests (`*.firefox.test.ts`) need the built
// extension in a real Firefox and run with `pnpm test:firefox` instead; the
// Chrome tests (`*.chrome.test.ts`) need the Chrome build in Chromium and run
// with `pnpm test:chrome`.
// The sidebar's component tests (tests/sidebar/) compile its Svelte
// components and run each in a happy-dom page, which their files ask for with
// a `@vitest-environment happy-dom` comment; Svelte's browser build is the one
// that mounts components.
export default defineConfig({
  plugins: [svelte()],
  resolve: { conditions: ["browser"] },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["**/node_modules/**", "tests/**/*.firefox.test.ts", "tests/**/*.chrome.test.ts"],
    testTimeout: 60_000,
  },
});
