// What one `diagram.add` call becomes before it reaches the canvas: the
// element skeletons the editor's converter takes, the ids the call gives what
// it draws, the box each shape is drawn with, the rows the pane lays out the
// shapes a caller left the position of, and the elements already on the board
// an arrow has to travel with so its binding resolves.
//
// Nothing here touches the editor: a label's size is arithmetic on its words
// rather than a measurement, and it is an over-estimate, so a box is roomier
// than its label rather than tighter. A call is turned into data, checked
// against what is on the canvas, and answered with a refusal that draws nothing
// when an arrow names an id neither the call nor the board has.
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

/** The shapes a caller may draw; everything else is the person's to add by hand. */
export const SHAPE_TYPES = ["rectangle", "ellipse", "diamond", "text"] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];

/** How many shapes and how many arrows one call may carry. */
export const MAX_SHAPES = 60;
export const MAX_ARROWS = 60;

/** The least a box is, when its label needs no more. */
export const DEFAULT_WIDTH = 200;
export const DEFAULT_HEIGHT = 90;

/**
 * What a label costs, in the editor's own terms: at font size 20 a line reads
 * best at about 26 characters, a character runs about 11 px wide and a line
 * 25 px tall, and the words sit 40 px inside each edge of the box they are
 * bound into.
 */
const WRAP_CHARS = 26;
const CHAR_WIDTH = 11;
const LINE_HEIGHT = 25;
const LABEL_PADDING = 40;

/** How wide a label alone may push a box; past it the words wrap instead. */
export const MAX_LABEL_WIDTH = 360;

/** The characters a line holds at that cap. */
const CAP_CHARS = Math.floor((MAX_LABEL_WIDTH - LABEL_PADDING * 2) / CHAR_WIDTH);

/** The rows the pane lays out the shapes a call left the position of. */
export const FLOW_COLUMNS = 4;
export const FLOW_GAP = 60;

/** How far below everything it has to clear such a row opens. */
export const FLOW_MARGIN = 80;

/** A shape is an outline on the board unless the caller asks for a fill. */
export const DEFAULT_BACKGROUND = "transparent";
export const DEFAULT_STROKE = "#1e1e1e";

/** The longest id the pane makes out of a label. */
const MAX_ID_CHARS = 40;

export interface ShapeInput {
  /** The handle an arrow in this call refers to; the pane makes one from the label otherwise. */
  id?: string;
  type: ShapeType;
  /** Where the caller put the shape; a shape that carries neither is laid out by the pane. */
  x?: number;
  y?: number;
  /** The least the box is; its label may make it larger. */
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

/** How large the pane draws something, before it knows where. */
export interface Size {
  width: number;
  height: number;
}

/** Where the pane draws it. */
interface Point {
  x: number;
  y: number;
}

/**
 * A label broken into lines of at most `chars` characters, on word boundaries;
 * a word too long for a line of its own is broken across lines, the way the
 * editor breaks one.
 */
export function wrapLabel(label: string, chars: number = WRAP_CHARS): string[] {
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    if (line === "") return;
    lines.push(line);
    line = "";
  };
  for (const word of label.split(/\s+/).filter((part) => part !== "")) {
    let rest = word;
    while (rest.length > chars) {
      flush();
      lines.push(rest.slice(0, chars));
      rest = rest.slice(chars);
    }
    if (line === "") line = rest;
    else if (line.length + 1 + rest.length <= chars) line = `${line} ${rest}`;
    else {
      flush();
      line = rest;
    }
  }
  flush();
  return lines;
}

/** The widest of the lines, in pixels. */
const widestLine = (lines: readonly string[]): number => Math.max(0, ...lines.map((line) => line.length)) * CHAR_WIDTH;

/**
 * The box a label needs around itself: its words wrapped and measured, with the
 * padding on each side. At MAX_LABEL_WIDTH the box stops growing sideways and
 * the label is wrapped again at the cap, so the words that no longer fit on a
 * line become lines of their own. A label of nothing needs nothing.
 */
