// What one `diagram.add` call becomes before it reaches the canvas: the
// element skeletons the editor's converter takes, the ids the call gives what
// it draws, the box each shape is drawn with, the columns the pane lays the
// shapes a caller left the position of out in, and the elements already on the
// board an arrow has to travel with so its binding resolves.
//
// Nothing here touches the editor: a label's size is arithmetic on its words
// rather than a measurement — about 11 px a character, which the editor's own
// measure runs a few pixels over or under — and the padding around it is what
// keeps a box roomier than its label rather than tighter. A call is turned into
// data, checked against what is on the canvas, and answered with a refusal that
// draws nothing when an arrow names an id neither the call nor the board has.
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { ExcalidrawLinearElement } from "@excalidraw/excalidraw/element/types";

/** The shapes a caller may draw; everything else is the person's to add by hand. */
export const SHAPE_TYPES = ["rectangle", "ellipse", "diamond", "text"] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];

/** The shapes that hold a label inside them; a `text` shape carries its own words instead. */
export type ContainerType = Exclude<ShapeType, "text">;

/** How many shapes and how many arrows one call may carry. */
export const MAX_SHAPES = 60;
export const MAX_ARROWS = 60;

/** The least a box is, when its label needs no more. */
export const DEFAULT_WIDTH = 200;
export const DEFAULT_HEIGHT = 90;

/**
 * What a label costs, in the editor's own terms: at font size 20 a character
 * runs about 11 px wide and a line 25 px tall, and the words sit 40 px inside
 * each edge of the rectangle they are bound into.
 */
const CHAR_WIDTH = 11;
const LINE_HEIGHT = 25;
const LABEL_PADDING = 40;

/** How wide a label alone may push a rectangle; past it the words wrap instead. */
export const MAX_LABEL_WIDTH = 360;

/**
 * The characters a line of a label holds: as many as the width a label may
 * reach has room for, so the wrap and the cap are the same number. No line the
 * wrap leaves asks for a box past the cap, and the words that no longer fit on
 * a line become lines of their own instead.
 */
const WRAP_CHARS = Math.floor(
  (MAX_LABEL_WIDTH - LABEL_PADDING * 2) / CHAR_WIDTH,
);

/**
 * How much wider than a rectangle a shape has to be to give its label the same
 * room. The editor lets bound text use `w - 10` of a rectangle,
 * `round(w / 2 * √2) - 10` of an ellipse and `round(w / 2) - 10` of a diamond,
 * so a box measured in a rectangle's terms is scaled by the reciprocal and the
 * words land inside the shape rather than inside its bounding box. Only the
 * width scales: the editor grows a container's height when its own measurement
 * needs more, and never widens one, so a box too narrow is the failure that
 * shows.
 */
const SHAPE_SCALE: Record<ContainerType, number> = {
  rectangle: 1,
  ellipse: Math.SQRT2,
  diamond: 2,
};

/**
 * How wide one line of an arrow's label may be; past it the words wrap instead.
 * A shape's label may push a rectangle to MAX_LABEL_WIDTH and an arrow's is held
 * a little above that, which is what bounds the gap any one label opens.
 */
export const MAX_ARROW_LABEL_WIDTH = 380;

/**
 * The characters a line of an arrow's label holds: as many as that width has
 * room for, so the wrap and the cap are the same number, as they are for a
 * shape. Nothing pads the line — an arrow's label has no box around it — and a
 * sentence stays on one line rather than becoming a stack of short ones, which
 * is what keeps it clear of the label on the arrow running back beside it.
 */
export const ARROW_WRAP_CHARS = Math.floor(MAX_ARROW_LABEL_WIDTH / CHAR_WIDTH);

/** The least room the pane leaves between two of the columns it opens. */
export const COLUMN_GAP = 80;

/**
 * The air a gap leaves around the widest label of the arrows crossing it: 30 px
 * on each side, so a leg an arrow over the top drops LEG_OUT into the gap
 * stays 10 px clear of the label's edge.
 */
export const ARROW_LABEL_GAP = 60;

/**
 * What the editor gives a bound arrow label of its own: 220 px whatever the
 * arrow is — font size 20 times its own ratio of 11 — and 70 % of the arrow's
 * width past that. A label wider than the room its arrow leaves it is re-wrapped
 * by the editor, so the pane's own line breaks are not the ones drawn and a
 * label meant for one line comes back as two, sitting on the label of the arrow
 * running back beside it. A gap therefore opens to what its widest label needs,
 * not only to what that label is.
 */
