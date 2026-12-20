import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PANEL_Z_INDEX, siteLayout, siteTheme } from "@/lib/panel-config";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const globals = readFileSync(join(ROOT, "src", "app", "globals.css"), "utf8");

/** The custom properties declared on `:root` in globals.css. */
const rootBlock = globals.slice(
  globals.indexOf(":root {"),
  globals.indexOf("}", globals.indexOf(":root {")),
);
const declared = new Set(
  [...rootBlock.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]),
);

const entries = Object.entries(siteTheme) as [keyof typeof siteTheme, string][];

describe("Requirement: One light theme from shared tokens", () => {
  it("declares the palette as custom properties on :root under color-scheme: light", () => {
    expect(globals).toMatch(/:root\s*\{[^}]*color-scheme:\s*light/);
    expect(declared.size).toBeGreaterThan(0);
    for (const token of [
      "--ink",
      "--bench",
      "--accent",
      "--agent",
      "--decline",
      "--font-body-stack",
      "--radius-chip",
      "--shadow-dialog",
    ]) {
      expect(declared).toContain(token);
    }
  });

  it("resolves the headline stack to the text face, so no display face is loaded", () => {
    expect(rootBlock).toMatch(
      /--font-display-stack:\s*var\(--font-body-stack\)/,
    );
    expect(declared).toContain("--track-head");
  });

  it("maps every panel token to one of the site's custom properties", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [token, value] of entries) {
      expect(`${token}: ${value}`).toMatch(/: var\(--[\w-]+\)$/);
    }
  });

  it("names only custom properties globals.css declares, so each one resolves", () => {
    for (const [token, value] of entries) {
      const property = /var\((--[\w-]+)\)/.exec(value)?.[1];
      expect({
        token,
        property,
        declared: declared.has(property ?? ""),
      }).toEqual({ token, property, declared: true });
    }
  });

  it("gives the panel the site's background, ink, accent and font", () => {
    expect(siteTheme.bg).toBe("var(--bench)");
    expect(siteTheme.ink).toBe("var(--ink)");
    expect(siteTheme.accent).toBe("var(--accent)");
    expect(siteTheme.font).toBe("var(--font-body-stack)");
  });

  it("hangs the panel under the header and rests it on the activity strip", () => {
    expect(siteLayout(false, false)).toEqual({ top: 64, bottom: 0 });
    expect(siteLayout(true, false)).toEqual({ top: 64, bottom: 66 });
    expect(siteLayout(true, true)).toEqual({ top: 64, bottom: 204 });
    // globals.css puts the strip at z-index 45 below 1200px; the panel is above it.
    expect(PANEL_Z_INDEX).toBeGreaterThan(45);
    expect(globals).toMatch(/\.drawer\s*\{[^}]*z-index:\s*45/);
  });
});
