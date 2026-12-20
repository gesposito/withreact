// The tracker model: a pure reducer over items, their notes and the sprint,
// plus the transition table, the sample tracker and the localStorage codec.
// Nothing here knows about React or WebMCP; the store and the tools both
// dispatch these actions, and the tools ask `validate` first so an invalid
// transition becomes a typed error instead of a silent no-op.

export const STATUSES = [
  "inbox",
  "in_progress",
  "review",
  "blocked",
  "approved",
  "done",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  inbox: "Inbox",
  in_progress: "In progress",
  review: "In review",
  blocked: "Blocked",
  approved: "Approved",
  done: "Done",
};

/** The queue's lanes in display order: what is moving, what waits on the human, the backlog, then what is finished. */
export const LANES: readonly Status[] = [
  "in_progress",
  "review",
  "blocked",
  "inbox",
  "approved",
  "done",
];

export const PRIORITIES = [1, 2, 3] as const;
export type Priority = (typeof PRIORITIES)[number];

/** `P1` is the highest. */
export const PRIORITY_LABEL: Record<Priority, string> = {
  1: "P1",
  2: "P2",
  3: "P3",
};
export const PRIORITY_TITLE: Record<Priority, string> = {
  1: "Urgent",
  2: "Normal",
  3: "Low",
};

