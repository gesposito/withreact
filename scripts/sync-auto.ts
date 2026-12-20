// Puts the deriver's browser bundle on this origin. The library hands a reader
// a `<script src=".../auto.js">` tag and a bookmarklet that both load the
// bundle from this site, so the file has to sit at `public/auto.js` before the
// site is served.
//
//   bun run sync-auto
//
// `predev` and `prebuild` run it, so an install is all a checkout needs.
// `public/auto.js` is git-ignored: the bundle belongs to the vendored package
// and is copied out of it again on every build.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the vendored package keeps the self-starting browser bundle. */
export const AUTO_SOURCE = join(
  "node_modules",
  "model-context-auto",
  "dist",
  "standalone.global.js",
);

/** The file the script tag and the bookmarklet ask for, under `public/`. */
export const AUTO_TARGET = join("public", "auto.js");

/**
 * Copies the bundle into `public/`, replacing whatever was there, and answers
 * its size in bytes. A missing package — the copy runs before the install in
 * some hosts — leaves the target alone and answers 0.
 */
export function syncAuto(root: string): number {
  const source = join(root, AUTO_SOURCE);
  const target = join(root, AUTO_TARGET);
  if (!existsSync(source)) return 0;
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  return statSync(target).size;
}

/** This repository's root, from this file's own location. */
export const siteRootFrom = (scriptUrl: string): string =>
  dirname(dirname(fileURLToPath(scriptUrl)));

// Only the command line runs the copy; a test importing it gets the helpers.
const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  const root = siteRootFrom(import.meta.url);
  const bytes = syncAuto(root);
  if (bytes === 0) {
    console.log(
      `No model-context-auto in ${AUTO_SOURCE}; run \`bun install\` before serving ${AUTO_TARGET}.`,
    );
  } else {
    console.log(
      `Copied the deriver bundle (${bytes} bytes) to ${AUTO_TARGET}; served from /auto.js.`,
    );
  }
}
