import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // Only the app is linted. The synced Workflows tooling under .github/,
    // scripts/ and tools/ is owned and tested upstream. .workflows-lib/ is a
    // checkout of Workflows that the agent runner places in the working tree.
    ignores: [
      ".workflows-lib/**",
      "dist/**",
      "coverage/**",
      "test-results/**",
      "playwright-report/**",
      ".github/**",
      "scripts/**",
      "tools/**",
      "design-system/**",
      "*.cjs",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ["public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ["e2e/**/*.ts", "tests/**/*.ts", "*.config.ts", "*.config.mts"],
    languageOptions: { globals: globals.node },
  },
);