export const ARROW_LABEL_FLOOR = 220;
export const ARROW_LABEL_FRACTION = 0.7;

/** The room an arrow's label needs of the gap it crosses, before the air around it. */
const arrowLabelRoom = (width: number): number =>
  width <= ARROW_LABEL_FLOOR ? width : Math.ceil(width / ARROW_LABEL_FRACTION);

/**
 * Where along its facing edges an arrow attaches. Two arrows between the same
 * pair of elements in opposite directions stand off the middle either way, so
 * they run parallel with their labels apart: by the near and the far fraction
 * at the least, and further when their labels need the room.
 */
export const EDGE_MIDDLE = 0.5;
export const EDGE_NEAR = 0.35;
export const EDGE_FAR = 0.65;

/**
 * How far off the middle of their edges the two runs of a pair may stand, as a
 * fraction of the edge: never less than the near and far fractions, and never
 * past 0.1 and 0.9, so an arrow always leaves an edge rather than a corner.
 */
const PAIR_LEAST = EDGE_MIDDLE - EDGE_NEAR;
const PAIR_MOST = 0.4;

/** The air a pair keeps between one arrow's line and the other arrow's label, and between the two labels. */
export const LABEL_AIR = 8;

/**
 * The lanes above the columns an arrow runs in when its two ends are more than
 * one column apart: the first LANE_MARGIN above the top of the columns and each
 * later one LANE_GAP above that — a line of label and some air — so two long
 * arrows never share a line and their labels never share a height. The
 * shorter spans take the lower lanes.
 */
export const LANE_MARGIN = 40;
export const LANE_GAP = 40;

/** The air the block keeps between the top lane's label and whatever stands above the block. */
export const LANE_AIR = 20;

/**
 * How an arrow over the top leaves a box with another stacked above it: out of
 * the side edge, LANE_EDGE of the box's height from its top, then LEG_OUT past
 * the column's own edge before it turns up — past the column's edge rather than
 * the box's, because a wider box stacked above would otherwise stand in the
 * leg's way.
 */
export const LANE_EDGE = 0.15;
export const LEG_OUT = 20;

/** The room between two shapes stacked in one column. */
export const STACK_GAP = 40;

/** The rows the shapes no arrow of the call touches go in, below the columns. */
export const FLOW_COLUMNS = 4;
export const FLOW_GAP = 60;

/** How far below everything it has to clear the whole block opens. */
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
const widestLine = (lines: readonly string[]): number =>
  Math.max(0, ...lines.map((line) => line.length)) * CHAR_WIDTH;

/** An arrow's label as the editor draws it: its lines, which it keeps as it finds them. */
export const arrowLabel = (label: string): string =>
  wrapLabel(label, ARROW_WRAP_CHARS).join("\n");

/** How much of a gap an arrow's label takes: its widest line, with no box to pad. */
const arrowLabelWidth = (label: string): number =>
  widestLine(wrapLabel(label, ARROW_WRAP_CHARS));

/**
 * The box a label needs around itself: its words wrapped and measured, with the
 * padding on each side, in the terms of the shape it is bound into. The wrap is
 * the cap, so a rectangle never comes out past MAX_LABEL_WIDTH and an ellipse
 * and a diamond never past their own scaled share of it — a label with more
 * words grows the box downwards instead. A label of nothing needs nothing.
 */
export function labelBox(
  label: string,
  type: ContainerType = "rectangle",
): Size {
  const lines = wrapLabel(label);
  if (lines.length === 0) return { width: 0, height: 0 };
  const width = widestLine(lines) + LABEL_PADDING * 2;
  return {
    width: Math.ceil(width * SHAPE_SCALE[type]),
    height: lines.length * LINE_HEIGHT + LABEL_PADDING * 2,
  };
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
  const label =
    shape.label === undefined
      ? { width: 0, height: 0 }
      : labelBox(shape.label, shape.type);
  return {
    width: Math.max(shape.width ?? DEFAULT_WIDTH, label.width),
    height: Math.max(shape.height ?? DEFAULT_HEIGHT, label.height),
  };
}

