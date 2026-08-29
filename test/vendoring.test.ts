import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRegistry } from "react-model-context";
import { describe, expect, it } from "vitest";
import { PACKAGES, main, readManifest, staleEntries, type ManifestEntry } from "../scripts/sync-packages";

// jsdom replaces the global URL, which node:url's fileURLToPath rejects; the module's own
// url is a string, so it converts cleanly.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const readJson = <T,>(...segments: string[]): T => JSON.parse(readFileSync(join(ROOT, ...segments), "utf8")) as T;

const appPackage = readJson<{ dependencies: Record<string, string>; overrides?: Record<string, string> }>("package.json");
const manifest = readManifest();
const entryFor = (name: string): ManifestEntry | undefined => manifest.find((entry) => entry.name === name);

describe("Requirement: Sync script packs the sibling packages", () => {
  it.each(PACKAGES)("records %s in the manifest with its version, source commit and pack time", (name) => {
    const entry = entryFor(name);
    expect(entry).toBeDefined();
    expect(entry?.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(entry?.sourceCommit).toMatch(/^[0-9a-f]{40}$/);
    expect(Number.isNaN(Date.parse(entry?.packedAt ?? ""))).toBe(false);
  });

  it("keeps the tarballs when no library is checked out beside the repository", () => {
    const before = { manifest: readFileSync(join(ROOT, "vendor", "MANIFEST.json"), "utf8"), app: readFileSync(join(ROOT, "package.json"), "utf8"), lock: readFileSync(join(ROOT, "bun.lock"), "utf8") };
    expect(() => main([], join(ROOT, "vendor", "no-library-here"))).not.toThrow();
    expect(readFileSync(join(ROOT, "vendor", "MANIFEST.json"), "utf8")).toBe(before.manifest);
    expect(readFileSync(join(ROOT, "package.json"), "utf8")).toBe(before.app);
    expect(readFileSync(join(ROOT, "bun.lock"), "utf8")).toBe(before.lock);
  });

  it.each(PACKAGES)("leaves exactly one %s tarball that the dependency points at", (name) => {
    const tarballs = readdirSync(join(ROOT, "vendor")).filter((file) => file.startsWith(`${name}-`) && file.endsWith(".tgz"));
    expect(tarballs).toEqual([`${name}-${entryFor(name)?.version}.tgz`]);
    expect(appPackage.dependencies[name]).toBe(`file:vendor/${tarballs[0]}`);
  });
});

describe("Requirement: Installs work from the tarballs alone", () => {
  it.each(PACKAGES)("resolves %s from the vendored tarball at the manifest's version", (name) => {
    const spec = appPackage.dependencies[name];
    expect(spec?.startsWith("file:vendor/")).toBe(true);
    const installed = readJson<{ version: string }>("node_modules", name, "package.json");
    expect(installed.version).toBe(entryFor(name)?.version);
  });

  it("resolves one React: the vendored packages take it as a peer and nest no copy", () => {
    const nested = PACKAGES.flatMap((name) => {
      try {
        return readdirSync(join(ROOT, "node_modules", name, "node_modules"));
      } catch {
        return [];
      }
    });
    expect(nested).not.toContain("react");
    expect(nested).not.toContain("react-dom");
    expect(typeof createRegistry).toBe("function");
  });
});

describe("Requirement: Library change is visible in version control", () => {
  it("names the packages whose source moved away from the library's HEAD", () => {
    const head = "a".repeat(40);
    const matching = manifest.map((entry) => ({ ...entry, sourceCommit: head }));
    expect(staleEntries(matching, head)).toEqual([]);
    expect(staleEntries(matching, "b".repeat(40))).toEqual([...PACKAGES]);
    expect(staleEntries([], head)).toEqual([...PACKAGES]);
  });

  it("keeps the tarball, the manifest and the lockfile in the same diff", () => {
    const lock = readFileSync(join(ROOT, "bun.lock"), "utf8");
    for (const name of PACKAGES) expect(lock).toContain(`vendor/${name}-${entryFor(name)?.version}.tgz`);
  });
});
