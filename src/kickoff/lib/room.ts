// The room's state and the rules that move it: what a launch is, what each
// pane's slot holds, which changes count as a change (the revision an agent
// reads to tell whether the room moved), and how the whole room is written to
// and read back from one storage key. Nothing here knows about React or the
// browser; store.tsx puts this behind an external store.

/** The panes a launch can have, in the order the room lays them out. */
export const SURFACE_IDS = ["brief", "diagram", "page", "plan"] as const;

export type SurfaceId = (typeof SURFACE_IDS)[number];

/** The title a pane carries in its header, in the room's header and in the panel. */
export const SURFACE_TITLE: Record<SurfaceId, string> = {
  brief: "Brief",
  diagram: "Diagram",
  page: "Page",
  plan: "Plan",
};

export const isSurfaceId = (value: unknown): value is SurfaceId =>
  typeof value === "string" &&
  (SURFACE_IDS as readonly string[]).includes(value);

/** The room with every pane on it. */
export const ROOM_ROUTE = "/kickoff";

/** Where a pane has a page of its own: `/kickoff/brief`. */
export const paneRoute = (surface: SurfaceId): string =>
  `${ROOM_ROUTE}/${surface}`;

/** One document, one key: the whole room is saved and restored together. */
export const STORAGE_KEY = "kickoff:v1";

/** Bumped when the stored shape changes; a stored value of another version is discarded. */
export const ROOM_VERSION = 1;

/** Edit records kept; the oldest are dropped first. */
export const MAX_EDITS = 200;

/** How long after a change the room writes `kickoff:v1`. */
export const WRITE_DELAY_MS = 500;

/** The launch the room holds: what the header names and the snapshot reports. */
export interface Launch {
  name: string;
  createdAt: number;
}

/** What a caller changed in a surface: the pane header shows the latest as "by · summary". */
export interface EditRecord {
  at: number;
  surface: SurfaceId;
  /** The machine agent named by `as`, or the browser's agent. */
  by: string;
  summary: string;
}

/** The two column counts the room lays out for: twelve from 1200px, one below. */
export type BreakpointKey = "lg" | "sm";

