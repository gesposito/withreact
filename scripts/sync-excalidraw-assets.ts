// Puts Excalidraw's fonts on this origin. The editor resolves each font file
// against `window.EXCALIDRAW_ASSET_PATH` and falls back to a public CDN when
// that resolve fails, so the Diagram pane points the path at `/excalidraw/`
// and the files have to sit under `public/excalidraw/` before the site is
// served.
//
//   bun run sync-excalidraw-assets
//
// `predev` and `prebuild` run it, so an install is all a checkout needs.
// `public/excalidraw/` is git-ignored: the files belong to the package and are
// copied out of it again on every build.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FONTS_ROUTE } from "../src/kickoff/surfaces/diagram/assets";

/** Where the installed package keeps the fonts its production build asks for. */
export const FONTS_SOURCE = join(
  "node_modules",
  "@excalidraw",
  "excalidraw",
  "dist",
  "prod",
  "fonts",
);

/** The route the pane asks for a font on, as a directory under `public/`. */
export const FONTS_TARGET = join(
  "public",
  ...FONTS_ROUTE.split("/").filter((segment) => segment !== ""),
);

/** Every file under a directory, in no particular order. */
export function filesUnder(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) found.push(...filesUnder(path));
    else found.push(path);
  }
  return found;
}

/**
 * Copies the package's fonts into `public/`, replacing whatever was there, and
 * answers how many files the site now serves. A missing package — the copy runs
 * before the install in some hosts — leaves the target alone and answers 0.
 */
export function syncExcalidrawAssets(root: string): number {
  const source = join(root, FONTS_SOURCE);
  const target = join(root, FONTS_TARGET);
  if (!existsSync(source)) return 0;
  rmSync(target, { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true });
  return filesUnder(target).length;
}

/** This repository's root, from this file's own location. */
export const siteRootFrom = (scriptUrl: string): string =>
  dirname(dirname(fileURLToPath(scriptUrl)));

// Only the command line runs the copy; a test importing it gets the helpers.
const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  const root = siteRootFrom(import.meta.url);
  const copied = syncExcalidrawAssets(root);
  if (copied === 0) {
    console.log(
      `No @excalidraw/excalidraw in ${FONTS_SOURCE}; run \`bun install\` before serving the Diagram pane.`,
    );
  } else {
    console.log(
      `Copied ${copied} Excalidraw font file(s) to ${FONTS_TARGET}; served from ${FONTS_ROUTE}.`,
    );
  }
}
