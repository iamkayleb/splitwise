import { defineConfig } from "@playwright/test";

/**
 * Browser acceptance specs only.
 *
 * Each spec proves an acceptance criterion about the interface and tags it in
 * its title, `test("[AC-2] ...")`; the UI acceptance lane in CI turns those tags
 * into a per-criterion table on the pull request. See docs/PRODUCT.md.
 *
 * Unit and logic tests do not belong here. They live next to the code as
 * `*.test.ts(x)` and run under Vitest, in milliseconds instead of a browser.
 *
 * No `projects` block on purpose: the shared CI lane passes `--browser=`, and a
 * projects list would override it.
 *
 * Locally, `pnpm build && pnpm start` in one terminal, `pnpm test:e2e` in
 * another. The CI lane does the same.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    trace: "off",
  },
});
