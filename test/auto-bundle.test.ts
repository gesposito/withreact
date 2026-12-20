// The deriver's browser bundle on this origin. The library hands a reader a
// script tag and a bookmarklet that load `/auto.js` from this site, so the
// bundle has to be copied out of the vendored package before the site is
// served, and it has to be the package's own file rather than a copy that can
// drift.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AUTO_SOURCE, AUTO_TARGET, syncAuto } from "../scripts/sync-auto";

// jsdom replaces the global URL, which node:url's fileURLToPath rejects; the module's own
// url is a string, so it converts cleanly.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const read = (...segments: string[]): string =>
  readFileSync(join(ROOT, ...segments), "utf8");

/** A directory with nothing installed in it, removed by the caller. */
const emptyRoot = (): string =>
  mkdtempSync(join(tmpdir(), "withreact-no-package-"));

describe("Requirement: The deriver bundle is served from this origin", () => {
  it("Scenario: The bundle is the package's own — the file the script tag and the bookmarklet ask for, byte for byte", () => {
    const bytes = syncAuto(ROOT);

    expect(bytes).toBeGreaterThan(0);
    expect(AUTO_TARGET).toBe(join("public", "auto.js"));
    expect(existsSync(join(ROOT, AUTO_TARGET))).toBe(true);
    expect(
      readFileSync(join(ROOT, AUTO_TARGET)).equals(
        readFileSync(join(ROOT, AUTO_SOURCE)),
      ),
    ).toBe(true);
  });

  it("Scenario: The bundle is the package's own — self-starting and under the size budget", () => {
    syncAuto(ROOT);
    const bundle = read(AUTO_TARGET);

    expect(bundle).toContain("rmc-auto-hud");
    expect(Buffer.byteLength(bundle)).toBeLessThan(64 * 1024);
  });

  it("Scenario: Copied before dev and build, kept out of the repository", () => {
    const scripts = JSON.parse(read("package.json")).scripts as Record<
      string,
      string
    >;

    expect(scripts.predev).toContain("bun run sync-auto");
    expect(scripts.prebuild).toContain("bun run sync-auto");
    expect(scripts["sync-auto"]).toBe("bun scripts/sync-auto.ts");
    expect(read(".gitignore")).toContain("/public/auto.js");
  });

  it("is listed in the README beside the other sync scripts", () => {
    expect(read("README.md")).toContain("bun run sync-auto");
  });

  it("Scenario: No package, no file — a directory without the package keeps what it had and reports zero bytes", () => {
    const bare = emptyRoot();
    const kept = emptyRoot();
    try {
      expect(existsSync(join(bare, AUTO_SOURCE))).toBe(false);
      expect(syncAuto(bare)).toBe(0);
      expect(existsSync(join(bare, AUTO_TARGET))).toBe(false);

      mkdirSync(join(kept, "public"));
      writeFileSync(join(kept, AUTO_TARGET), "left as it was");
      expect(syncAuto(kept)).toBe(0);
      expect(readFileSync(join(kept, AUTO_TARGET), "utf8")).toBe(
        "left as it was",
      );
    } finally {
      rmSync(bare, { recursive: true, force: true });
      rmSync(kept, { recursive: true, force: true });
    }
  });
});
