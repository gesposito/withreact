"use client";

// Every tool the tracker offers its callers. One set, shared in the tab by
// every caller of its tools: the browser's agent and the machine agents that
// reach the open tab through DevTools. Each mutating tool asks the model's
// `validate` first, so an impossible transition comes back as a typed error,
// dispatches to the store, waits for React to commit, then marks the item it
// changed so the queue can glow it. Closing, reopening and seeding are
// withheld on purpose: they stay the person's. Every mutating tool carries an
// explicit readOnlyHint: false: the ChatGPT site tools popover counts a tool
// as a write only on an explicit false, and an absent hint as neither read
// nor write.
import { useEffect, useMemo } from "react";
import {
  declined,
  defineSchema,
  ToolScope,
  useModelContextSupport,
  useSnapshotTool,
  useWebMCPTools,
  type JsonSchema,
  type ToolExecuteContext,
  type ToolsRegistration,
  type WebMCPToolDefinition,
} from "react-model-context";
import { WITHHELD_NAMES } from "@/tracker/lib/catalog";
import {
  agentActor,
  callerActor,
  itemResult,
  rejected,
  type ItemResult,
  type TrackerFailure,
} from "@/tracker/lib/results";
import {
  useTrackerSelector,
  useTrackerStore,
  type TrackerStore,
} from "@/tracker/lib/store";
import {
  actorLabel,
  blockNote,
  countBlocked,
  countByStatus,
  countInReview,
  findItem,
  HUMAN,
  isHuman,
  itemsByStatus,
  itemsHeldBy,
  itemView,
  LANES,
  MAX_APP_LENGTH,
  nextItemId,
  PRIORITY_LABEL,
  PRIORITY_TITLE,
  seenActors,
  sprintEndsAt,
  sprintRemainingMs,
  STATUS_LABEL,
  validate,
  type Actor,
  type Item,
  type ItemView,
  type Priority,
  type Status,
  type TrackerAction,
  type TrackerState,
} from "@/tracker/lib/tracker";

/** A definition with its argument type erased, for a heterogeneous list. */
type AnyTool = WebMCPToolDefinition;

/** Keeps each definition's argument type while the list itself is heterogeneous. */
const tool = <S extends JsonSchema | undefined>(
  def: WebMCPToolDefinition<S>,
): AnyTool => def as AnyTool;

const PRIORITY_HELP = "Priority: 1 is urgent, 2 normal, 3 low.";

const idSchema = {
  type: "string",
  description: "An item id such as t3; ids are listed by tracker.snapshot.",
} as const;

/** The optional signature a machine agent adds so the tracker attributes the call to it rather than to the browser's agent. */
const asSchema = {
  type: "string",
  minLength: 1,
  maxLength: 60,
  description:
    'Your name when you are a machine agent reaching this tab through DevTools, for example "Claude Code"; omit it when you are the browser\'s agent.',
} as const;

const prioritySchema = {
  type: "integer",
  enum: [1, 2, 3],
  description: PRIORITY_HELP,
} as const;

const appSchema = {
  type: "string",
  maxLength: MAX_APP_LENGTH,
  description:
    "A route on this site where the work happens, such as /kickoff/brief; links off the site are refused.",
} as const;

const createSchema = defineSchema<{
  title: string;
  detail?: string;
  priority?: Priority;
  app?: string;
  as?: string;
}>({
  type: "object",
  properties: {
    title: {
      type: "string",
      minLength: 1,
      maxLength: 200,
      description: "One line naming the work, as a card title.",
    },
    detail: {
      type: "string",
      maxLength: 1000,
      description:
        "Context the worker needs: the repro, the link, the constraint.",
    },
    priority: {
      ...prioritySchema,
      description: `${PRIORITY_HELP} Defaults to 2.`,
    },
    app: appSchema,
    as: asSchema,
  },
  required: ["title"],
  additionalProperties: false,
});