/** Where the caller put a shape, when it gave both coordinates; one of the two is not half a position. */
const placedAt = (shape: ShapeInput): Point | undefined =>
  shape.x === undefined || shape.y === undefined
    ? undefined
    : { x: shape.x, y: shape.y };

/** A shape the layout has to find room for, once the call has named and sized it. */
interface Placing {
  /** The name the caller gave it, which an arrow of this call may use. */
  shape: ShapeInput;
  /** The name the pane drew it under. */
  id: string;
  size: Size;
  /** Where the caller put it, when it gave both coordinates. */
  at: Point | undefined;
}

/**
 * The arrows the ranking reads, and the shapes they touch. An arrow counts only
 * where both its ends are shapes the pane is placing: one to a shape the caller
 * placed itself, or to an element already on the board, says nothing about
 * where the columns go. An arrow that would close a cycle is dropped where it
 * is met — it still counts as touching its ends — so the ranks always settle.
 */
function graphOf(
  arrows: readonly ArrowInput[],
  nameOf: ReadonlyMap<string, number>,
  loose: ReadonlySet<number>,
): {
  edges: readonly (readonly [number, number])[];
  touched: ReadonlySet<number>;
} {
  const edges: [number, number][] = [];
  const touched = new Set<number>();
  /** Whether the arrows kept so far already lead from one shape to another. */
  const reaches = (from: number, to: number): boolean => {
    const seen = new Set<number>([from]);
    const queue = [from];
    while (queue.length > 0) {
      const at = queue.pop()!;
      if (at === to) return true;
      for (const [tail, head] of edges) {
        if (tail !== at || seen.has(head)) continue;
        seen.add(head);
        queue.push(head);
      }
    }
    return false;
  };
  for (const arrow of arrows) {
    const from = nameOf.get(arrow.from);
    const to = nameOf.get(arrow.to);
    if (
      from === undefined ||
      to === undefined ||
      !loose.has(from) ||
      !loose.has(to)
    )
      continue;
    touched.add(from);
    touched.add(to);
    if (from === to || reaches(to, from)) continue;
    edges.push([from, to]);
  }
  return { edges, touched };
}

/**
 * How far along the arrows each shape sits: 0 for a shape no arrow enters, and
 * one past the furthest shape that reaches it otherwise, so a shape waits for
 * every arrow into it rather than for the first. The edges hold no cycle, so
 * relaxing them in turn settles every rank.
 */
function ranksOf(
  count: number,
  edges: readonly (readonly [number, number])[],
): number[] {
  const ranks = new Array<number>(count).fill(0);
  for (let pass = 0; pass < edges.length; pass += 1) {
    let moved = false;
    for (const [from, to] of edges) {
      if (ranks[from] + 1 <= ranks[to]) continue;
      ranks[to] = ranks[from] + 1;
      moved = true;
    }
    if (!moved) break;
  }
  return ranks;
}

/** One column's reach across the block. */
interface Extent {
  left: number;
  right: number;
}

/** What the pane worked out about the shapes a call left the position of. */
interface Layout {
  /** Where each shape of the call is drawn, in the order the call lists them. */
  spots: Point[];
  /** The column each shape the pane ranked stands in; a shape it ranked none has none. */
  columns: (number | undefined)[];
  /** Whether each shape stands first in its column, with nothing stacked above it. */
  first: boolean[];
  /** Each column's left and right edge, by rank. */
  extents: Extent[];
  /**
   * The lane each arrow of the call runs in, in the order the call lists them;
   * an arrow the layout leaves straight has none. Lane 0 is nearest the boxes.
   */
  lanes: (number | undefined)[];
  /** Where the first row of boxes opens; the lanes long arrows run in are above it. */
  top: number;
}

