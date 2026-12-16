/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves this repo under /<repo-name>/, so the production build
// sets BASE_PATH. Everywhere else (dev, CI, the UI acceptance lane) the app
// lives at the root.
const base = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  preview: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true,
  },
  test: {
    // Logic tests run in plain Node. A component test opts into a browser-like
    // DOM with `// @vitest-environment jsdom` at the top of its file.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/main.tsx", "src/vite-env.d.ts"],
      reporter: ["text", "json-summary", "lcov"],
    },
  },
});