const claimSchema = defineSchema<{ id: string; as?: string }>({
  type: "object",
  properties: { id: idSchema, as: asSchema },
  required: ["id"],
  additionalProperties: false,
});

const progressSchema = defineSchema<{ id: string; text: string; as?: string }>({
  type: "object",
  properties: {
    id: idSchema,
    text: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      description: "What you did or found, in one or two sentences.",
    },
    as: asSchema,
  },
  required: ["id", "text"],
  additionalProperties: false,
});

const requestReviewSchema = defineSchema<{
  id: string;
  summary: string;
  as?: string;
}>({
  type: "object",
  properties: {
    id: idSchema,
    summary: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      description:
        "What the human should look at: what changed and what to check.",
    },
    as: asSchema,
  },
  required: ["id", "summary"],
  additionalProperties: false,
});

const blockSchema = defineSchema<{ id: string; reason: string; as?: string }>({
  type: "object",
  properties: {
    id: idSchema,
    reason: {
      type: "string",
      minLength: 1,
      maxLength: 500,
      description: "What the work waits on; shown as a banner on the card.",
    },
    as: asSchema,
  },
  required: ["id", "reason"],
  additionalProperties: false,
});

const reprioritizeSchema = defineSchema<{
  id: string;
  priority: Priority;
  as?: string;
}>({
  type: "object",
  properties: { id: idSchema, priority: prioritySchema, as: asSchema },
  required: ["id", "priority"],
  additionalProperties: false,
});

const linkSchema = defineSchema<{ id: string; app: string; as?: string }>({
  type: "object",
  properties: {
    id: idSchema,
    app: {
      ...appSchema,
      description: `${appSchema.description} An empty string removes the link.`,
    },
    as: asSchema,
  },
  required: ["id", "app"],
  additionalProperties: false,
});

const emptySchema = defineSchema<Record<string, never>>({
  type: "object",
  properties: {},
  additionalProperties: false,
});

const approveSchema = defineSchema<{ id: string; as?: string }>({
  type: "object",
  properties: { id: idSchema, as: asSchema },
  required: ["id"],
  additionalProperties: false,
});

const requestChangesSchema = defineSchema<{
  id: string;
  text: string;
  as?: string;
}>({
  type: "object",
  properties: {
    id: idSchema,
    text: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      description: "What to change before the item comes back to review.",
    },
    as: asSchema,
  },
  required: ["id", "text"],
  additionalProperties: false,
});

const unblockSchema = defineSchema<{ id: string; text: string; as?: string }>({
  type: "object",
  properties: {
    id: idSchema,
    text: {
      type: "string",
      minLength: 1,
      maxLength: 1000,
      description: "What changed so the work can go on.",
    },
    as: asSchema,
  },
  required: ["id", "text"],
  additionalProperties: false,
});

// ---- snapshot --------------------------------------------------------------

/** A worker on the strip: an actor the tracker has seen and how many open items it holds. */
export interface WorkerView extends Actor {
  holding: number;
}

/** What `tracker.snapshot` returns: the whole tracker as data, with the ids every other tool takes. */
export function snapshotOf(state: TrackerState, agent: Actor, now: number) {
  const grouped = itemsByStatus(state.items);
  const byStatus = {} as Record<Status, ItemView[]>;
  for (const status of LANES) byStatus[status] = grouped[status].map(itemView);
  const remainingMs = sprintRemainingMs(state.sprint, now);
  return {
    revision: state.revision,
    total: state.items.length,
    counts: countByStatus(state.items),
    /** Statuses in the queue's display order; `byStatus` follows it. */
    lanes: LANES.map((status) => ({ status, label: STATUS_LABEL[status] })),
    byStatus,
    sprint:
      state.sprint === null
        ? null
        : {
            name: state.sprint.name,
            minutes: state.sprint.minutes,
            startedAt: state.sprint.startedAt,
            endsAt: sprintEndsAt(state.sprint),
            remainingSeconds: Math.ceil((remainingMs ?? 0) / 1000),
            over: remainingMs === 0,
          },
    you: HUMAN,
    /** The browser's agent as the tracker names it; a machine agent names itself with `as`. */
    agent,
    workers: seenActors(state).map((actor): WorkerView => ({
      ...actor,
      holding: itemsHeldBy(state, actor).length,
    })),
    withheld: [...WITHHELD_NAMES],
  };
}