/**
 * Where the pane draws the shapes a call left the position of: a column per
 * rank, left to right and as wide as its widest box, each column stacked in the
 * order the call lists its shapes, STACK_GAP apart. A box narrower than its
 * column is centred across it, so the room it leaves is split between its sides
 * and an arrow crossing a gap clears the boxes stacked above and below the one
 * it leaves; a column shorter than the tallest is centred down the block, so
 * the arrows between two columns of different heights run as shallow diagonals
 * rather than one flat and one steep. Two columns stand COLUMN_GAP apart, or as
 * far as the widest label of the arrows drawn across that gap needs. The shapes
 * no arrow of the call touches have no rank, so they go in rows of
 * FLOW_COLUMNS, FLOW_GAP apart, below the columns.
 *
 * An arrow between two shapes more than one column apart runs over the top of
 * the columns, in a lane of its own: the shortest spans take the lanes nearest
 * the boxes, and at equal span the arrow the call lists first.
 *
 * The whole block opens at x = 0, FLOW_MARGIN below the bottom of everything it
 * has to clear — the board's own elements and the shapes this call places
 * itself — or further down when its lanes and the label on the highest one
 * need more, so a shape the pane places lands on nothing and a lane runs
 * through nothing.
 */
function layOut(
  sized: readonly Placing[],
  arrows: readonly ArrowInput[],
  clear: readonly { y: number; height: number }[],
): Layout {
  const spots: Point[] = sized.map(({ at }) => at ?? { x: 0, y: 0 });
  const inColumn: (number | undefined)[] = sized.map(() => undefined);
  const first: boolean[] = sized.map(() => false);

  /** The shapes the pane is placing, under every name an arrow of this call may reach them by. */
  const loose = new Set<number>();
  const nameOf = new Map<string, number>();
  sized.forEach(({ shape, id, at }, index) => {
    if (at === undefined) loose.add(index);
    if (shape.id !== undefined) nameOf.set(shape.id, index);
    nameOf.set(id, index);
  });

  const { edges, touched } = graphOf(arrows, nameOf, loose);
  const ranks = ranksOf(sized.length, edges);

  /** A column per rank, holding its shapes in the order the call lists them. */
  const columns = new Map<number, number[]>();
  for (const index of loose) {
    if (!touched.has(index)) continue;
    const column = columns.get(ranks[index]);
    if (column === undefined) columns.set(ranks[index], [index]);
    else column.push(index);
  }

  /** The rank an arrow's end stands in, when that end is a shape the columns hold. */
  const rankAt = (name: string): number | undefined => {
    const index = nameOf.get(name);
    if (index === undefined || !loose.has(index) || !touched.has(index))
      return undefined;
    return ranks[index];
  };

  /** The arrows that run over the top, shortest span first and at equal span in call order. */
  const over: { index: number; span: number }[] = [];
  arrows.forEach((arrow, index) => {
    const from = rankAt(arrow.from);
    const to = rankAt(arrow.to);
    if (from === undefined || to === undefined) return;
    const span = Math.abs(from - to);
    if (span > 1) over.push({ index, span });
  });
  over.sort((a, b) => a.span - b.span || a.index - b.index);
  const lanes: (number | undefined)[] = arrows.map(() => undefined);
  over.forEach(({ index }, lane) => {
    lanes[index] = lane;
  });

  /**
   * How far the lanes and the label riding the highest one reach above the
   * block: the margin, a gap per further lane, half a line of label and some
   * air. The block opens at least FLOW_MARGIN below what it clears, and this
   * far when the lanes need more, rounded up to a whole pixel.
   */
  const laneRoom =
    over.length === 0
      ? 0
      : LANE_MARGIN + (over.length - 1) * LANE_GAP + LINE_HEIGHT / 2 + LANE_AIR;
  const top =
    clear.length === 0
      ? 0
      : Math.max(...clear.map((box) => box.y + box.height)) +
        Math.max(FLOW_MARGIN, Math.ceil(laneRoom));

  /**
   * The room between the columns of `rank` and the next: enough for the widest
   * label of the arrows drawn straight across it, and never less than the gap
   * two columns have anyway. Only the arrows between those two columns count —
   * an arrow further than one column runs over the top of the rows, so its
   * label never enters a gap, and one inside a column crosses none.
   */
  const gapAfter = (rank: number): number => {
    let widest = 0;
    for (const arrow of arrows) {
      if (arrow.label === undefined) continue;
      const from = rankAt(arrow.from);
      const to = rankAt(arrow.to);
      if (from === undefined || to === undefined) continue;
      if (Math.min(from, to) !== rank || Math.max(from, to) !== rank + 1)
        continue;
      widest = Math.max(widest, arrowLabelRoom(arrowLabelWidth(arrow.label)));
    }
    return Math.max(COLUMN_GAP, widest + ARROW_LABEL_GAP);
  };

  /** How tall a column stands: its boxes, stacked STACK_GAP apart. */
  const stacked = (column: readonly number[]): number =>
    column.reduce((sum, index) => sum + sized[index].size.height, 0) +
    (column.length - 1) * STACK_GAP;
  const deepest = Math.max(0, ...[...columns.values()].map(stacked));

  let left = 0;
  const extents: Extent[] = [];
  for (const rank of [...columns.keys()].sort((a, b) => a - b)) {
    const column = columns.get(rank)!;
    const wide = Math.max(...column.map((index) => sized[index].size.width));
    extents[rank] = { left, right: left + wide };
    let y = top + Math.round((deepest - stacked(column)) / 2);
    column.forEach((index, row) => {
      const { width, height } = sized[index].size;
      spots[index] = { x: left + Math.round((wide - width) / 2), y };
      inColumn[index] = rank;
      first[index] = row === 0;
      y += height + STACK_GAP;
    });
    left += wide + gapAfter(rank);
  }

  let x = 0;
  let y = columns.size === 0 ? top : top + deepest + FLOW_GAP;
  let tallest = 0;
  let inRow = 0;
  for (const index of loose) {
    if (touched.has(index)) continue;
    const { width, height } = sized[index].size;
    spots[index] = { x, y };
    x += width + FLOW_GAP;
    tallest = Math.max(tallest, height);
    inRow += 1;
    if (inRow < FLOW_COLUMNS) continue;
    x = 0;
    y += tallest + FLOW_GAP;
    tallest = 0;
    inRow = 0;
  }
  return { spots, columns: inColumn, first, extents, lanes, top };
}

