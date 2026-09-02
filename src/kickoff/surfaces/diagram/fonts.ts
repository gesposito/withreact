// The font the Diagram's labels are measured in. The editor measures a bound
// label with the faces loaded at the moment a call is converted and draws it
// with whatever has arrived by paint time, so a label measured in a fallback
// comes out wider than the container built around it — clipped at both ends on
// a tab that had not drawn a label yet. The pane starts the face with its
// canvas and every call waits for it, so the measurement and the drawing are
// taken from the same font.
//
// Nothing here imports the editor: the tools await this beside their own
// module, and the canvas is the only thing that pulls Excalidraw in.

/**
 * The face the editor draws a bound label in, as a CSS font shorthand:
 * Excalidraw's `DEFAULT_FONT_FAMILY` at its `DEFAULT_FONT_SIZE`. The skeleton
 * sets no `fontFamily`, so this is the face every label a call draws is given;
 * the editor's other families are the person's to pick in the pane.
 */
export const LABEL_FONT = "20px Excalifont";

/** How long a call waits for that face before it draws in whatever is there. */
export const FONT_TIMEOUT_MS = 1500;

/**
 * Resolves once the label font is loaded, or once `timeout` has passed —
 * whichever comes first, so a face that 404s or a browser that blocks the fetch
 * slows one call rather than holding it. A document with no font set at all
 * resolves at once: there is nothing to wait for and nothing to measure with.
 *
 * The load is asked for by name rather than by element, so the browser fetches
 * the faces covering its own probe string, which is the Latin subset a label is
 * written in. Asking again once the face is loaded settles in a microtask, so
 * every call after the first waits for nothing.
 */
export function loadLabelFont(timeout: number = FONT_TIMEOUT_MS): Promise<void> {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (fonts === undefined || typeof fonts.load !== "function") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeout);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    // A rejected load is a face the browser will not give us, which is the same
    // answer as a slow one: draw with what is there.
    Promise.resolve(fonts.load(LABEL_FONT)).then(done, done);
  });
}
