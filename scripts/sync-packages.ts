// Vendors the library packages so this app and its hosted builds install them
// without a registry, a git URL or a checkout of the library beside them.
//
//   bun run sync-packages           build the library, repack, reinstall
//   bun run sync-packages --check   report packages whose source has moved
//
// A sync builds the library repository, packs each package into
// `vendor/<name>-<version>.tgz`, drops the package's previous tarball, points
// the app's `file:` dependencies at the new files, refreshes the lockfile and
// records what was packed in `vendor/MANIFEST.json`, so a diff shows the
// tarball, the manifest and the lockfile together.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The library packages this app depends on, in dependency order. */
export const PACKAGES = [
  "model-context",
  "model-context-auto",
  "react-model-context",
] as const;

export type PackageName = (typeof PACKAGES)[number];

/** One packed package: what it was, and which library commit it came from. */
export interface ManifestEntry {
  name: string;
  version: string;
  sourceCommit: string;
  packedAt: string;
}

interface AppPackageJson {
  dependencies?: Record<string, string>;
  overrides?: Record<string, string>;
  [field: string]: unknown;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** The library repository, checked out beside this one. */
const LIBRARY = resolve(ROOT, "..", "react-model-context");
/** How the library is named in messages, so no machine's paths reach the output. */
const LIBRARY_LABEL = "../react-model-context";
const VENDOR = join(ROOT, "vendor");
const MANIFEST_PATH = join(VENDOR, "MANIFEST.json");
const APP_PACKAGE_PATH = join(ROOT, "package.json");
const LOCK_PATH = join(ROOT, "bun.lock");

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function run(command: string, args: string[], cwd: string): void {
  execFileSync(command, args, { cwd, stdio: "inherit" });
}

function capture(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: "utf8" }).trim();
}

/** The manifest as it stands, or an empty list when nothing has been packed yet. */
export function readManifest(): ManifestEntry[] {
  if (!existsSync(MANIFEST_PATH)) return [];
  return readJson<ManifestEntry[]>(MANIFEST_PATH);
}

/**
 * The packages whose vendored tarball no longer comes from `head`: one that was
 * packed from another commit, and one the manifest does not mention at all.
 */
export function staleEntries(
  manifest: readonly ManifestEntry[],
  head: string,
  packages: readonly string[] = PACKAGES,
): string[] {
  return packages.filter(
    (name) =>
      manifest.find((entry) => entry.name === name)?.sourceCommit !== head,
  );
}

/** `name-<version>.tgz` and nothing else: `model-context-0.0.0.tgz` is not a tarball of `model-context-auto`, nor the reverse. */
export function isTarballOf(name: string, file: string): boolean {
  return new RegExp(`^${escapeForPattern(name)}-\\d[^/]*\\.tgz$`).test(file);
}

/** Drops every tarball of `name` already in `vendor/`, so exactly one survives a pack. */
function removeTarballs(name: string): void {
  if (!existsSync(VENDOR)) return;
  for (const file of readdirSync(VENDOR)) {
    if (isTarballOf(name, file)) rmSync(join(VENDOR, file));
  }
}

function escapeForPattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Removes the resolved entry of each named package from `lock`, returning the
 * rest. Bun keeps the integrity it first recorded for a `file:` tarball, so a
 * repack that keeps the version would leave the lockfile attesting bytes that
 * no longer exist and a frozen install elsewhere would fail the integrity
 * check; without the entry the next install records the new hash.
 */
export function withoutLockEntries(
  lock: string,
  names: readonly string[] = PACKAGES,
): string {
  const entries = names.map((name) => {
    const escaped = escapeForPattern(name);
    return new RegExp(`^\\s*"${escaped}": \\["${escaped}@`);
  });
  return lock
    .split("\n")
    .filter((line) => !entries.some((entry) => entry.test(line)))
    .join("\n");
}

function dropLockEntries(): void {
  if (!existsSync(LOCK_PATH)) return;
  writeFileSync(LOCK_PATH, withoutLockEntries(readFileSync(LOCK_PATH, "utf8")));
}

/**
 * Drops what Bun extracted for each package. Its cache keys a `file:` tarball
 * by the path it was read from, so a repack at the same version would install
 * the previous contents from the cache.
 */
function dropCachedExtractions(): void {
  const cache = capture("bun", ["pm", "cache"], ROOT);
  for (const name of PACKAGES) {
    const cached = join(cache, name);
    if (!existsSync(cached)) continue;
    for (const file of readdirSync(cached)) {
      const link = join(cached, file);
      if (lstatSync(link).isSymbolicLink())
        rmSync(resolve(cached, readlinkSync(link)), {
          recursive: true,
          force: true,
        });
    }
    rmSync(cached, { recursive: true, force: true });
  }
}

function sync(library: string, head: string): void {
  console.log(`Building ${LIBRARY_LABEL}…`);
  run("bun", ["run", "build"], library);

  mkdirSync(VENDOR, { recursive: true });
  const app = readJson<AppPackageJson>(APP_PACKAGE_PATH);
  const dependencies = (app.dependencies ??= {});
  const overrides = (app.overrides ??= {});
  const packedAt = new Date().toISOString();
  const manifest: ManifestEntry[] = [];

  for (const name of PACKAGES) {
    const source = join(library, "packages", name);
    const { version } = readJson<{ version: string }>(
      join(source, "package.json"),
    );
    removeTarballs(name);
    // `--quiet` prints the tarball's path; it is captured so no machine path reaches the output.
    capture(
      "bun",
      ["pm", "pack", "--ignore-scripts", "--quiet", "--destination", VENDOR],
      source,
    );

    const tarball = `${name}-${version}.tgz`;
    if (!existsSync(join(VENDOR, tarball)))
      throw new Error(`pack left no vendor/${tarball}`);

    const spec = `file:vendor/${tarball}`;
    dependencies[name] = spec;
    // A packed package names its siblings by exact version. The override keeps
    // that requirement on the vendored tarball rather than a registry lookup.
    overrides[name] = spec;
    manifest.push({ name, version, sourceCommit: head, packedAt });
    console.log(`Packed ${name}@${version} → vendor/${tarball}`);
  }

  writeJson(APP_PACKAGE_PATH, app);
  writeJson(MANIFEST_PATH, manifest);
  dropLockEntries();
  dropCachedExtractions();
  run("bun", ["install"], ROOT);
  console.log(
    `Vendored ${manifest.length} package(s) from ${LIBRARY_LABEL} at ${head}.`,
  );
}

function check(head: string): void {
  const moved = staleEntries(readManifest(), head);
  if (moved.length > 0) {
    console.error(
      `Source moved for: ${moved.join(", ")}. ${LIBRARY_LABEL} is at ${head}; run \`bun run sync-packages\`.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(`Vendored packages match ${LIBRARY_LABEL} at ${head}.`);
}

export function main(
  argv: readonly string[] = process.argv.slice(2),
  library: string = LIBRARY,
): void {
  if (!existsSync(library)) {
    console.log(
      `No ${LIBRARY_LABEL} checkout here; kept the vendored tarballs in vendor/.`,
    );
    return;
  }
  const head = capture("git", ["rev-parse", "HEAD"], library);
  if (argv.includes("--check")) check(head);
  else sync(library, head);
}

// Only the command line runs the script; a test importing it gets the helpers.
const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url))
  main();