/**
 * A point `at` along one edge of a box, where an arrow may leave it or land on
 * it: down a left or right edge, across a top or bottom one.
 */
const rightOf = (box: Box, at: number): Point => ({
  x: box.x + box.width,
  y: box.y + box.height * at,
});
const leftOf = (box: Box, at: number): Point => ({
  x: box.x,
  y: box.y + box.height * at,
});
const bottomOf = (box: Box, at: number): Point => ({
  x: box.x + box.width * at,
  y: box.y + box.height,
});
const topOf = (box: Box, at: number): Point => ({
  x: box.x + box.width * at,
  y: box.y,
});

/** How far one box's centre stands from another's, across and down. */
const between = (from: Box, to: Box): { across: number; down: number } => ({
  across: to.x + to.width / 2 - (from.x + from.width / 2),
  down: to.y + to.height / 2 - (from.y + from.height / 2),
});

/**
 * Whether an arrow between the two boxes leaves by a side edge rather than by
 * the top or the bottom: the larger of the two gaps between the boxes' centres
 * decides, so an arrow to a box beside this one leaves sideways and one to a
 * box under it leaves downwards.
 */
function sideways(from: Box, to: Box): boolean {
  const { across, down } = between(from, to);
  return Math.abs(across) >= Math.abs(down);
}

/**
 * Where an arrow leaves one box and where it lands on the other: out of the
 * edge that faces the other box and into the edge facing back, `at` along both
 * of them, so the arrow runs across the room between them rather than over
 * either box.
 */
function facing(
  from: Box,
  to: Box,
  at: number = EDGE_MIDDLE,
): { start: Point; end: Point } {
  const { across, down } = between(from, to);
  if (sideways(from, to)) {
    return across >= 0
      ? { start: rightOf(from, at), end: leftOf(to, at) }
      : { start: leftOf(from, at), end: rightOf(to, at) };
  }
  return down >= 0
    ? { start: bottomOf(from, at), end: topOf(to, at) }
    : { start: topOf(from, at), end: bottomOf(to, at) };
}

/**
 * An arrow's label as the editor draws it beside a run that leaves it `room`:
 * its widest wrapped line, or the room and as many lines as re-wrapping into
 * it takes, since the editor re-wraps a bound label wider than the room its
 * arrow leaves. A label of nothing takes nothing.
 */
function labelAsDrawn(label: string | undefined, room: number): Size {
  if (label === undefined) return { width: 0, height: 0 };
  const lines = wrapLabel(label, ARROW_WRAP_CHARS);
  const width = widestLine(lines);
  if (width === 0) return { width: 0, height: 0 };
  if (width <= room) return { width, height: lines.length * LINE_HEIGHT };
  return { width: room, height: Math.ceil(width / room) * LINE_HEIGHT };
}