// ---- shared pieces ---------------------------------------------------------

/** The item actions: every `TrackerAction` that names an item. */
type ItemAction = Extract<TrackerAction, { id: string }>;

/**
 * Runs one item action end to end: the model's verdict first (a typed
 * failure when it says no), then the dispatch, the commit and the glow.
 */
async function apply(
  store: TrackerStore,
  ctx: ToolExecuteContext,
  action: ItemAction,
): Promise<ItemResult | TrackerFailure> {
  const verdict = validate(store.getState(), action);
  if (!verdict.ok) return rejected(verdict);
  store.dispatch(action);
  await ctx.commit();
  ctx.touched([action.id]);
  return itemResult(store.getState(), action.id);
}

/** A decision the human confirmed: the result names the caller whose call proposed it. */
const proposed = (
  result: ItemResult | TrackerFailure,
  by: Actor,
): (ItemResult & { proposedBy: Actor }) | TrackerFailure =>
  result.ok ? { ...result, proposedBy: by } : result;

/** `t3 · Add the events(ts) index migration`: the first line of a confirmation's diff. */
const headline = (item: Item): string => `${item.id} · ${item.title}`;

/** The confirmation's diff block: one line each, lines left empty by a condition dropped. */
const diff = (lines: readonly string[]): string =>
  lines.filter((line) => line !== "").join("\n");

// ---- root tools ------------------------------------------------------------

