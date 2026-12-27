import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * GitHub Pages serves Fairshare from /splitwise/, not the root. An absolute
 * `/sw.js` or `/manifest.webmanifest` would 404 there and the app would neither
 * install nor open offline, while every root-served e2e test stayed green.
 *
 * This runs the real Pages build, `BASE_PATH=/splitwise/ vite build`, in a
 * child process so Vitest's own NODE_ENV cannot turn it into a non-production
 * build, and reads what it wrote.
 */

const BASE = "/splitwise/";
const root = path.resolve(__dirname, "..");
let outDir = "";

beforeAll(() => {
  outDir = mkdtempSync(path.join(tmpdir(), "fairshare-pages-"));
  const env: NodeJS.ProcessEnv = { ...process.env, BASE_PATH: BASE };
  delete env.NODE_ENV;
  execFileSync(
    process.execPath,
    [
      path.join(root, "node_modules/vite/bin/vite.js"),
      "build",
      "--outDir",
      outDir,
      "--emptyOutDir",
      "--logLevel",
      "error",
    ],
    { cwd: root, env, stdio: "pipe" },
  );
}, 120_000);

afterAll(() => {
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

const read = (file: string) => readFileSync(path.join(outDir, file), "utf8");

describe("[AC-3] the Pages build keeps the manifest and service worker under /splitwise/", () => {
  it("[AC-3] index.html links the manifest under the sub-path", () => {
    expect(read("index.html")).toContain(`<link rel="manifest" href="${BASE}manifest.webmanifest"`);
  });

  it("[AC-3] the script index.html loads registers the service worker under the sub-path", () => {
    const html = read("index.html");
    const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1] ?? "");
    expect(scripts.length).toBeGreaterThan(0);
    for (const src of scripts) expect(src.startsWith(BASE)).toBe(true);

    const bundles = scripts.map((src) => read(src.slice(BASE.length))).join("\n");
    const workers = [...bundles.matchAll(/["'`]([^"'`\s]*sw\.js)["'`]/g)].map((m) => m[1]);
    expect(workers).toEqual([`${BASE}sw.js`]);
  });

  it("[AC-3] the manifest's start_url and scope are relative", () => {
    const manifest = JSON.parse(read("manifest.webmanifest")) as Record<string, unknown>;
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
  });

  it("[AC-3] the service worker and icon are copied next to index.html", () => {
    const files = readdirSync(outDir);
    expect(files).toEqual(expect.arrayContaining(["sw.js", "icon.svg", "manifest.webmanifest"]));
  });
});
