// What one `diagram.add` call becomes before it reaches the canvas: the
// element skeletons the editor's converter takes, the ids the call gives what
// it draws, and the elements already on the board an arrow has to travel with
// so its binding resolves.
//
// Nothing here touches the editor. A call is turned into data, checked against
// what is on the canvas, and answered with a refusal that draws nothing when an
// arrow names an id neither the call nor the board has.
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

/** The shapes a caller may draw; everything else is the person's to add by hand. */
export const SHAPE_TYPES = ["rectangle", "ellipse", "diamond", "text"] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];

/** How many shapes and how many arrows one call may carry. */
export const MAX_SHAPES = 60;
export const MAX_ARROWS = 60;

/** A box a caller left the size of to the pane. */
export const DEFAULT_WIDTH = 200;
export const DEFAULT_HEIGHT = 90;

/** A shape is an outline on the board unless the caller asks for a fill. */
export const DEFAULT_BACKGROUND = "transparent";
export const DEFAULT_STROKE = "#1e1e1e";

/** The longest id the pane makes out of a label. */
const MAX_ID_CHARS = 40;

export interface ShapeInput {
  /** The handle an arrow in this call refers to; the pane makes one from the label otherwise. */
  id?: string;
  type: ShapeType;
  x: number;
  y: number;
  width?: number;
  height?: number;
  /** The text bound inside the shape, or the text itself for a `text` shape. */
  label?: string;
  backgroundColor?: string;
  strokeColor?: string;
}

export interface ArrowInput {
  /** The shape the arrow leaves, by id: one from this call or one already on the canvas. */
  from: string;
  to: string;
  label?: string;
}

export interface AddInput {
  shapes?: readonly ShapeInput[];
  arrows?: readonly ArrowInput[];
}

/** An element's box, as much of it as an arrow needs to know where to run. */
export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SkeletonBuild {
  /** What goes through the converter, in the order the call draws it. */
  skeletons: ExcalidrawElementSkeleton[];
  /** Elements already on the canvas an arrow binds to; they travel with the call. */
  carried: string[];
  /** The ids of the elements this call creates: its shapes, then its arrows. */
  ids: string[];
}

export type SkeletonOutcome =
  | ({ ok: true } & SkeletonBuild)
  | { ok: false; code: "EMPTY" }
  /** The arrow endpoints that name neither a shape in the call nor an element on the canvas. */
  | { ok: false; code: "UNKNOWN_ID"; unknown: string[] };

/** A label as the start of an id: lower case, words joined by dashes. */
export const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_ID_CHARS);

/** `seed`, or `seed-2`, `seed-3` … while something already answers to it. */
export function freeId(seed: string, taken: (id: string) => boolean): string {
  if (!taken(seed)) return seed;
  for (let n = 2; ; n += 1) {
    const candidate = `${seed}-${n}`;
    if (!taken(candidate)) return candidate;
  }
}

export interface SkeletonOptions {
  /** The caller the elements are stamped with, so the pane can say who drew them. */
  by?: string;
  /**
   * Ids the canvas has spoken for beyond the boxes an arrow may bind to. An
   * element the person deleted keeps its id, and the editor still holds it, so
   * a new element given that id would replace the deleted one instead of being
   * drawn beside it.
   */
  taken?: readonly string[];
}

/** Where an arrow leaves a box and where it lands: out of the right edge, into the left. */
const leaves = (box: Box): { x: number; y: number } => ({ x: box.x + box.width, y: box.y + box.height / 2 });
const lands = (box: Box): { x: number; y: number } => ({ x: box.x, y: box.y + box.height / 2 });

/**
 * One call, as the converter takes it. Shapes come first and keep the ids the
 * caller gave them where those are free — free of the boxes an arrow may bind
 * to and of `options.taken` — so an arrow in the same call can name them; an
 * arrow may also name an element already on the canvas, which is carried
 * through the converter beside the call so the binding has something to
 * resolve against. An endpoint that names neither is a refusal, and a refusal
 * draws nothing at all.
 */
export function buildSkeleton(input: AddInput, existing: readonly Box[], options: SkeletonOptions = {}): SkeletonOutcome {
  const shapes = input.shapes ?? [];
  const arrows = input.arrows ?? [];
  if (shapes.length === 0 && arrows.length === 0) return { ok: false, code: "EMPTY" };

  const { by, taken = [] } = options;
  const custom = by === undefined || by === "" ? undefined : { by };
  const onCanvas = new Map(existing.map((box) => [box.id, box]));
  /** Every id in play: what the canvas has spoken for and what this call has claimed. */
  const claimed = new Set<string>([...onCanvas.keys(), ...taken]);
  /** What the caller called a shape, against the box the call actually draws. */
  const drawn = new Map<string, Box>();
  const skeletons: ExcalidrawElementSkeleton[] = [];
  const ids: string[] = [];

  for (const shape of shapes) {
    const seed = slug(shape.id ?? shape.label ?? "") || shape.type;
    const id = freeId(seed, (candidate) => claimed.has(candidate));
    claimed.add(id);
    const width = shape.width ?? DEFAULT_WIDTH;
    const height = shape.height ?? DEFAULT_HEIGHT;
    const strokeColor = shape.strokeColor ?? DEFAULT_STROKE;
    if (shape.type === "text") {
      // A text element carries its own words and is measured from them, so it
      // takes no box of its own and no fill.
      skeletons.push({ type: "text", id, x: shape.x, y: shape.y, text: shape.label ?? "", strokeColor, customData: custom });
    } else {
      skeletons.push({
        type: shape.type,
        id,
        x: shape.x,
        y: shape.y,
        width,
        height,
        backgroundColor: shape.backgroundColor ?? DEFAULT_BACKGROUND,
        strokeColor,
        customData: custom,
        ...(shape.label === undefined ? {} : { label: { text: shape.label } }),
      });
    }
    // The caller's own name for the shape, so an arrow in this call finds it
    // even where the pane had to give the element another id.
    if (shape.id !== undefined) drawn.set(shape.id, { id, x: shape.x, y: shape.y, width, height });
    drawn.set(id, { id, x: shape.x, y: shape.y, width, height });
    ids.push(id);
  }

  /** A named endpoint: the shape this call draws first, then what the board already holds. */
  const endpoint = (name: string): Box | undefined => drawn.get(name) ?? onCanvas.get(name);

  const unknown = arrows.flatMap((arrow) =>
    [arrow.from, arrow.to].filter((name) => endpoint(name) === undefined),
  );
  if (unknown.length > 0) return { ok: false, code: "UNKNOWN_ID", unknown: [...new Set(unknown)] };

  const carried = new Set<string>();
  for (const arrow of arrows) {
    const from = endpoint(arrow.from)!;
    const to = endpoint(arrow.to)!;
    for (const box of [from, to]) if (!drawn.has(box.id) && onCanvas.has(box.id)) carried.add(box.id);
    const start = leaves(from);
    const end = lands(to);
    const id = freeId(`arrow-${from.id}-${to.id}`, (candidate) => claimed.has(candidate));
    claimed.add(id);
    skeletons.push({
      type: "arrow",
      id,
      x: start.x,
      y: start.y,
      width: end.x - start.x,
      height: end.y - start.y,
      strokeColor: DEFAULT_STROKE,
      start: { id: from.id },
      end: { id: to.id },
      customData: custom,
      ...(arrow.label === undefined ? {} : { label: { text: arrow.label } }),
    });
    ids.push(id);
  }

  return { ok: true, skeletons, carried: [...carried], ids };
}