/**
 * How far off the middle of their facing edges the two runs of an opposite
 * pair stand, as a fraction of the shorter edge, so that each run passes
 * LABEL_AIR clear of the other run's label and the two labels stand LABEL_AIR
 * clear of each other. The runs are `2δE` apart along the edges; a run clears
 * the other's axis-aligned label box when that beats half the label's extent
 * along the edge plus the run's slope times half its extent across it, and the
 * labels clear each other when it beats half of both their extents along the
 * edge. Down a side edge the extent along it is a label's height and the slope
 * `dy / dx`; across a top or bottom edge it is the width and the slope
 * `dx / dy`, the two labels then side by side. The offset is never less than
 * the near and far fractions give and never more than PAIR_MOST.
 */
function pairOffset(
  from: Box,
  to: Box,
  first: string | undefined,
  second: string | undefined,
): number {
  const { start, end } = facing(from, to);
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const a = labelAsDrawn(
    first,
    Math.max(ARROW_LABEL_FLOOR, ARROW_LABEL_FRACTION * dx),
  );
  const b = labelAsDrawn(
    second,
    Math.max(ARROW_LABEL_FLOOR, ARROW_LABEL_FRACTION * dx),
  );
  let need: number;
  let edge: number;
  if (sideways(from, to)) {
    const slope = dx > 0 ? dy / dx : 0;
    need = Math.max(
      a.height / 2 + (slope * a.width) / 2,
      b.height / 2 + (slope * b.width) / 2,
      (a.height + b.height) / 2,
    );
    edge = Math.min(from.height, to.height);
  } else {
    const slope = dy > 0 ? dx / dy : 0;
    need = Math.max(
      a.width / 2 + (slope * a.height) / 2,
      b.width / 2 + (slope * b.height) / 2,
      (a.width + b.width) / 2,
    );
    edge = Math.min(from.width, to.width);
  }
  return Math.min(
    PAIR_MOST,
    Math.max(PAIR_LEAST, (need + LABEL_AIR) / (2 * edge)),
  );
}

/** An ordered pair of element ids, as a key a map can hold. */
const pairKey = (from: string, to: string): string => `${from}\u0000${to}`;

/**
 * Where along its facing edges each arrow of a call attaches: the middle,
 * unless the call also draws the arrow back between the same two elements. Then
 * the direction the call lists first stands off the middle one way and the
 * other direction the other way, by what the pair's two labels need, so the two
 * are parallel and their labels sit apart rather than on each other. A pair
 * over the top stands off by the near and far fractions as they are, its
 * labels riding two different lanes. Both ends of one arrow take the same
 * fraction, so it stays the straight run it was; a third arrow of a pair takes
 * the fraction of its direction.
 */
function edgeFractions(
  ends: readonly (readonly [Box, Box])[],
  labels: readonly (string | undefined)[],
  lanes: readonly (number | undefined)[],
): number[] {
  /** The first arrow the call lists in each direction, by the direction's key. */
  const first = new Map<string, number>();
  ends.forEach(([from, to], index) => {
    const key = pairKey(from.id, to.id);
    if (!first.has(key)) first.set(key, index);
  });
  /** How far off the middle each pair's runs stand, by the pair's unordered key. */
  const offsets = new Map<string, number>();
  return ends.map(([from, to]) => {
    const there = pairKey(from.id, to.id);
    const back = pairKey(to.id, from.id);
    if (from.id === to.id || !first.has(back)) return EDGE_MIDDLE;
    const pair = from.id < to.id ? there : back;
    /** The direction the call listed first, which takes the near side. */
    const lead = first.get(there)! < first.get(back)! ? there : back;
    let offset = offsets.get(pair);
    if (offset === undefined) {
      const leading = first.get(lead)!;
      const trailing = first.get(lead === there ? back : there)!;
      const [P, Q] = ends[leading];
      offset =
        lanes[leading] === undefined
          ? pairOffset(P, Q, labels[leading], labels[trailing])
          : PAIR_LEAST;
      offsets.set(pair, offset);
    }
    return lead === there ? EDGE_MIDDLE - offset : EDGE_MIDDLE + offset;
  });
}

