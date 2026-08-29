// Where the Diagram pane's fonts come from. The editor resolves every font file
// against `window.EXCALIDRAW_ASSET_PATH` and falls back to a public CDN when
// that resolve fails, so the path names this origin and nothing else. The pane
// sets it before the canvas mounts; `scripts/sync-excalidraw-assets.ts` reads
// the same constant to know where to put the files.

/** What the pane sets on `window.EXCALIDRAW_ASSET_PATH`; a font path resolves against it. */
export const ASSET_PATH = "/excalidraw/";

/** Where a font is served from: this origin's own route, never a third-party host. */
export const FONTS_ROUTE = `${ASSET_PATH}fonts/`;