/** One pane's box in grid units; `i` is the surface id. */
export interface PaneBox {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type RoomLayout = Partial<Record<BreakpointKey, PaneBox[]>>;

/** Grid units of the default pane: half the width and twelve rows from 1200px, the full width stacked below. */
const DEFAULT_BOX = { lg: { w: 6, h: 12 }, sm: { w: 1, h: 10 } } as const;

/** Column counts the room lays out for. */
export const ROOM_COLS: Record<BreakpointKey, number> = { lg: 12, sm: 1 };

/**
 * Where the panes sit before anyone moves them: two to a row from 1200px, with
 * an odd last pane taking the full width, and one to a row stacked below.
 */
export function defaultLayout(
  ids: readonly SurfaceId[],
  breakpoint: BreakpointKey,
): PaneBox[] {
  const { w, h } = DEFAULT_BOX[breakpoint];
  if (breakpoint === "sm")
    return ids.map((id, index) => ({ i: id, x: 0, y: index * h, w, h }));
  return ids.map((id, index) => {
    const alone = index === ids.length - 1 && ids.length % 2 === 1;
    return {
      i: id,
      x: alone ? 0 : (index % 2) * w,
      y: Math.floor(index / 2) * h,
      w: alone ? ROOM_COLS.lg : w,
      h,
    };
  });
}

/** Two layouts are the same when every pane sits in the same box, whatever else the grid put on them. */
export const sameBoxes = (
  a: readonly PaneBox[],
  b: readonly PaneBox[],
): boolean =>
  a.length === b.length &&
  a.every((box, index) => {
    const other = b[index];
    return (
      box.i === other.i &&
      box.x === other.x &&
      box.y === other.y &&
      box.w === other.w &&
      box.h === other.h
    );
  });

/** The pane an agent pointed at, and how many times it has pointed: that pane pulses on every move. */
export interface Pulse {
  at: SurfaceId;
  n: number;
}

export interface RoomState {
  version: typeof ROOM_VERSION;
  launch: Launch | null;
  layout: RoomLayout;
  focused: SurfaceId | null;
  /** Each surface's slot, in the shape that surface serialises. */
  surfaces: Partial<Record<SurfaceId, unknown>>;
  edits: readonly EditRecord[];
  /** Moves by one on every change to any surface, from any caller. */
  revision: number;
  /** The pane `kickoff.focus_pane` pointed at, or null while no agent has; viewport only, never stored. */
  pulse: Pulse | null;
  /**
   * Moves by one every time a page replaces its room with a stored one. Each
   * pane keys its editor on it, so an editor opens again on the slot that just
   * landed rather than holding the document it was drawn from. Viewport only,
   * never stored.
   */
  generation: number;
  /** False until localStorage has been read after mount; the first render matches the server. */
  hydrated: boolean;
}

export const EMPTY_ROOM: RoomState = {
  version: ROOM_VERSION,
  launch: null,
  layout: {},
  focused: null,
  surfaces: {},
  edits: [],
  revision: 0,
  pulse: null,
  generation: 0,
  hydrated: false,
};

/** The name the sample launch carries in the header and in the snapshot. */
export const SAMPLE_LAUNCH_NAME = "Aurora launch week";

/** True while nothing has been written in any pane: the empty room, whatever the layout is. */
export const isEmptyRoom = (state: RoomState): boolean =>
  state.launch === null &&
  state.edits.length === 0 &&
  Object.values(state.surfaces).every((slot) => slot === undefined);

export type RoomAction =
  | { type: "hydrate"; state: RoomState | null }
  /** The room one page's own write left under the key; that page takes what it merged into. */
  | { type: "merged"; state: RoomState }
  /** The person loaded the sample launch; each surface's slot comes from its own sample. */
  | {
      type: "load-sample";
      name?: string;
      samples: Partial<Record<SurfaceId, unknown>>;
      now: number;
    }
  /** The person started over; the room and its key go. */
  | { type: "reset" }
  | { type: "focus"; surface: SurfaceId | null; pulse?: boolean }
  | { type: "layout"; breakpoint: BreakpointKey; boxes: PaneBox[] }
  | { type: "reset-layout" }
  /** A surface serialised itself after a change in its editor. */
  | { type: "touch"; surface: SurfaceId; state: unknown }
  /** A tool changed a surface: the record for the pane header and the feed, with the slot it left behind. */
  | { type: "edit"; surface: SurfaceId; record: EditRecord; state?: unknown };

/** Deep value equality over the JSON a slot is made of; a slot that came back the same is not a change. */
export const sameSlot = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    // A slot that will not stringify (a cycle, a function) is treated as changed.
    return false;
  }
};

const withEdit = (
  edits: readonly EditRecord[],
  record: EditRecord,
): EditRecord[] => [...edits, record].slice(-MAX_EDITS);

export function reduce(state: RoomState, action: RoomAction): RoomState {
  switch (action.type) {
    case "hydrate":
      // A page that had already read its key is reading it again, so the
      // generation moves and the editors keyed on it open on what just landed.
      // The first read after mount moves nothing: no editor has drawn yet.
      return {
        ...(action.state ?? EMPTY_ROOM),
        pulse: state.pulse,
        generation: state.hydrated ? state.generation + 1 : state.generation,
        hydrated: true,
      };
    case "merged":
      // The room a page holding one editor has just written: the launch, the
      // layout, the focus and the three slots it left alone as the key held
      // them, beside its own slot and the records it appended. Its editors are
      // holding that slot already, so the generation stays where it is and none
      // of them opens again.
      return {
        ...action.state,
        pulse: state.pulse,
        generation: state.generation,
        hydrated: true,
      };
    case "load-sample": {
      const surfaces: Partial<Record<SurfaceId, unknown>> = {};
      for (const id of SURFACE_IDS)
        if (action.samples[id] !== undefined) surfaces[id] = action.samples[id];
      return {
        ...state,
        launch: {
          name: action.name ?? SAMPLE_LAUNCH_NAME,
          createdAt: action.now,
        },
        surfaces,
        edits: [],
        revision: state.revision + 1,
      };
    }
    case "reset":
      return {
        ...EMPTY_ROOM,
        pulse: state.pulse,
        generation: state.generation,
        hydrated: true,
      };
    case "focus": {
      // The pulse names the pane an agent pointed at, so a person putting their
      // own pointer or keyboard in a pane leaves it where it is and no pane
      // pulses under their hand.
      const pulse =
        action.pulse === true && action.surface !== null
          ? { at: action.surface, n: (state.pulse?.n ?? 0) + 1 }
          : state.pulse;
      if (state.focused === action.surface && pulse === state.pulse)
        return state;
      return { ...state, focused: action.surface, pulse };
    }
    case "layout": {
      const current = state.layout[action.breakpoint];
      if (current !== undefined && sameBoxes(current, action.boxes))
        return state;
      return {
        ...state,
        layout: { ...state.layout, [action.breakpoint]: action.boxes },
      };
    }
    case "reset-layout":
      return Object.keys(state.layout).length === 0
        ? state
        : { ...state, layout: {} };
    case "touch": {
      if (sameSlot(state.surfaces[action.surface], action.state)) return state;
      return {
        ...state,
        surfaces: { ...state.surfaces, [action.surface]: action.state },
        revision: state.revision + 1,
      };
    }
    case "edit": {
      const surfaces =
        action.state === undefined
          ? state.surfaces
          : { ...state.surfaces, [action.surface]: action.state };
      return {
        ...state,
        surfaces,
        edits: withEdit(state.edits, action.record),
        revision: state.revision + 1,
      };
    }
  }
}