export const ACTOR_KINDS = ["human", "agent", "machine"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

/** Who did something: the human at the UI, the browser's agent, or a machine agent reaching the open tab through DevTools. */
export interface Actor {
  kind: ActorKind;
  name: string;
}

/** The one human at the keyboard. */
export const HUMAN: Actor = { kind: "human", name: "You" };

export const NOTE_KINDS = [
  "progress",
  "review",
  "block",
  "unblock",
  "decision",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export interface Note {
  id: string;
  at: number;
  by: Actor;
  text: string;
  kind: NoteKind;
}

export interface Item {
  id: string;
  title: string;
  detail: string;
  priority: Priority;
  status: Status;
  assignee: Actor | null;
  notes: Note[];
  /** Set while the item is blocked, cleared by unblock. */
  blockedReason: string | null;
  /** The site-relative route of the app where this item's work happens, or null. */
  app: string | null;
  createdBy: Actor;
  createdAt: number;
  updatedAt: number;
  /** Set by close, cleared by reopen. */
  closedAt: number | null;
}

export interface RunningSprint {
  name: string;
  startedAt: number;
  minutes: number;
}

/** The sprint in progress, or null between sprints. */
export type Sprint = RunningSprint | null;

export interface TrackerState {
  items: Item[];
  sprint: Sprint;
  /** Bumped on every change a tool or the human makes to the tracker's content. */
  revision: number;
  /** Item ids are `t<counter>`; the counter survives reloads so ids stay unique per tracker. */
  nextId: number;
  /** Note ids are `n<counter>`, one counter across every item. */
  nextNoteId: number;
  /** False until localStorage was read on the client (the server renders an empty tracker). */
  hydrated: boolean;
}

export const STORAGE_KEY = "handoff-tracker:v1";

export const EMPTY_TRACKER: TrackerState = {
  items: [],
  sprint: null,
  revision: 0,
  nextId: 1,
  nextNoteId: 1,
  hydrated: false,
};

/** The longest sprint the header's form accepts, in minutes. */
export const MAX_SPRINT_MINUTES = 480;

/** Whole minutes inside the model's bounds: the clock the header counts down can only be one of these. */
const clampSprintMinutes = (minutes: number): number =>
  Math.max(1, Math.min(MAX_SPRINT_MINUTES, Math.round(minutes)));

/** The longest app link the model accepts. */
export const MAX_APP_LENGTH = 200;

export const isStatus = (value: unknown): value is Status =>
  STATUSES.includes(value as Status);
export const isPriority = (value: unknown): value is Priority =>
  PRIORITIES.includes(value as Priority);
export const isActorKind = (value: unknown): value is ActorKind =>
  ACTOR_KINDS.includes(value as ActorKind);
export const isNoteKind = (value: unknown): value is NoteKind =>
  NOTE_KINDS.includes(value as NoteKind);
export const isActor = (value: unknown): value is Actor =>
  !!value &&
  typeof value === "object" &&
  isActorKind((value as Actor).kind) &&
  typeof (value as Actor).name === "string";

// ---- the app link ----------------------------------------------------------

/** `mailto:`, `https:`: anything an agent could use to send a reader off the site. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The characters a URL never carries literally: the parser reads a backslash
 * as a slash and drops tab, LF and CR before parsing, so `/\host` and
 * `/<tab>/host` both address a host once resolved.
 */
const REWRITTEN = /[\\\t\n\r]/;

/** The origin a candidate is resolved against; anything that leaves it addresses another site. */
const PROBE_ORIGIN = "https://probe.invalid";

/**
 * Whether `app` is a route on this site: one leading slash, no scheme, no `//`
 * anywhere (which would be protocol-relative), none of the characters the URL
 * parser rewrites, at most 200 characters — and, the check that decides it,
 * resolving against an origin without leaving it. Both the tool and the
 * composer read it, so an agent cannot plant an external link.
 */
export function validateApp(app: string): boolean {
  if (app.length === 0 || app.length > MAX_APP_LENGTH) return false;
  if (
    !app.startsWith("/") ||
    app.includes("//") ||
    SCHEME.test(app) ||
    REWRITTEN.test(app)
  )
    return false;
  try {
    return new URL(app, `${PROBE_ORIGIN}/`).origin === PROBE_ORIGIN;
  } catch {
    return false;
  }
}

// ---- actors ----------------------------------------------------------------

const ACTOR_FALLBACK: Record<ActorKind, string> = {
  human: "You",
  agent: "Agent",
  machine: "Machine",
};

export const isHuman = (actor: Actor | null | undefined): boolean =>
  actor?.kind === "human";

/** `You` for the human, otherwise the name the caller gave (or the kind when the name is blank). */
export const actorLabel = (actor: Actor): string =>
  actor.kind === "human"
    ? HUMAN.name
    : actor.name.trim() || ACTOR_FALLBACK[actor.kind];

/** `agent:ChatGPT`: the key the workers strip groups by; two actors with the same key are the same worker. */
export const actorKey = (actor: Actor): string =>
  `${actor.kind}:${actorLabel(actor)}`;

export const sameActor = (
  a: Actor | null | undefined,
  b: Actor | null | undefined,
): boolean => !!a && !!b && actorKey(a) === actorKey(b);

// ---- ids -------------------------------------------------------------------

export const itemId = (n: number): string => `t${n}`;
export const noteId = (n: number): string => `n${n}`;

/** The id the next created item gets; the reducer advances `nextId` by one on `create`. */
export const nextItemId = (state: TrackerState): string => itemId(state.nextId);

export const findItem = (state: TrackerState, id: string): Item | undefined =>
  state.items.find((item) => item.id === id);

// ---- actions ---------------------------------------------------------------

/**
 * `by` is who did it and signs the note. On `approve` and `reprioritize`,
 * `askedBy` is the agent whose call proposed the decision the human then
 * confirmed in the page; the note stays the human's and names the proposer.
 */
export type TrackerAction =
  | { type: "hydrate"; state: TrackerState | null }
  | { type: "load-sample"; now: number; agentName?: string }
  | { type: "reset" }
  | {
      type: "create";
      title: string;
      detail?: string;
      priority?: Priority;
      app?: string;
      by: Actor;
      now: number;
    }
  | { type: "claim"; id: string; by: Actor; now: number }
  | { type: "release"; id: string; by: Actor; now: number }
  | { type: "progress"; id: string; text: string; by: Actor; now: number }
  | {
      type: "request-review";
      id: string;
      summary: string;
      by: Actor;
      now: number;
    }
  | { type: "approve"; id: string; by: Actor; askedBy?: Actor; now: number }
  | {
      type: "request-changes";
      id: string;
      text: string;
      by: Actor;
      now: number;
    }
  | { type: "block"; id: string; reason: string; by: Actor; now: number }
  | { type: "unblock"; id: string; text: string; by: Actor; now: number }
  | {
      type: "reprioritize";
      id: string;
      priority: Priority;
      by: Actor;
      askedBy?: Actor;
      now: number;
    }
  | { type: "link"; id: string; app: string; by: Actor; now: number }
  | { type: "close"; id: string; by: Actor; now: number }
  | { type: "reopen"; id: string; by: Actor; now: number }
  /** Without `ids`, every done item; with them, only the listed items that are still done. */
  | { type: "archive-done"; ids?: readonly string[]; by: Actor; now: number }
  | { type: "start-sprint"; name: string; minutes: number; now: number }
  | { type: "end-sprint" };

/** The actions that take an item id. */
export type ItemTransition = Extract<TrackerAction, { id: string }>["type"];

/** The statuses each item action may start from; `validate` reads it and the queue's buttons can too. */
export const ALLOWED_FROM: Record<ItemTransition, readonly Status[]> = {
  claim: ["inbox", "in_progress"],
  release: ["in_progress"],
  progress: ["inbox", "in_progress", "review", "blocked", "approved"],
  "request-review": ["in_progress"],
  approve: ["review"],
  "request-changes": ["review"],
  block: ["inbox", "in_progress", "review"],
  unblock: ["blocked"],
  reprioritize: ["inbox", "in_progress", "review", "blocked", "approved"],
  link: ["inbox", "in_progress", "review", "blocked", "approved"],
  close: ["inbox", "in_progress", "review", "approved"],
  reopen: ["done"],
};

const VERB: Record<ItemTransition, string> = {
  claim: "claim",
  release: "release",
  progress: "progress",
  "request-review": "request review",
  approve: "approve",
  "request-changes": "request changes",
  block: "block",
  unblock: "unblock",
  reprioritize: "reprioritize",
  link: "link",
  close: "close",
  reopen: "reopen",
};

// ---- validation ------------------------------------------------------------

export type ValidationCode =
  "NOT_FOUND" | "INVALID_TRANSITION" | "INVALID_INPUT";

export type Validation =
  { ok: true } | { ok: false; code: ValidationCode; message: string };

const OK: Validation = { ok: true };

const fail = (code: ValidationCode, message: string): Validation => ({
  ok: false,
  code,
  message,
});

/** `inbox or in progress`, `inbox, in progress or review` */
function listStatuses(statuses: readonly Status[]): string {
  const labels = statuses.map((status) => STATUS_LABEL[status].toLowerCase());
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}`;
}

/** The message an app link that is not a route on this site is refused with. */
const APP_HELP = `An app link is a route on this site such as /kickoff/brief: one leading slash, no scheme, no backslash, at most ${MAX_APP_LENGTH} characters.`;

/**
 * Whether `action` applies to `state`, with the reason when it does not. The
 * reducer calls it and returns the state untouched on a failure; the tools
 * call it first and turn the code into their typed error.
 */
export function validate(
  state: TrackerState,
  action: TrackerAction,
): Validation {
  switch (action.type) {
    case "hydrate":
    case "load-sample":
    case "reset":
    case "archive-done":
    case "end-sprint":
      return OK;
    case "start-sprint":
      return action.name.trim() === ""
        ? fail("INVALID_INPUT", "The sprint needs a name.")
        : OK;
    case "create": {
      if (action.title.trim() === "")
        return fail("INVALID_INPUT", "The item needs a title.");
      const app = (action.app ?? "").trim();
      return app !== "" && !validateApp(app)
        ? fail("INVALID_INPUT", APP_HELP)
        : OK;
    }
  }
  const item = findItem(state, action.id);
  if (!item)
    return fail(
      "NOT_FOUND",
      `No item with id ${action.id}; call tracker.snapshot for the current ids.`,
    );
  const allowed = ALLOWED_FROM[action.type];
  if (!allowed.includes(item.status)) {
    const status = STATUS_LABEL[item.status].toLowerCase();
    return fail(
      "INVALID_TRANSITION",
      `${item.id} is ${status}; ${VERB[action.type]} needs an item that is ${listStatuses(allowed)}.`,
    );
  }
  switch (action.type) {
    case "claim":
      return sameActor(item.assignee, action.by)
        ? fail(
            "INVALID_TRANSITION",
            `${item.id} is already assigned to ${actorLabel(action.by)}.`,
          )
        : OK;
    case "release":
      return item.assignee
        ? OK
        : fail("INVALID_TRANSITION", `${item.id} has no assignee to release.`);
    case "progress":
    case "request-changes":
    case "unblock":
      return action.text.trim() === ""
        ? fail("INVALID_INPUT", `${VERB[action.type]} needs a text.`)
        : OK;
    case "request-review":
      return action.summary.trim() === ""
        ? fail("INVALID_INPUT", "request review needs a summary.")
        : OK;
    case "block":
      return action.reason.trim() === ""
        ? fail("INVALID_INPUT", "block needs a reason.")
        : OK;
    case "reprioritize":
      return item.priority === action.priority
        ? fail(
            "INVALID_TRANSITION",
            `${item.id} is already ${PRIORITY_LABEL[action.priority]}.`,
          )
        : OK;
    case "link": {
      const app = action.app.trim();
      return app !== "" && !validateApp(app)
        ? fail("INVALID_INPUT", APP_HELP)
        : OK;
    }
    case "approve":
    case "close":
    case "reopen":
      return OK;
  }
}

// ---- reducer ---------------------------------------------------------------

const bump = (state: TrackerState): TrackerState => ({
  ...state,
  revision: state.revision + 1,
});

interface Change {
  status?: Status;
  assignee?: Actor | null;
  priority?: Priority;
  blockedReason?: string | null;
  app?: string | null;
  closedAt?: number | null;
  /** Appended to the item with the next note id, stamped `now`. */
  note?: { by: Actor; text: string; kind: NoteKind };
}

/** `Approved · asked by Chrome`: a decision's note text, naming the proposer when an agent's call asked for it. */
const decisionText = (text: string, askedBy: Actor | undefined): string =>
  askedBy ? `${text} · asked by ${actorLabel(askedBy)}` : text;

/** The note a claim leaves when it replaces an assignee; a claim from the inbox leaves none. */
const takeoverNote = (item: Item, by: Actor): Change["note"] =>
  item.assignee
    ? {
        by,
        text: `Taken over from ${actorLabel(item.assignee)}`,
        kind: "decision",
      }
    : undefined;

/** Applies the change `change(item)` describes to the item `id`, stamping `updatedAt` and bumping the revision. */
function patch(
  state: TrackerState,
  id: string,
  now: number,
  change: (item: Item) => Change,
): TrackerState {
  let appended: Note | null = null;
  const items = state.items.map((item) => {
    if (item.id !== id) return item;
    const { note, ...fields } = change(item);
    if (note)
      appended = {
        id: noteId(state.nextNoteId),
        at: now,
        by: note.by,
        text: note.text.trim(),
        kind: note.kind,
      };
    return {
      ...item,
      ...fields,
      notes: appended ? [...item.notes, appended] : item.notes,
      updatedAt: now,
    };
  });
  return bump({
    ...state,
    items,
    nextNoteId: appended ? state.nextNoteId + 1 : state.nextNoteId,
  });
}

export function reduce(
  state: TrackerState,
  action: TrackerAction,
): TrackerState {
  if (!validate(state, action).ok) return state;
  switch (action.type) {
    case "hydrate":
      return { ...(action.state ?? EMPTY_TRACKER), hydrated: true };
    case "load-sample":
      return { ...sampleTracker(action.now, action.agentName), hydrated: true };
    case "reset":
      return { ...EMPTY_TRACKER, hydrated: true };
    case "create": {
      const app = (action.app ?? "").trim();
      const item: Item = {
        id: itemId(state.nextId),
        title: action.title.trim(),
        detail: (action.detail ?? "").trim(),
        priority: action.priority ?? 2,
        status: "inbox",
        assignee: null,
        notes: [],
        blockedReason: null,
        app: app === "" ? null : app,
        createdBy: action.by,
        createdAt: action.now,
        updatedAt: action.now,
        closedAt: null,
      };
      return bump({
        ...state,
        items: [...state.items, item],
        nextId: state.nextId + 1,
      });
    }
    case "claim":
      return patch(state, action.id, action.now, (item) => ({
        status: "in_progress",
        assignee: action.by,
        note: takeoverNote(item, action.by),
      }));
    case "release":
      return patch(state, action.id, action.now, () => ({
        status: "inbox",
        assignee: null,
      }));
    case "progress":
      return patch(state, action.id, action.now, () => ({
        note: { by: action.by, text: action.text, kind: "progress" },
      }));
    case "request-review":
      return patch(state, action.id, action.now, () => ({
        status: "review",
        note: { by: action.by, text: action.summary, kind: "review" },
      }));
    case "approve":
      return patch(state, action.id, action.now, () => ({
        status: "approved",
        note: {
          by: action.by,
          text: decisionText("Approved", action.askedBy),
          kind: "decision",
        },
      }));
    case "request-changes":
      return patch(state, action.id, action.now, () => ({
        status: "in_progress",
        note: { by: action.by, text: action.text, kind: "review" },
      }));
    case "block":
      return patch(state, action.id, action.now, () => ({
        status: "blocked",
        blockedReason: action.reason.trim(),
        note: { by: action.by, text: action.reason, kind: "block" },
      }));
    case "unblock":
      // Back to the assignee's desk when it has one, otherwise to the inbox for someone to claim.
      return patch(state, action.id, action.now, (item) => ({
        status: item.assignee ? "in_progress" : "inbox",
        blockedReason: null,
        note: { by: action.by, text: action.text, kind: "unblock" },
      }));
    case "reprioritize":
      return patch(state, action.id, action.now, (item) => ({
        priority: action.priority,
        note: {
          by: action.by,
          text: decisionText(
            `Priority ${PRIORITY_LABEL[item.priority]} → ${PRIORITY_LABEL[action.priority]}`,
            action.askedBy,
          ),
          kind: "decision",
        },
      }));
    case "link": {
      // An empty link clears the field; either way the card's history shows who linked what.
      const app = action.app.trim();
      return patch(state, action.id, action.now, () => ({
        app: app === "" ? null : app,
        note: {
          by: action.by,
          text: app === "" ? "Link removed" : `Linked to ${app}`,
          kind: "decision",
        },
      }));
    }
    case "close":
      return patch(state, action.id, action.now, () => ({
        status: "done",
        closedAt: action.now,
        note: { by: action.by, text: "Closed", kind: "decision" },
      }));
    case "reopen":
      return patch(state, action.id, action.now, () => ({
        status: "inbox",
        assignee: null,
        closedAt: null,
        note: { by: action.by, text: "Reopened", kind: "decision" },
      }));
    case "archive-done": {
      // A caller that names ids archives those and only those, and only while
      // they are still done: what the person approved is a list they read, so
      // an item closed since is not on it and one reopened since is not done.
      const named = action.ids;
      const items = state.items.filter(
        (item) =>
          item.status !== "done" ||
          (named !== undefined && !named.includes(item.id)),
      );
      return items.length === state.items.length
        ? state
        : bump({ ...state, items });
    }
    case "start-sprint": {
      const minutes = clampSprintMinutes(action.minutes);
      return bump({
        ...state,
        sprint: { name: action.name.trim(), startedAt: action.now, minutes },
      });
    }
    case "end-sprint":
      return state.sprint === null ? state : bump({ ...state, sprint: null });
  }
}

// ---- queue and views -------------------------------------------------------

/** Lane, then priority, then age, then id: the order the queue lists items in. */
export function compareItems(a: Item, b: Item): number {
  return (
    LANES.indexOf(a.status) - LANES.indexOf(b.status) ||
    a.priority - b.priority ||
    a.createdAt - b.createdAt ||
    a.id.localeCompare(b.id)
  );
}

export const sortQueue = (items: readonly Item[]): Item[] =>
  [...items].sort(compareItems);

/** The items of each status in queue order; every status has an entry, empty or not. */
export function itemsByStatus(items: readonly Item[]): Record<Status, Item[]> {
  const groups: Record<Status, Item[]> = {
    inbox: [],
    in_progress: [],
    review: [],
    blocked: [],
    approved: [],
    done: [],
  };
  for (const item of sortQueue(items)) groups[item.status].push(item);
  return groups;
}

export function countByStatus(items: readonly Item[]): Record<Status, number> {
  const counts: Record<Status, number> = {
    inbox: 0,
    in_progress: 0,
    review: 0,
    blocked: 0,
    approved: 0,
    done: 0,
  };
  for (const item of items) counts[item.status] += 1;
  return counts;
}

/** How many items are in review: the review scope is on while this is above zero. */
export const countInReview = (state: TrackerState): number =>
  state.items.filter((item) => item.status === "review").length;

/** How many items are blocked: the blocked scope is on while this is above zero. */
export const countBlocked = (state: TrackerState): number =>
  state.items.filter((item) => item.status === "blocked").length;

/** The note that put the item in its current block: the latest of kind `block`, or null when it is not blocked. */
export const blockNote = (item: Item): Note | null =>
  item.status === "blocked"
    ? ([...item.notes].reverse().find((note) => note.kind === "block") ?? null)
    : null;

export const lastNote = (item: Item): Note | null => item.notes.at(-1) ?? null;

/** An item as the tools return it and the snapshot lists it: the fields a caller decides on, with the latest note in place of the thread. */
export interface ItemView {
  id: string;
  title: string;
  detail: string;
  priority: Priority;
  status: Status;
  assignee: Actor | null;
  blockedReason: string | null;
  app: string | null;
  lastNote: Note | null;
  notes: number;
  createdBy: Actor;
  updatedAt: number;
  closedAt: number | null;
}

export function itemView(item: Item): ItemView {
  return {
    id: item.id,
    title: item.title,
    detail: item.detail,
    priority: item.priority,
    status: item.status,
    assignee: item.assignee,
    blockedReason: item.blockedReason,
    app: item.app,
    lastNote: lastNote(item),
    notes: item.notes.length,
    createdBy: item.createdBy,
    updatedAt: item.updatedAt,
    closedAt: item.closedAt,
  };
}

/** `t3 · P1 · Blocked · Add the events(ts) index migration · You`: one line for a tool result or the console. */
export function describeItem(
  item: Pick<Item, "id" | "priority" | "status" | "title" | "assignee">,
): string {
  const line = `${item.id} · ${PRIORITY_LABEL[item.priority]} · ${STATUS_LABEL[item.status]} · ${item.title}`;
  return item.assignee ? `${line} · ${actorLabel(item.assignee)}` : line;
}

/** Every distinct actor the state has seen, as creator, assignee or note author, in order of first appearance; `kind` narrows it. */
export function seenActors(state: TrackerState, kind?: ActorKind): Actor[] {
  const seen = new Map<string, Actor>();
  const add = (actor: Actor | null) => {
    if (actor && !seen.has(actorKey(actor))) seen.set(actorKey(actor), actor);
  };
  for (const item of state.items) {
    add(item.createdBy);
    add(item.assignee);
    for (const note of item.notes) add(note.by);
  }
  return [...seen.values()].filter(
    (actor) => kind === undefined || actor.kind === kind,
  );
}

/** The open items `actor` holds: assigned to them and not done. */
export const itemsHeldBy = (state: TrackerState, actor: Actor): Item[] =>
  state.items.filter(
    (item) => item.status !== "done" && sameActor(item.assignee, actor),
  );

export const sprintEndsAt = (sprint: RunningSprint): number =>
  sprint.startedAt + sprint.minutes * 60_000;

/** Milliseconds left on the sprint, 0 once it ran out, null between sprints. */
export const sprintRemainingMs = (
  sprint: Sprint,
  now: number,
): number | null => (sprint ? Math.max(0, sprintEndsAt(sprint) - now) : null);

// ---- sample tracker --------------------------------------------------------

/**
 * Eight items across every status: two on the human's desk (one of them
 * blocked), one the browser's agent has in review, two a machine agent
 * worked (one approved, one done), three in the inbox. `agentName` is the
 * browser client's label so the agent's chip matches the workers strip.
 */
export function sampleTracker(now: number, agentName = "Agent"): TrackerState {
  const agent: Actor = { kind: "agent", name: agentName };
  const machine: Actor = { kind: "machine", name: "Coding agent" };
  const ago = (minutes: number): number => now - minutes * 60_000;
  let notes = 0;
  const note = (at: number, by: Actor, kind: NoteKind, text: string): Note => ({
    id: noteId(++notes),
    at,
    by,
    kind,
    text,
  });

  const rows: Array<Omit<Item, "id" | "updatedAt">> = [
    {
      title: "Fix the flaky checkout e2e test",
      detail:
        "payments.spec.ts fails about one run in five on CI and never locally.",
      priority: 1,
      status: "in_progress",
      assignee: HUMAN,
      notes: [
        note(
          ago(12),
          HUMAN,
          "progress",
          "Reproduced on CI with --repeat 20: the 3-D Secure iframe is asserted before it mounts.",
        ),
      ],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: ago(95),
      closedAt: null,
    },
    {
      title: "Write the v2 migration guide",
      detail: "Cover the three breaking changes and point at the codemod.",
      priority: 2,
      status: "review",
      assignee: agent,
      notes: [
        note(
          ago(40),
          agent,
          "progress",
          "Drafted docs/migrating-to-v2.md from the changelog and the codemod README.",
        ),
        note(
          ago(9),
          agent,
          "review",
          "Draft covers the three breaking changes and the codemod; the examples need a check against the v2 imports.",
        ),
      ],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: ago(140),
      closedAt: null,
    },
    {
      title: "Add the events(ts) index migration",
      detail:
        "The backfill takes about 40 minutes on production-sized data and needs a maintenance window.",
      priority: 1,
      status: "blocked",
      assignee: HUMAN,
      notes: [
        note(
          ago(30),
          HUMAN,
          "block",
          "Waiting on the DBA for a maintenance window; the backfill locks events for ~40 min.",
        ),
      ],
      blockedReason:
        "Waiting on the DBA for a maintenance window; the backfill locks events for ~40 min.",
      app: null,
      createdBy: HUMAN,
      createdAt: ago(200),
      closedAt: null,
    },
    {
      title: "Rate limiter answers 500 instead of 429 on bursts",
      detail:
        "Repro: 200 requests in 2 s against /api/ingest; the middleware throws on a missing bucket.",
      priority: 1,
      status: "inbox",
      assignee: null,
      notes: [],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: ago(25),
      closedAt: null,
    },
    {
      title: "Document the webhook retry policy",
      detail:
        "The backoff schedule, the 24 h give-up, and how to replay a delivery from the dashboard.",
      priority: 3,
      status: "inbox",
      assignee: null,
      notes: [],
      blockedReason: null,
      app: null,
      createdBy: agent,
      createdAt: ago(60),
      closedAt: null,
    },
    {
      title: "Move the CI runners to Node 22",
      detail: "",
      priority: 3,
      status: "done",
      assignee: machine,
      notes: [
        note(
          ago(120),
          machine,
          "progress",
          "Runner images updated and cache keys rotated; all three workflows green.",
        ),
        note(ago(90), HUMAN, "decision", "Closed"),
      ],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: ago(300),
      closedAt: ago(90),
    },
    {
      title: "Replace moment with date-fns in the reports bundle",
      detail: "moment is 60 kB of the reports chunk; date-fns tree-shakes.",
      priority: 2,
      status: "approved",
      assignee: machine,
      notes: [
        note(
          ago(50),
          machine,
          "review",
          "Swapped the four call sites; the chunk is 58 kB smaller and the snapshot tests are updated.",
        ),
        note(ago(15), HUMAN, "decision", "Approved"),
      ],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: ago(240),
      closedAt: null,
    },
    {
      title: "Onboarding page 404s in Safari private mode",
      detail:
        "The service worker registration fails and the fallback route is missing.",
      priority: 2,
      status: "inbox",
      assignee: null,
      notes: [],
      blockedReason: null,
      app: null,
      createdBy: agent,
      createdAt: ago(5),
      closedAt: null,
    },
  ];
  const items = rows.map((row, i): Item => ({
    ...row,
    id: itemId(i + 1),
    updatedAt: row.notes.at(-1)?.at ?? row.createdAt,
  }));
  return {
    ...EMPTY_TRACKER,
    items,
    nextId: rows.length + 1,
    nextNoteId: notes + 1,
    revision: 1,
  };
}

// ---- persistence -----------------------------------------------------------

type Stored = Omit<TrackerState, "hydrated">;

export function serialize(state: TrackerState): string {
  const stored: Stored = {
    items: state.items,
    sprint: state.sprint,
    revision: state.revision,
    nextId: state.nextId,
    nextNoteId: state.nextNoteId,
  };
  return JSON.stringify(stored);
}

/** The number in `t12` or `n3`; 0 for anything else. */
const counter = (id: string): number => {
  const n = Number(id.slice(1));
  return Number.isFinite(n) ? n : 0;
};

function readNote(value: unknown): Note | null {
  if (!value || typeof value !== "object") return null;
  const note = value as Partial<Note>;
  if (
    typeof note.id !== "string" ||
    typeof note.text !== "string" ||
    !isActor(note.by)
  )
    return null;
  return {
    id: note.id,
    at: typeof note.at === "number" ? note.at : 0,
    by: note.by,
    text: note.text,
    kind: isNoteKind(note.kind) ? note.kind : "progress",
  };
}

/** A stored item with its fields checked; anything without an id, title, status and creator is dropped. */
function readItem(value: unknown): Item | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<Item>;
  if (
    typeof item.id !== "string" ||
    typeof item.title !== "string" ||
    !isStatus(item.status) ||
    !isActor(item.createdBy)
  ) {
    return null;
  }
  const notes = Array.isArray(item.notes)
    ? item.notes.map(readNote).filter((note): note is Note => note !== null)
    : [];
  const createdAt = typeof item.createdAt === "number" ? item.createdAt : 0;
  return {
    id: item.id,
    title: item.title,
    detail: typeof item.detail === "string" ? item.detail : "",
    priority: isPriority(item.priority) ? item.priority : 2,
    status: item.status,
    assignee: isActor(item.assignee) ? item.assignee : null,
    notes,
    blockedReason:
      item.status === "blocked" && typeof item.blockedReason === "string"
        ? item.blockedReason
        : null,
    // A tracker written before the link existed, or one carrying something that
    // is not a route on this site, reads as unlinked.
    app:
      typeof item.app === "string" && validateApp(item.app) ? item.app : null,
    createdBy: item.createdBy,
    createdAt,
    updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : createdAt,
    closedAt:
      item.status === "done" && typeof item.closedAt === "number"
        ? item.closedAt
        : null,
  };
}

/** Reads a stored tracker; anything malformed yields `null` and the empty tracker is used. */
export function deserialize(raw: string | null): TrackerState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Stored>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.items))
      return null;
    // A stored file that repeats an id would hand every mutation two targets,
    // since a patch touches every item the id matches, so the first entry wins.
    const items: Item[] = [];
    const ids = new Set<string>();
    for (const value of parsed.items) {
      const item = readItem(value);
      if (item === null || ids.has(item.id)) continue;
      ids.add(item.id);
      items.push(item);
    }
    const maxId = items.reduce(
      (max, item) => Math.max(max, counter(item.id)),
      0,
    );
    const maxNoteId = items.reduce(
      (max, item) =>
        item.notes.reduce((m, note) => Math.max(m, counter(note.id)), max),
      0,
    );
    const sprint = parsed.sprint;
    return {
      items,
      sprint:
        sprint &&
        typeof sprint === "object" &&
        typeof sprint.name === "string" &&
        typeof sprint.startedAt === "number" &&
        Number.isFinite(sprint.minutes)
          ? {
              name: sprint.name,
              startedAt: sprint.startedAt,
              minutes: clampSprintMinutes(sprint.minutes),
            }
          : null,
      revision: typeof parsed.revision === "number" ? parsed.revision : 0,
      nextId: Math.max(
        typeof parsed.nextId === "number" ? parsed.nextId : 1,
        maxId + 1,
      ),
      nextNoteId: Math.max(
        typeof parsed.nextNoteId === "number" ? parsed.nextNoteId : 1,
        maxNoteId + 1,
      ),
      hydrated: true,
    };
  } catch {
    return null;
  }
}