function coreTools(store: TrackerStore, agent: Actor): AnyTool[] {
  return [
    tool({
      name: "item.create",
      title: "Create an item",
      description: `Adds an item to the tracker's inbox, unassigned, with a title, an optional detail, a priority and an optional app link. ${PRIORITY_HELP} The item is marked as created by you. Returns the item and its id for the other item.* tools; claim it with item.claim to start working on it.`,
      inputSchema: createSchema,
      annotations: { readOnlyHint: false },
      execute: async ({ title, detail, priority, app, as }, ctx) => {
        const action: TrackerAction = {
          type: "create",
          title,
          detail,
          priority,
          app,
          by: callerActor(agent, as),
          now: Date.now(),
        };
        const state = store.getState();
        const verdict = validate(state, action);
        if (!verdict.ok) return rejected(verdict);
        const id = nextItemId(state);
        store.dispatch(action);
        await ctx.commit();
        ctx.touched([id]);
        return itemResult(store.getState(), id);
      },
    }),
    tool({
      name: "item.claim",
      title: "Claim an item",
      description:
        "Takes an item onto your desk: status in progress, assigned to you (or to the machine agent named by `as`). Works from the inbox, or on an item in progress that someone else holds, which leaves a decision note naming who held it; taking one the human holds asks them to confirm in the page first, and they may decline with a reason, which is returned to you. An item you already hold, or one that is blocked, in review, approved or done, is refused.",
      inputSchema: claimSchema,
      annotations: { readOnlyHint: false },
      execute: async ({ id, as }, ctx) => {
        const by = callerActor(agent, as);
        const state = store.getState();
        const verdict = validate(state, {
          type: "claim",
          id,
          by,
          now: Date.now(),
        });
        if (!verdict.ok) return rejected(verdict);
        const item = findItem(state, id)!;
        if (isHuman(item.assignee)) {
          const decision = await ctx.confirm({
            title: `${actorLabel(by)} wants to take ${id} from you`,
            detail: diff([
              headline(item),
              `assignee You → ${actorLabel(by)}`,
              item.status === "in_progress"
                ? "= status stays in_progress"
                : `status ${item.status} → in_progress`,
              item.notes.length === 0
                ? ""
                : `= your ${item.notes.length === 1 ? "note stays" : `${item.notes.length} notes stay`} on the item`,
              `+ a decision note "Taken over from You" by ${actorLabel(by)}`,
            ]),
          });
          if (!decision.confirmed) return declined(decision.reason);
        }
        // The person may have released or handed the item on while the dialog
        // was open, so the result names the assignee apply() takes it from
        // rather than the one the dialog showed.
        const previousAssignee =
          findItem(store.getState(), id)?.assignee ?? null;
        const result = await apply(store, ctx, {
          type: "claim",
          id,
          by,
          now: Date.now(),
        });
        return result.ok ? { ...result, previousAssignee } : result;
      },
    }),
    tool({
      name: "item.progress",
      title: "Note progress",
      description:
        "Appends a progress note to an item, signed by you, on any item that is not done. Say what you did or found; the human sees the latest note on the item's card.",
      inputSchema: progressSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, text, as }, ctx) =>
        apply(store, ctx, {
          type: "progress",
          id,
          text,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
    tool({
      name: "item.request_review",
      title: "Request a review",
      description:
        "Hands an item in progress to the human for review: status in progress → in review, with your summary as the review note. The review.* tools exist while something is in review; the human approves the item or asks for changes, and closing it stays theirs.",
      inputSchema: requestReviewSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, summary, as }, ctx) =>
        apply(store, ctx, {
          type: "request-review",
          id,
          summary,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
    tool({
      name: "item.block",
      title: "Block an item",
      description:
        "Marks an item as blocked with the reason it waits on, from the inbox, in progress or in review. The reason shows as a banner on the card, and the blocked.* tools exist while something is blocked.",
      inputSchema: blockSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, reason, as }, ctx) =>
        apply(store, ctx, {
          type: "block",
          id,
          reason,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
    tool({
      name: "item.reprioritize",
      title: "Change a priority",
      description: `Proposes a new priority for an item. ${PRIORITY_HELP} The human is asked to confirm in the page first and may decline with a reason, which is returned to you; on confirmation the change is theirs, recorded as their decision note naming you as the proposer. Items that are done are refused, as is the priority the item already has.`,
      inputSchema: reprioritizeSchema,
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: async ({ id, priority, as }, ctx) => {
        const by = callerActor(agent, as);
        const state = store.getState();
        const verdict = validate(state, {
          type: "reprioritize",
          id,
          priority,
          by,
          now: Date.now(),
        });
        if (!verdict.ok) return rejected(verdict);
        const item = findItem(state, id)!;
        const verb = priority < item.priority ? "Raise" : "Lower";
        const decision = await ctx.confirm({
          title: `${verb} ${id} to ${PRIORITY_LABEL[priority]} · ${PRIORITY_TITLE[priority].toLowerCase()}?`,
          detail: diff([
            headline(item),
            `priority ${PRIORITY_LABEL[item.priority]} → ${PRIORITY_LABEL[priority]}`,
            `= status stays ${item.status}`,
            `+ a decision note by You (asked by ${actorLabel(by)})`,
          ]),
        });
        if (!decision.confirmed) return declined(decision.reason);
        return proposed(
          await apply(store, ctx, {
            type: "reprioritize",
            id,
            priority,
            by: HUMAN,
            askedBy: by,
            now: Date.now(),
          }),
          by,
        );
      },
    }),
    tool({
      name: "item.link",
      title: "Link an item to an app",
      description:
        "Points an item at the app on this site where its work happens, such as /kickoff/brief, so the person can follow it from the card. Takes a route on this site with an optional fragment; a link off the site is refused, and an empty string removes the link. Works on any item that is not done, leaves a decision note saying what was linked, and does not ask the human.",
      inputSchema: linkSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, app, as }, ctx) =>
        apply(store, ctx, {
          type: "link",
          id,
          app,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
    tool({
      name: "tracker.archive_done",
      title: "Archive the done items",
      description:
        "Removes every done item from the tracker. Destructive and not undoable, so the human is asked to confirm in the page; if they decline, their reason is returned and nothing changes. With nothing done it returns at once. Closing an item itself stays with the human.",
      inputSchema: emptySchema,
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: async (_args, ctx) => {
        const state = store.getState();
        const done = state.items.filter((item) => item.status === "done");
        if (done.length === 0)
          return {
            ok: true,
            removed: 0,
            ids: [],
            revision: state.revision,
            unchanged: true,
          };
        const open = state.items.length - done.length;
        const shown = done.slice(0, 6);
        const decision = await ctx.confirm({
          title: `Archive ${done.length} done item${done.length === 1 ? "" : "s"}?`,
          detail: diff([
            `done ${done.length} → 0`,
            ...shown.map((item) => `− ${headline(item)}`),
            done.length > shown.length
              ? `− and ${done.length - shown.length} more`
              : "",
            `= ${open} open item${open === 1 ? " stays" : "s stay"}`,
            "− no undo",
          ]),
        });
        if (!decision.confirmed) return declined(decision.reason);
        // The person answered about the items the dialog listed, and the
        // tracker moves on while it is open: only those still done are theirs
        // to archive, so the dispatch names them and the result is exactly
        // what went. An item closed meanwhile was never on their list.
        const current = store.getState();
        const ids = done
          .filter((item) => findItem(current, item.id)?.status === "done")
          .map((item) => item.id);
        if (ids.length === 0)
          return {
            ok: true,
            removed: 0,
            ids: [],
            revision: current.revision,
            unchanged: true,
          };
        store.dispatch({
          type: "archive-done",
          ids,
          by: agent,
          now: Date.now(),
        });
        await ctx.commit();
        return {
          ok: true,
          removed: ids.length,
          ids,
          revision: store.getState().revision,
        };
      },
    }),
  ];
}

// ---- scoped tools ----------------------------------------------------------

/** The `review.*` tools: registered under the review scope while something is in review. */
function reviewTools(store: TrackerStore, agent: Actor): AnyTool[] {
  return [
    tool({
      name: "approve",
      title: "Approve an item",
      description:
        "Proposes approving an item that is in review: status in review → approved. The human decides: they are asked to confirm in the page and may decline with a reason, which is returned to you; on confirmation the approval is theirs, recorded as their decision note naming you as the proposer. Exists only while something is in review; closing the approved item stays with the human.",
      inputSchema: approveSchema,
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: async ({ id, as }, ctx) => {
        const by = callerActor(agent, as);
        const state = store.getState();
        const verdict = validate(state, {
          type: "approve",
          id,
          by,
          now: Date.now(),
        });
        if (!verdict.ok) return rejected(verdict);
        const item = findItem(state, id)!;
        const review = [...item.notes]
          .reverse()
          .find((note) => note.kind === "review");
        const decision = await ctx.confirm({
          title: `Approve ${id}?`,
          detail: diff([
            headline(item),
            "status review → approved",
            item.assignee
              ? `= assignee stays ${actorLabel(item.assignee)}`
              : "= no assignee",
            review ? `review by ${actorLabel(review.by)}: ${review.text}` : "",
            `+ a decision note "Approved" by You (asked by ${actorLabel(by)})`,
          ]),
        });
        if (!decision.confirmed) return declined(decision.reason);
        return proposed(
          await apply(store, ctx, {
            type: "approve",
            id,
            by: HUMAN,
            askedBy: by,
            now: Date.now(),
          }),
          by,
        );
      },
    }),
    tool({
      name: "request_changes",
      title: "Request changes",
      description:
        "Sends an item in review back to work: status in review → in progress, keeping its assignee, with a review note saying what to change. Exists only while something is in review.",
      inputSchema: requestChangesSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, text, as }, ctx) =>
        apply(store, ctx, {
          type: "request-changes",
          id,
          text,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
  ];
}

function ReviewTools({ store, agent }: { store: TrackerStore; agent: Actor }) {
  const defs = useMemo(() => reviewTools(store, agent), [store, agent]);
  useWebMCPTools(defs, { owner: "ReviewTools" });
  return null;
}

/** The `blocked.*` tools: registered under the blocked scope while something is blocked. */
function blockedTools(store: TrackerStore, agent: Actor): AnyTool[] {
  return [
    tool({
      name: "list",
      title: "List the blocked items",
      description:
        "Lists the blocked items with what the snapshot leaves out: the whole note thread, when and for how long each has been blocked, and where blocked.unblock sends it (back to its assignee's desk, or to the inbox when nobody holds it). Most urgent first. Exists only while something is blocked.",
      inputSchema: emptySchema,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: () => {
        const state = store.getState();
        const now = Date.now();
        const items = itemsByStatus(state.items).blocked.map((item) => {
          const since = blockNote(item)?.at ?? null;
          return {
            ...itemView(item),
            thread: item.notes,
            blockedSince: since,
            blockedForMs: since === null ? null : Math.max(0, now - since),
            afterUnblock: item.assignee ? "in_progress" : "inbox",
          };
        });
        return {
          ok: true,
          count: items.length,
          items,
          revision: state.revision,
        };
      },
    }),
    tool({
      name: "unblock",
      title: "Unblock an item",
      description:
        "Clears an item's block with a note saying what changed: the item goes back to in progress when it has an assignee, otherwise to the inbox for someone to claim. Exists only while something is blocked.",
      inputSchema: unblockSchema,
      annotations: { readOnlyHint: false },
      execute: ({ id, text, as }, ctx) =>
        apply(store, ctx, {
          type: "unblock",
          id,
          text,
          by: callerActor(agent, as),
          now: Date.now(),
        }),
    }),
  ];
}

function BlockedTools({ store, agent }: { store: TrackerStore; agent: Actor }) {
  const defs = useMemo(() => blockedTools(store, agent), [store, agent]);
  useWebMCPTools(defs, { owner: "BlockedTools" });
  return null;
}

// ---- the component ---------------------------------------------------------

/** The browser's agent as an actor, named after the registry's client: ChatGPT on the shim, Chrome on the native client. */
export function useAgentActor(): Actor {
  const { client } = useModelContextSupport();
  return useMemo(() => agentActor(client), [client]);
}

export interface TrackerToolsProps {
  onRegistration?: (registration: ToolsRegistration) => void;
}

export function TrackerTools({ onRegistration }: TrackerToolsProps) {
  const store = useTrackerStore();
  const agent = useAgentActor();
  const inReview = useTrackerSelector(countInReview);
  const blocked = useTrackerSelector(countBlocked);

  useSnapshotTool(
    "tracker.snapshot",
    () => snapshotOf(store.getState(), agent, Date.now()),
    {
      title: "Tracker snapshot",
      description:
        "Everything on the Handoff tracker right now: every item grouped by status in the queue's order (id, title, priority, status, assignee, app link, latest note, blocked reason), the counts per status, the sprint clock, the workers with how many items each holds, and a revision number. Call this first; every other tool takes the ids it returns. Closing and reopening items stay with the human: ask them.",
      owner: "TrackerTools",
    },
  );

  const defs = useMemo(() => coreTools(store, agent), [store, agent]);
  const registration = useWebMCPTools(defs, { owner: "TrackerTools" });
  useEffect(() => {
    onRegistration?.(registration);
  }, [registration, onRegistration]);

  return (
    <>
      <ToolScope prefix="review" enabled={inReview > 0}>
        <ReviewTools store={store} agent={agent} />
      </ToolScope>
      <ToolScope prefix="blocked" enabled={blocked > 0}>
        <BlockedTools store={store} agent={agent} />
      </ToolScope>
    </>
  );
}
