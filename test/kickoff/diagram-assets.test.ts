// The Diagram pane's fonts. The editor asks for each font file relative to the
// asset path the pane sets, and falls back to a public CDN when that lookup
// fails, so the site has to hold the files itself and the path has to name this
// origin. The copy step and the wiring that runs it are what this proves; the
// driver run in a real browser proves that no request leaves the origin.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ASSET_PATH, FONTS_ROUTE } from "@/kickoff/surfaces/diagram/assets";
import {
  FONTS_SOURCE,
  FONTS_TARGET,
  filesUnder,
  syncExcalidrawAssets,
} from "../../scripts/sync-excalidraw-assets";

// jsdom replaces the global URL, which node:url's fileURLToPath rejects; the module's own
// url is a string, so it converts cleanly.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const read = (...segments: string[]): string =>
  readFileSync(join(ROOT, ...segments), "utf8");

describe("Requirement: Assets are served from this origin", () => {
  it("Scenario: No third-party font request — the pane's asset path is a route on this site, not a host", () => {
    expect(ASSET_PATH.startsWith("/")).toBe(true);
    expect(ASSET_PATH.startsWith("//")).toBe(false);
    expect(ASSET_PATH).not.toMatch(/^[a-z]+:/);
    expect(FONTS_ROUTE).toBe(`${ASSET_PATH}fonts/`);
    expect(read("src/kickoff/surfaces/diagram/DiagramView.tsx")).toContain(
      "window.EXCALIDRAW_ASSET_PATH = ASSET_PATH",
    );
  });

  it("copies the editor's own fonts under public/, on the route the pane asks for", () => {
    const copied = syncExcalidrawAssets(ROOT);

    expect(copied).toBeGreaterThan(0);
    expect(FONTS_TARGET).toBe(join("public", "excalidraw", "fonts"));
    expect(existsSync(join(ROOT, FONTS_TARGET, "Excalifont"))).toBe(true);
    expect(
      filesUnder(join(ROOT, FONTS_TARGET)).every((file) =>
        file.endsWith(".woff2"),
      ),
    ).toBe(true);
    expect(filesUnder(join(ROOT, FONTS_TARGET))).toHaveLength(
      filesUnder(join(ROOT, FONTS_SOURCE)).length,
    );
  });

  it("copies them before every dev run and every build, and keeps them out of the repository", () => {
    const scripts = JSON.parse(read("package.json")).scripts as Record<
      string,
      string
    >;

    expect(scripts.predev).toContain("bun run sync-excalidraw-assets");
    expect(scripts.prebuild).toContain("bun run sync-excalidraw-assets");
    expect(scripts["sync-excalidraw-assets"]).toBe(
      "bun scripts/sync-excalidraw-assets.ts",
    );
    expect(read(".gitignore")).toContain("/public/excalidraw/");
  });

  it("leaves the site alone when the editor is not installed", () => {
    expect(
      syncExcalidrawAssets(join(ROOT, "test", "fixtures", "no-editor-here")),
    ).toBe(0);
  });
});
