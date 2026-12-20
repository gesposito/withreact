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

/** The family of that face, as the editor registers it with the document. */
const LABEL_FAMILY = "Excalifont";

/** How long a call waits for that face before it draws in whatever is there. */
export const FONT_TIMEOUT_MS = 1500;

/** How often the wait looks for the face among the document's fonts. */
const FACE_POLL_MS = 50;

/**
 * The one load per document, shared by the pane and every call: whoever asks
 * first starts it and everyone after waits on the same promise. A load that
 * timed out stays settled, so a font that never arrives costs the wait once.
 */
const loads = new WeakMap<Document, Promise<void>>();

/** A face's family as the editor registered it, without the quotes CSS allows around a name. */
const familyOf = (face: FontFace): string =>
  String(face.family).replace(/^["']|["']$/g, "");

/**
 * Whether the document's font set holds a face of the label font's family, or
 * undefined where the set cannot be walked at all, which an old stand-in for
 * it cannot be.
 */
function hasLabelFace(fonts: FontFaceSet): boolean | undefined {
  if (
    typeof (fonts as Partial<Iterable<FontFace>>)[Symbol.iterator] !==
    "function"
  )
    return undefined;
  for (const face of fonts) if (familyOf(face) === LABEL_FAMILY) return true;
  return false;
}

/**
 * Resolves once the label font is loaded, or once `timeout` has passed —
 * whichever comes first, so a face that 404s or a browser that blocks the fetch
 * slows one call rather than holding it. A document with no font set at all
 * resolves at once: there is nothing to wait for and nothing to measure with.
 *
 * The editor registers its faces with the document only once its scene is in,
 * which is after it has handed its API over, and `FontFaceSet.load` on a
 * family the document has no face for resolves at once with nothing and never
 * asks again. So the wait first looks for the face, every FACE_POLL_MS, and
 * only then asks for the load — by name rather than by text, so the browser
 * fetches the faces whose unicode range covers its own probe, a single space,
 * which sits in Excalifont's first range; the fallback faces for other scripts
 * and for emoji are left to load on demand. Where the font set cannot be
 * walked, the load is asked for at once. A timeout is warned about once,
 * naming the font and the wait.
 */
export function loadLabelFont(
  timeout: number = FONT_TIMEOUT_MS,
): Promise<void> {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (fonts === undefined || typeof fonts.load !== "function")
    return Promise.resolve();
  const held = loads.get(document);
  if (held !== undefined) return held;
  const load = new Promise<void>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let poll: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const finish = (warning?: string) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      if (poll !== null) clearTimeout(poll);
      if (warning !== undefined) console.warn(warning);
      resolve();
    };
    timer = setTimeout(
      () =>
        finish(
          `The diagram's label font (${LABEL_FONT}) did not load within ${timeout} ms; labels are measured in the face the browser has.`,
        ),
      timeout,
    );
    const ask = () => {
      // A rejected load is a face the browser will not give us, which is the
      // same answer as a slow one: draw with what is there.
      Promise.resolve(fonts.load(LABEL_FONT)).then(
        () => finish(),
        () => finish(),
      );
    };
    const look = () => {
      if (settled) return;
      if (hasLabelFace(fonts) === false) {
        poll = setTimeout(look, FACE_POLL_MS);
        return;
      }
      ask();
    };
    look();
  });
  loads.set(document, load);
  return load;
}

/** Forgets the document's load, so a test starts with no font asked for. */
export function resetLabelFontForTests(): void {
  if (typeof document !== "undefined") loads.delete(document);
}