/** An arrow's run of points, in the editor's own terms: pairs it brands as local to the element. */
type ArrowPoints = ExcalidrawLinearElement["points"];

/** Where an arrow starts, how far it reaches, and the run it takes to get there. */
interface Run {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The bends, for an arrow that takes more than a straight line; the editor draws two points otherwise. */
  points?: ArrowPoints;
}

/** Straight from one facing edge to the other, which is every arrow the layout leaves alone. */
function straightRun(from: Box, to: Box, at: number): Run {
  const { start, end } = facing(from, to, at);
  return {
    x: start.x,
    y: start.y,
    width: end.x - start.x,
    height: end.y - start.y,
  };
}

/**
 * A run through `through`, in the editor's own terms: its origin at the first
 * point, every point measured from there, and its width and height the reach
 * of the whole run.
 */
function runThrough(through: readonly Point[]): Run {
  const [origin] = through;
  const across = through.map((point) => point.x);
  const down = through.map((point) => point.y);
  return {
    x: origin.x,
    y: origin.y,
    width: Math.max(...across) - Math.min(...across),
    height: Math.max(...down) - Math.min(...down),
    points: through.map((point) => [
      point.x - origin.x,
      point.y - origin.y,
    ]) as unknown as ArrowPoints,
  };
}

/**
 * Up out of the source's top edge, along `lane`, and down into the target's:
 * four points, for an arrow over the top whose two ends both stand first in
 * their columns, so the legs rise through nothing. `at` is the fraction across
 * both top edges — the middle, or the near and far fractions of an opposite
 * pair, so the two halves of a pair never share a leg. The editor puts the
 * label of an even count of points on the middle segment, which here is the
 * lane.
 */
function laneRun(from: Box, to: Box, lane: number, at: number): Run {
  const start = topOf(from, at);
  const end = topOf(to, at);
  return runThrough([
    start,
    { x: start.x, y: lane },
    { x: end.x, y: lane },
    end,
  ]);
}

/**
 * Out of the side of the source that faces the target, LANE_EDGE down it, along
 * to LEG_OUT past the source's column, up to `lane`, across, down the gap beside
 * the target's column to LANE_EDGE down the target, and in through its facing
 * side: six points, for an arrow over the top with a box stacked above either
 * end, so both legs run in the gaps between the columns rather than up through
 * the boxes above the ends. The count is even and the lane is again the middle
 * segment, so the label rides on it. Two arrows whose legs drop into the same
 * gap share the leg's x: one trunk, up to two lanes.
 */
function gapRun(
  from: Box,
  to: Box,
  out: Extent,
  into: Extent,
  lane: number,
): Run {
  const rightwards = into.left > out.left;
  const start = rightwards ? rightOf(from, LANE_EDGE) : leftOf(from, LANE_EDGE);
  const end = rightwards ? leftOf(to, LANE_EDGE) : rightOf(to, LANE_EDGE);
  const up = rightwards ? out.right + LEG_OUT : out.left - LEG_OUT;
  const down = rightwards ? into.left - LEG_OUT : into.right + LEG_OUT;
  return runThrough([
    start,
    { x: up, y: start.y },
    { x: up, y: lane },
    { x: down, y: lane },
    { x: down, y: end.y },
    end,
  ]);
}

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
 * position of goes in the columns the pane opens below `existing`, ranked by
 * the call's own arrows.
 */
