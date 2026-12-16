/** @type {import('tailwindcss').Config} */
module.exports = {
  // The shared design system's tokens, exposed as ordinary utilities:
  // bg-bg, bg-surface, text-ink, text-muted, border-default, rounded-card,
  // bg-accent, text-accent-contrast, rounded-btn, text-ds-*.
  // Synced from iamkayleb/Workflows. Do not fork it: override a token in
  // src/index.css instead.
  presets: [require("./design-system/tailwind-preset.js")],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {},
  },
  plugins: [],
};