/** The latest record for a surface, for its pane header. */
export const lastEdit = (
  state: RoomState,
  surface: SurfaceId,
): EditRecord | null => {
  for (let i = state.edits.length - 1; i >= 0; i -= 1)
    if (state.edits[i].surface === surface) return state.edits[i];
  return null;
};

/** Every caller that has changed something, most recent first: the room's workers. */
export function workersOf(state: RoomState): string[] {
  const seen: string[] = [];
  for (let i = state.edits.length - 1; i >= 0; i -= 1) {
    const by = state.edits[i].by;
    if (!seen.includes(by)) seen.push(by);
  }
  return seen;
}

// ---- codec -----------------------------------------------------------------

/** What goes into `kickoff:v1`: the room without the viewport-only fields. */
export function serialize(state: RoomState): string {
  const { version, launch, layout, focused, surfaces, edits, revision } = state;
  return JSON.stringify({
    version,
    launch,
    layout,
    focused,
    surfaces,
    edits,
    revision,
  });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const num = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const box = (value: unknown): PaneBox | null => {
  if (!isRecord(value) || typeof value.i !== "string") return null;
  return {
    i: value.i,
    x: num(value.x),
    y: num(value.y),
    w: num(value.w, 1),
    h: num(value.h, 1),
  };
};

const boxes = (value: unknown): PaneBox[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const kept = value.map(box).filter((item): item is PaneBox => item !== null);
  return kept.length === 0 ? undefined : kept;
};

const record = (value: unknown): EditRecord | null => {
  if (!isRecord(value) || !isSurfaceId(value.surface)) return null;
  if (typeof value.by !== "string" || typeof value.summary !== "string")
    return null;
  return {
    at: num(value.at),
    surface: value.surface,
    by: value.by,
    summary: value.summary,
  };
};

/**
 * The room a stored value holds, or null when there is none, when it cannot be
 * read, or when it was written by another version — the room then starts empty
 * and replaces the value on the next change.
 */
export function deserialize(raw: string | null): RoomState | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== ROOM_VERSION) return null;

  const launch =
    isRecord(parsed.launch) && typeof parsed.launch.name === "string"
      ? { name: parsed.launch.name, createdAt: num(parsed.launch.createdAt) }
      : null;

  const layout: RoomLayout = {};
  if (isRecord(parsed.layout)) {
    for (const key of ["lg", "sm"] as const) {
      const kept = boxes(parsed.layout[key]);
      if (kept) layout[key] = kept;
    }
  }

  const surfaces: Partial<Record<SurfaceId, unknown>> = {};
  if (isRecord(parsed.surfaces)) {
    for (const id of SURFACE_IDS)
      if (parsed.surfaces[id] !== undefined) surfaces[id] = parsed.surfaces[id];
  }

  const edits = Array.isArray(parsed.edits)
    ? parsed.edits
        .map(record)
        .filter((item): item is EditRecord => item !== null)
        .slice(-MAX_EDITS)
    : [];

  return {
    version: ROOM_VERSION,
    launch,
    layout,
    focused: isSurfaceId(parsed.focused) ? parsed.focused : null,
    surfaces,
    edits,
    revision: num(parsed.revision),
    pulse: null,
    // The page reading this value carries its own; `hydrate` keeps that one.
    generation: 0,
    hydrated: true,
  };
}
