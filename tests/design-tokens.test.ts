import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The design system must be enforceable, not advisory.
 *
 * `docs/PRODUCT.md` says this app is dark, one mode, built only from design
 * tokens. A rule with no check that can fail is not a rule; this is the check.
 *
 * Unlike iamkayleb/bukay, which carries a per-folder debt budget, this app
 * starts clean, so the budget is zero everywhere and stays zero.
 */

const PALETTE = [
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
  "white",
  "black",
].join("|");

const PREFIXES = [
  "text",
  "bg",
  "border",
  "ring",
  "divide",
  "from",
  "via",
  "to",
  "outline",
  "shadow",
  "accent",
  "caret",
  "decoration",
  "fill",
  "stroke",
  "placeholder",
].join("|");

/** A raw Tailwind palette class such as `bg-slate-900` or `text-white`. */
const RAW_PALETTE = new RegExp(
  `\\b(?:${PREFIXES})-(?:${PALETTE})(?:-\\d{2,3})?(?:\\/\\d{1,3})?\\b`,
  "g",
);

/** An arbitrary colour value such as `bg-[#020617]` or `text-[rgb(0,0,0)]`. */
const ARBITRARY_COLOUR = new RegExp(`\\b(?:${PREFIXES})-\\[(?:#|rgb|hsl)`, "g");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(child));
    else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(child);
    }
  }
  return out;
}

/**
 * Block comments are stripped first, so explaining a rule ("we used to write
 * text-white here") never counts as breaking it.
 */
function stripBlockComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

describe("design tokens", () => {
  const files = [...sourceFiles(path.resolve("src")), path.resolve("index.html")];

  it("finds the source files it is meant to guard", () => {
    // A guard that scans nothing passes forever.
    expect(files.some((f) => f.endsWith("App.tsx"))).toBe(true);
  });

  it.each(files.map((f) => [path.relative(process.cwd(), f), f]))(
    "%s uses design tokens, not raw colours",
    (_label, file) => {
      const source = stripBlockComments(readFileSync(file, "utf8"));
      const found = [
        ...(source.match(RAW_PALETTE) ?? []),
        ...(source.match(ARBITRARY_COLOUR) ?? []),
      ];
      expect(
        found,
        `Use design tokens (bg-bg, bg-surface, text-ink, text-muted, border-default, ` +
          `bg-accent, text-accent-contrast, ...) instead. See docs/PRODUCT.md.`,
      ).toEqual([]);
    },
  );

  it("would catch a raw palette class", () => {
    // Proves the pattern works, so a broken regex cannot pass silently.
    expect("x bg-slate-900 text-white/80 y".match(RAW_PALETTE)).toEqual([
      "bg-slate-900",
      "text-white/80",
    ]);
    expect('className="bg-[#020617]"'.match(ARBITRARY_COLOUR)).toEqual(["bg-[#"]);
    expect("bg-surface text-ink border-default".match(RAW_PALETTE)).toBeNull();
  });
});
