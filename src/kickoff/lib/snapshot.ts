// One read of the whole launch room. Every pane is asked for its own summary at
// call time — never a cached copy — and every summary is cut to a bound before
// it leaves, so a room with a two-hundred-shape diagram in it still answers in
// a few kilobytes and an agent can plan across four panes in one call.
import { workersOf, type RoomState, type SurfaceId } from "./room";
import {
  NOT_READY_SUMMARY,
  type NotReadySummary,
  type Surface,
  type SurfaceHandles,
  type SurfaceSummary,
} from "./surface";
import { withheldNames } from "./catalog";

/**
 * How much of each list a summary may carry, and how long a string in it may
 * be. A list this table does not name is cut to `list`.
 */
export const SNAPSHOT_BOUNDS = {
  headings: 40,
  labels: 60,
  blocks: 100,
  events: 50,
  list: 100,
  text: 120,
} as const;

/** What the Brief pane reports. */
export interface BriefSummary extends SurfaceSummary {
  headings: Array<{ level: number; text: string }>;
  words: number;
  signedOff: boolean;
}

/** What the Diagram pane reports. */
export interface DiagramSummary extends SurfaceSummary {
  count: number;
  bounds: { x: number; y: number; width: number; height: number } | null;
  labels: string[];
}

/** What the Page pane reports. */
export interface PageSummary extends SurfaceSummary {
  title: string;
  blocks: Array<{ id: string; type: string }>;
  published: boolean;
}

/** What the Plan pane reports. */
export interface PlanSummary extends SurfaceSummary {
  events: Array<{ id: string; title: string; start: string }>;
}

export interface RoomSnapshot {
  launch: { name: string } | null;
  focused: SurfaceId | null;
  revision: number;
  /** Everyone who has written in this room, most recent first. */
  workers: string[];
  /** Capabilities this page never registers. */
  withheld: string[];
  surfaces: Record<string, SurfaceSummary | NotReadySummary>;
}

/**
 * What one answer may weigh. The per-list bounds alone admit several times this
 * — every list full, every string at its own limit — so a room that large has
 * its lists cut further, round by round, until the whole answer is under it.
 */
export const SNAPSHOT_MAX_BYTES = 16 * 1024;

/** The tightest round; a list cut below this carries too little to be worth another. */
const MIN_SCALE = 1 / 16;

/**
 * How deep a summary is walked. A pane's summary is a shallow report — a few
 * lists of short rows — so anything below this is a document that got in by
 * mistake, and the snapshot cuts it rather than carrying it.
 */
export const SNAPSHOT_MAX_DEPTH = 8;

const cut = (text: string): string =>
  text.length > SNAPSHOT_BOUNDS.text
    ? `${text.slice(0, SNAPSHOT_BOUNDS.text - 1)}…`
    : text;

/** The answer's weight as the caller receives it. */
const weigh = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

// Only the table's own keys count: a summary field named `toString` or
// `constructor` would otherwise find an inherited function through the
// prototype chain and cut its list to nothing.
const limitFor = (key: string, scale: number): number => {
  const limit = Object.hasOwn(SNAPSHOT_BOUNDS, key)
    ? SNAPSHOT_BOUNDS[key as keyof typeof SNAPSHOT_BOUNDS]
    : SNAPSHOT_BOUNDS.list;
  return Math.max(1, Math.round(limit * scale));
};

/**
 * A summary cut to its bounds: lists to their count, strings to their length.
 * `scale` is the round the whole answer is on; at 1 every list keeps the count
 * the table names.
 */
export function boundSummary(
  summary: SurfaceSummary | NotReadySummary,
  scale = 1,
): SurfaceSummary | NotReadySummary {
  return bound(summary, "list", 0, new Set(), scale) as
    SurfaceSummary | NotReadySummary;
}

/**
 * One value, cut to what the snapshot may carry. `open` holds the objects on
 * the way down, so a summary that points back at itself — an editor's scene
 * graph, a plan event that carries its own calendar — is answered as null at
 * the point it turns back, rather than taking the call down with it.
 */
function bound(
  value: unknown,
  key: string,
  depth: number,
  open: Set<object>,
  scale: number,
): unknown {
  if (typeof value === "string") return cut(value);
  if (value === null || typeof value !== "object") return value;
  if (depth >= SNAPSHOT_MAX_DEPTH || open.has(value)) return null;
  open.add(value);
  const kept = Array.isArray(value)
    ? value
        .slice(0, limitFor(key, scale))
        .map((item) => bound(item, key, depth + 1, open, scale))
    : Object.fromEntries(
        Object.entries(value).map(([name, inner]) => [
          name,
          bound(inner, name, depth + 1, open, scale),
        ]),
      );
  open.delete(value);
  return kept;
}

/**
 * The whole room as data: the launch, the pane the person is in, every pane's
 * bounded summary, who has written in it, the revision that moves on every
 * change, and what this page withholds. Every pane is read once, at the moment
 * of the call; the rounds that fit the answer to its ceiling cut what came
 * back, they never ask an editor twice.
 */
export function snapshotOf(
  state: RoomState,
  surfaces: readonly Surface[],
  handles: SurfaceHandles,
): RoomSnapshot {
  const summaries: Record<string, SurfaceSummary | NotReadySummary> = {};
  for (const surface of surfaces) {
    const handle = handles.get(surface.id);
    summaries[surface.id] =
      handle === undefined ? NOT_READY_SUMMARY : handle.summary();
  }
  const room = {
    launch: state.launch === null ? null : { name: state.launch.name },
    focused: state.focused,
    revision: state.revision,
    workers: workersOf(state),
    withheld: withheldNames(surfaces),
    surfaces: summaries,
  };

  // The same walk bounds the whole answer, so the room's own lists — everyone
  // who has written in it, what it withholds — are cut like a pane's.
  const fit = (scale: number): RoomSnapshot =>
    bound(room, "list", 0, new Set(), scale) as RoomSnapshot;
  let scale = 1;
  let snapshot = fit(scale);
  while (weigh(snapshot) >= SNAPSHOT_MAX_BYTES && scale > MIN_SCALE) {
    scale /= 2;
    snapshot = fit(scale);
  }
  return snapshot;
}
