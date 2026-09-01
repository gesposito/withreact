// The deriver's browser bundle on this origin. The library hands a reader a
// script tag and a bookmarklet that load `/auto.js` from this site, so the
// bundle has to be copied out of the vendored package before the site is
// served, and it has to be the package's own file rather than a copy that can
// drift.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUTO_SOURCE, AUTO_TARGET, syncAuto } from "../scripts/sync-auto";

// jsdom replaces the global URL, which node:url's fileURLToPath rejects; the module's own
// url is a string, so it converts cleanly.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const read = (...segments: string[]): string => readFileSync(join(ROOT, ...segments), "utf8");

describe("Requirement: The deriver bundle is served from this origin", () => {
  it("copies the vendored bundle to the file the script tag and the bookmarklet ask for", () => {
    const bytes = syncAuto(ROOT);

    expect(bytes).toBeGreaterThan(0);
    expect(AUTO_TARGET).toBe(join("public", "auto.js"));
    expect(existsSync(join(ROOT, AUTO_TARGET))).toBe(true);
    expect(statSync(join(ROOT, AUTO_TARGET)).size).toBe(statSync(join(ROOT, AUTO_SOURCE)).size);
  });

  it("copies the bundle the vendored package ships, self-starting and under the size budget", () => {
    syncAuto(ROOT);
    const bundle = read(AUTO_TARGET);

    expect(bundle).toContain("rmc-auto-hud");
    expect(Buffer.byteLength(bundle)).toBeLessThan(64 * 1024);
  });

  it("copies it before every dev run and every build, and keeps it out of the repository", () => {
    const scripts = JSON.parse(read("package.json")).scripts as Record<string, string>;

    expect(scripts.predev).toContain("bun run sync-auto");
    expect(scripts.prebuild).toContain("bun run sync-auto");
    expect(scripts["sync-auto"]).toBe("bun scripts/sync-auto.ts");
    expect(read(".gitignore")).toContain("/public/auto.js");
  });

  it("is listed in the README beside the other sync scripts", () => {
    expect(read("README.md")).toContain("bun run sync-auto");
  });

  it("leaves the site alone when the package is not installed", () => {
    expect(syncAuto(join(ROOT, "test", "fixtures", "no-package-here"))).toBe(0);
  });
});