export function buildSkeleton(
  input: AddInput,
  existing: readonly Box[],
  options: SkeletonOptions = {},
): SkeletonOutcome {
  const shapes = input.shapes ?? [];
  const arrows = input.arrows ?? [];
  if (shapes.length === 0 && arrows.length === 0)
    return { ok: false, code: "EMPTY" };

  const { by, taken = [] } = options;
  const custom = by === undefined || by === "" ? undefined : { by };
  const onCanvas = new Map(existing.map((box) => [box.id, box]));
  /** Every id in play: what the canvas has spoken for and what this call has claimed. */
  const claimed = new Set<string>([...onCanvas.keys(), ...taken]);
  /** What the caller called a shape, against the box the call actually draws. */
  const drawn = new Map<string, Box>();
  /** The column the pane put each shape it ranked in, by the id it drew it under. */
  const inColumn = new Map<string, number>();
  /** The shapes standing first in their column, by the id the pane drew them under. */
  const atTop = new Set<string>();
  const skeletons: ExcalidrawElementSkeleton[] = [];
  const ids: string[] = [];

  // Every shape's id and box, worked out before anything is laid out: the
  // layout ranks the shapes by the call's arrows, which name them by id, and
  // the columns it opens have to clear the shapes the call places itself.
  const sized: Placing[] = shapes.map((shape) => {
    const seed = slug(shape.id ?? shape.label ?? "") || shape.type;
    const id = freeId(seed, (candidate) => claimed.has(candidate));
    claimed.add(id);
    return { shape, id, size: shapeBox(shape), at: placedAt(shape) };
  });
  const { spots, columns, first, extents, lanes, top } = layOut(sized, arrows, [
    ...existing,
    ...sized.flatMap(({ size, at }) =>
      at === undefined ? [] : [{ y: at.y, height: size.height }],
    ),
  ]);

  for (const [index, { shape, id, size }] of sized.entries()) {
    const { width, height } = size;
    const spot = spots[index];
    const strokeColor = shape.strokeColor ?? DEFAULT_STROKE;
    if (shape.type === "text") {
      // A text element carries its own words and is measured from them, so it
      // takes no box of its own and no fill.
      skeletons.push({
        type: "text",
        id,
        x: spot.x,
        y: spot.y,
        text: shape.label ?? "",
        strokeColor,
        customData: custom,
      });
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
    if (shape.id !== undefined)
      drawn.set(shape.id, { id, x: spot.x, y: spot.y, width, height });
    drawn.set(id, { id, x: spot.x, y: spot.y, width, height });
    if (columns[index] !== undefined) inColumn.set(id, columns[index]);
    if (first[index]) atTop.add(id);
    ids.push(id);
  }

  /** A named endpoint: the shape this call draws first, then what the board already holds. */
  const endpoint = (name: string): Box | undefined =>
    drawn.get(name) ?? onCanvas.get(name);

  const unknown = arrows.flatMap((arrow) =>
    [arrow.from, arrow.to].filter((name) => endpoint(name) === undefined),
  );
  if (unknown.length > 0)
    return { ok: false, code: "UNKNOWN_ID", unknown: [...new Set(unknown)] };

  const ends = arrows.map(
    (arrow) => [endpoint(arrow.from)!, endpoint(arrow.to)!] as const,
  );
  const fractions = edgeFractions(
    ends,
    arrows.map((arrow) => arrow.label),
    lanes,
  );

  /** The reach of the column the pane put a box in; the layout gave every box with a lane one. */
  const columnOf = (box: Box): Extent => extents[inColumn.get(box.id)!];

  const carried = new Set<string>();
  for (const [index, arrow] of arrows.entries()) {
    const [from, to] = ends[index];
    for (const box of [from, to])
      if (!drawn.has(box.id) && onCanvas.has(box.id)) carried.add(box.id);
    // An arrow across more than one column would run through every box between
    // its ends, so the layout gave it a lane over the top of the columns: four
    // points when both ends stand first in their columns, six through the gaps
    // beside the columns when a box is stacked above either end.
    const lane = lanes[index];
    let run: Run;
    if (lane === undefined) run = straightRun(from, to, fractions[index]);
    else {
      const along = top - LANE_MARGIN - lane * LANE_GAP;
      run =
        atTop.has(from.id) && atTop.has(to.id)
          ? laneRun(from, to, along, fractions[index])
          : gapRun(from, to, columnOf(from), columnOf(to), along);
    }
    const id = freeId(`arrow-${from.id}-${to.id}`, (candidate) =>
      claimed.has(candidate),
    );
    claimed.add(id);
    // An arrow's label has no box around it, so it is wrapped short and drawn
    // as its own lines; a label of nothing but spaces leaves the arrow bare.
    const label = arrow.label === undefined ? "" : arrowLabel(arrow.label);
    skeletons.push({
      type: "arrow",
      id,
      ...run,
      strokeColor: DEFAULT_STROKE,
      start: { id: from.id },
      end: { id: to.id },
      customData: custom,
      ...(label === "" ? {} : { label: { text: label } }),
    });
    ids.push(id);
  }

  return { ok: true, skeletons, carried: [...carried], ids };
}