export function labelBox(label: string): Size {
  let lines = wrapLabel(label);
  if (lines.length === 0) return { width: 0, height: 0 };
  let width = widestLine(lines) + LABEL_PADDING * 2;
  if (width > MAX_LABEL_WIDTH) {
    lines = wrapLabel(label, CAP_CHARS);
    width = MAX_LABEL_WIDTH;
  }
  return { width, height: lines.length * LINE_HEIGHT + LABEL_PADDING * 2 };
}

/** The room a text element takes: its own words, which nothing wraps for it. */
const textBox = (text: string): Size => {
  const lines = text.split("\n");
  return { width: widestLine(lines), height: lines.length * LINE_HEIGHT };
};

/**
 * The box a shape is drawn with. The caller's width and height are the least it
 * may be rather than a way to clip its label: a labelled shape is never smaller
 * than its label needs. A text element carries its own words and no box, so the
 * pane measures it rather than sizing it.
 */
export function shapeBox(shape: ShapeInput): Size {
  if (shape.type === "text") return textBox(shape.label ?? "");
  const label = shape.label === undefined ? { width: 0, height: 0 } : labelBox(shape.label);
  return {
    width: Math.max(shape.width ?? DEFAULT_WIDTH, label.width),
    height: Math.max(shape.height ?? DEFAULT_HEIGHT, label.height),
  };
}

/** Where the caller put a shape, when it gave both coordinates; one of the two is not half a position. */
const placedAt = (shape: ShapeInput): Point | undefined =>
  shape.x === undefined || shape.y === undefined ? undefined : { x: shape.x, y: shape.y };

/**
 * The rows a call's unplaced shapes go in: FLOW_COLUMNS to a row, left to right
 * in the order the call lists them, each row as tall as its tallest shape. The
 * first row opens FLOW_MARGIN below the bottom of everything the layout has to
 * clear — the board's own elements and the shapes this call places itself — so
 * a shape the pane places lands on nothing.
 */
function flowFrom(clear: readonly { y: number; height: number }[]): (size: Size) => Point {
  let x = 0;
  let y = clear.length === 0 ? 0 : Math.max(...clear.map((box) => box.y + box.height)) + FLOW_MARGIN;
  let tallest = 0;
  let inRow = 0;
  return (size) => {
    const at = { x, y };
    x += size.width + FLOW_GAP;
    tallest = Math.max(tallest, size.height);
    inRow += 1;
    if (inRow === FLOW_COLUMNS) {
      x = 0;
      y += tallest + FLOW_GAP;
      tallest = 0;
      inRow = 0;
    }
    return at;
  };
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
 *
 * Each shape is drawn in the box its label needs, at least as large as the
 * caller asked for, and where the caller put it; a shape the caller left the
 * position of goes in the rows the pane opens below `existing`.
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

  // Every shape's box, worked out before anything is laid out: the rows the
  // pane puts the unplaced shapes in have to clear the placed ones.
  const sized = shapes.map((shape) => ({ shape, size: shapeBox(shape), at: placedAt(shape) }));
  const nextSlot = flowFrom([
    ...existing,
    ...sized.flatMap(({ size, at }) => (at === undefined ? [] : [{ y: at.y, height: size.height }])),
  ]);

  for (const { shape, size, at } of sized) {
    const seed = slug(shape.id ?? shape.label ?? "") || shape.type;
    const id = freeId(seed, (candidate) => claimed.has(candidate));
    claimed.add(id);
    const { width, height } = size;
    const spot = at ?? nextSlot(size);
    const strokeColor = shape.strokeColor ?? DEFAULT_STROKE;
    if (shape.type === "text") {
      // A text element carries its own words and is measured from them, so it
      // takes no box of its own and no fill.
      skeletons.push({ type: "text", id, x: spot.x, y: spot.y, text: shape.label ?? "", strokeColor, customData: custom });
    } else {
      skeletons.push({
        type: shape.type,
        id,
        x: spot.x,
        y: spot.y,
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
    if (shape.id !== undefined) drawn.set(shape.id, { id, x: spot.x, y: spot.y, width, height });
    drawn.set(id, { id, x: spot.x, y: spot.y, width, height });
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
