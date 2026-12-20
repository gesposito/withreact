// The tracker model under vitest: one item walked through its whole
// lifecycle, then the transition table probed from every status, the input
// rules, the sample and the codec. Each describe names the requirement it
// proves, so a failure says which one broke.
import { describe, expect, it } from "vitest";
import {
  ALLOWED_FROM,
  actorKey,
  actorLabel,
  blockNote,
  compareItems,
  countBlocked,
  countByStatus,
  countInReview,
  describeItem,
  deserialize,
  EMPTY_TRACKER,
  findItem,
  HUMAN,
  itemsByStatus,
  itemsHeldBy,
  itemView,
  lastNote,
  nextItemId,
  reduce,
  sameActor,
  sampleTracker,
  seenActors,
  serialize,
  sortQueue,
  sprintRemainingMs,
  STATUSES,
  validate,
  validateApp,
  type Actor,
  type Item,
  type ItemTransition,
  type Status,
  type TrackerAction,
  type TrackerState,
} from "@/tracker/lib/tracker";

const agent: Actor = { kind: "agent", name: "ChatGPT" };
/** A machine agent signing calls these tests make. */
const machine: Actor = { kind: "machine", name: "Claude Code" };
/** The machine worker the sample seeds, named after the role. */
const sampleMachine: Actor = { kind: "machine", name: "Coding agent" };

let now = 1_700_000_000_000;
const tick = (): number => (now += 60_000);

/** Applies a valid action: it must pass `validate`, return a new state and bump the revision. */
function ok(state: TrackerState, action: TrackerAction): TrackerState {
  const verdict = validate(state, action);
  expect(verdict, `${action.type} should be valid`).toEqual({ ok: true });
  const next = reduce(state, action);
  expect(next, `${action.type} should change the state`).not.toBe(state);
  expect(next.revision, `${action.type} should bump the revision`).toBe(
    state.revision + 1,
  );
  return next;
}

/** Applies an invalid action: `validate` names the code and the reducer hands back the same state object. */
function refused(
  state: TrackerState,
  action: TrackerAction,
  code: string,
): void {
  const verdict = validate(state, action);
  expect(verdict.ok, `${action.type} should be invalid`).toBe(false);
  if (!verdict.ok) expect(verdict.code, verdict.message).toBe(code);
  expect(
    reduce(state, action),
    `${action.type} should leave the state untouched`,
  ).toBe(state);
}

function at(state: TrackerState, id: string): Item {
  const found = findItem(state, id);
  expect(found, `${id} should exist`).toBeDefined();
  return found!;
}

// The state flows through the lifecycle describes below in file order.
let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };

describe("Requirement: Items and notes carry stable ids", () => {
  it("gives the first item t1 and files it in the inbox with its fields trimmed", () => {
    expect(nextItemId(state)).toBe("t1");
    state = ok(state, {
      type: "create",
      title: "  Fix the flaky checkout test ",
      detail: "times out on CI",
      priority: 1,
      by: HUMAN,
      now: tick(),
    });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("inbox");
    expect(t1.title).toBe("Fix the flaky checkout test");
    expect(t1.detail).toBe("times out on CI");
    expect(t1.priority).toBe(1);
    expect(t1.assignee).toBeNull();
    expect(t1.app).toBeNull();
    expect(t1.createdBy).toEqual(HUMAN);
  });

  it("defaults a second item to P2 with an empty detail and the next id", () => {
    state = ok(state, {
      type: "create",
      title: "Docs page",
      by: agent,
      now: tick(),
    });
    expect(at(state, "t2").priority).toBe(2);
    expect(at(state, "t2").detail).toBe("");
  });
});

describe("Requirement: Claim, release, review and block semantics", () => {
  it("claims from the inbox without a note and refuses a second claim by the same actor", () => {
    state = ok(state, { type: "claim", id: "t1", by: agent, now: tick() });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("in_progress");
    expect(t1.assignee).toEqual(agent);
    expect(t1.notes).toHaveLength(0);
    refused(
      state,
      { type: "claim", id: "t1", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("leaves a takeover note when a claim replaces an assignee", () => {
    state = ok(state, { type: "claim", id: "t1", by: HUMAN, now: tick() });
    const t1 = at(state, "t1");
    expect(t1.assignee).toEqual(HUMAN);
    expect(t1.notes).toHaveLength(1);
    expect(lastNote(t1)?.kind).toBe("decision");
    expect(lastNote(t1)?.text).toBe("Taken over from ChatGPT");
    expect(lastNote(t1)?.by).toEqual(HUMAN);
  });

  it("releases back to the inbox unassigned", () => {
    state = ok(state, { type: "release", id: "t1", by: HUMAN, now: tick() });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("inbox");
    expect(t1.assignee).toBeNull();
    refused(
      state,
      { type: "release", id: "t1", by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("appends a progress note with the next note id and stamps updatedAt", () => {
    state = ok(state, {
      type: "progress",
      id: "t1",
      text: "Reproduced on CI",
      by: machine,
      now: tick(),
    });
    const note = lastNote(at(state, "t1"));
    expect(note?.id).toBe("n2");
    expect(note?.kind).toBe("progress");
    expect(note?.by).toEqual(machine);
    expect(note?.at).toBe(now);
    expect(at(state, "t1").updatedAt).toBe(now);
  });

  it("sends an item in progress to review with the summary and keeps its assignee", () => {
    refused(
      state,
      {
        type: "request-review",
        id: "t1",
        summary: "done",
        by: machine,
        now: tick(),
      },
      "INVALID_TRANSITION",
    );
    state = ok(state, { type: "claim", id: "t1", by: machine, now: tick() });
    state = ok(state, {
      type: "request-review",
      id: "t1",
      summary: "Waits for the 3-D Secure frame",
      by: machine,
      now: tick(),
    });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("review");
    expect(lastNote(t1)?.kind).toBe("review");
    expect(lastNote(t1)?.text).toBe("Waits for the 3-D Secure frame");
    expect(t1.assignee).toEqual(machine);
    refused(
      state,
      { type: "claim", id: "t1", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      {
        type: "request-review",
        id: "t1",
        summary: "again",
        by: machine,
        now: tick(),
      },
      "INVALID_TRANSITION",
    );
  });

  it("sends an item in review back to in progress on request changes", () => {
    state = ok(state, {
      type: "request-changes",
      id: "t1",
      text: "Also cover the retry",
      by: HUMAN,
      now: tick(),
    });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("in_progress");
    expect(lastNote(t1)?.kind).toBe("review");
    expect(lastNote(t1)?.by).toEqual(HUMAN);
    refused(
      state,
      { type: "approve", id: "t1", by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("blocks from the inbox and unblocks to the inbox when nobody holds it", () => {
    state = ok(state, {
      type: "block",
      id: "t2",
      reason: "Waiting on the DBA ",
      by: agent,
      now: tick(),
    });
    let t2 = at(state, "t2");
    expect(t2.status).toBe("blocked");
    expect(t2.blockedReason).toBe("Waiting on the DBA");
    expect(lastNote(t2)?.kind).toBe("block");
    refused(
      state,
      { type: "block", id: "t2", reason: "twice", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      { type: "claim", id: "t2", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      { type: "close", id: "t2", by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
    state = ok(state, {
      type: "progress",
      id: "t2",
      text: "Pinged the DBA channel",
      by: agent,
      now: tick(),
    });
    state = ok(state, {
      type: "unblock",
      id: "t2",
      text: "DBA signed off",
      by: agent,
      now: tick(),
    });
    t2 = at(state, "t2");
    expect(t2.status).toBe("inbox");
    expect(t2.blockedReason).toBeNull();
    expect(lastNote(t2)?.kind).toBe("unblock");
    refused(
      state,
      { type: "unblock", id: "t2", text: "again", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("unblocks to the assignee's desk when it has one, from review as well", () => {
    state = ok(state, { type: "claim", id: "t2", by: agent, now: tick() });
    state = ok(state, {
      type: "block",
      id: "t2",
      reason: "Needs the staging key",
      by: agent,
      now: tick(),
    });
    state = ok(state, {
      type: "unblock",
      id: "t2",
      text: "Key rotated",
      by: HUMAN,
      now: tick(),
    });
    expect(at(state, "t2").status).toBe("in_progress");
    expect(at(state, "t2").assignee).toEqual(agent);

    state = ok(state, {
      type: "request-review",
      id: "t2",
      summary: "Ready",
      by: agent,
      now: tick(),
    });
    state = ok(state, {
      type: "block",
      id: "t2",
      reason: "Design review pending",
      by: HUMAN,
      now: tick(),
    });
    expect(at(state, "t2").status).toBe("blocked");
    state = ok(state, {
      type: "unblock",
      id: "t2",
      text: "Design approved",
      by: HUMAN,
      now: tick(),
    });
    expect(at(state, "t2").status).toBe("in_progress");
  });
});

describe("Requirement: Decisions are the human's and name the proposer", () => {
  it("approves as the human's decision naming the agent that asked", () => {
    state = ok(state, {
      type: "request-review",
      id: "t1",
      summary: "Retry covered",
      by: machine,
      now: tick(),
    });
    state = ok(state, {
      type: "approve",
      id: "t1",
      by: HUMAN,
      askedBy: agent,
      now: tick(),
    });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("approved");
    expect(lastNote(t1)?.kind).toBe("decision");
    expect(lastNote(t1)?.text).toBe("Approved · asked by ChatGPT");
    expect(lastNote(t1)?.by).toEqual(HUMAN);
  });

  it("names no proposer on the human's own priority change and names one when an agent asked", () => {
    state = ok(state, {
      type: "reprioritize",
      id: "t2",
      priority: 1,
      by: HUMAN,
      now: tick(),
    });
    expect(at(state, "t2").priority).toBe(1);
    expect(lastNote(at(state, "t2"))?.text).toBe("Priority P2 → P1");
    state = ok(state, {
      type: "reprioritize",
      id: "t2",
      priority: 3,
      by: HUMAN,
      askedBy: machine,
      now: tick(),
    });
    expect(lastNote(at(state, "t2"))?.text).toBe(
      "Priority P1 → P3 · asked by Claude Code",
    );
    expect(lastNote(at(state, "t2"))?.by).toEqual(HUMAN);
  });
});

describe("Requirement: Close, reopen and archive", () => {
  it("closes an approved item with closedAt and a Closed note", () => {
    state = ok(state, {
      type: "progress",
      id: "t1",
      text: "Merged",
      by: machine,
      now: tick(),
    });
    state = ok(state, { type: "close", id: "t1", by: HUMAN, now: tick() });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("done");
    expect(t1.closedAt).toBe(now);
    expect(lastNote(t1)?.text).toBe("Closed");
    refused(
      state,
      { type: "progress", id: "t1", text: "late", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      { type: "reprioritize", id: "t1", priority: 3, by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      { type: "close", id: "t1", by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
    refused(
      state,
      { type: "claim", id: "t1", by: agent, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("reopens to the inbox unassigned with closedAt cleared", () => {
    state = ok(state, { type: "reopen", id: "t1", by: HUMAN, now: tick() });
    const t1 = at(state, "t1");
    expect(t1.status).toBe("inbox");
    expect(t1.assignee).toBeNull();
    expect(t1.closedAt).toBeNull();
    expect(lastNote(t1)?.text).toBe("Reopened");
    refused(
      state,
      { type: "reopen", id: "t1", by: HUMAN, now: tick() },
      "INVALID_TRANSITION",
    );
  });

  it("removes every done item and never reuses an id", () => {
    state = ok(state, { type: "close", id: "t2", by: HUMAN, now: tick() });
    state = ok(state, {
      type: "create",
      title: "Stray inbox item",
      by: HUMAN,
      now: tick(),
    });
    state = ok(state, { type: "close", id: "t3", by: agent, now: tick() });
    expect(countByStatus(state.items).done).toBe(2);
    state = ok(state, { type: "archive-done", by: HUMAN, now: tick() });
    expect(state.items.map((entry) => entry.id)).toEqual(["t1"]);
    expect(nextItemId(state)).toBe("t4");
    expect(state.nextNoteId).toBe(22);
  });

  it("removes only the named ids, and only while they are still done", () => {
    state = ok(state, {
      type: "create",
      title: "On the list",
      by: HUMAN,
      now: tick(),
    });
    state = ok(state, {
      type: "create",
      title: "Closed after the list was read",
      by: HUMAN,
      now: tick(),
    });
    state = ok(state, { type: "close", id: "t4", by: HUMAN, now: tick() });
    state = ok(state, { type: "close", id: "t5", by: agent, now: tick() });
    state = ok(state, {
      type: "archive-done",
      ids: ["t4"],
      by: HUMAN,
      now: tick(),
    });
    expect(state.items.map((entry) => entry.id)).toEqual(["t1", "t5"]);

    state = ok(state, { type: "reopen", id: "t5", by: HUMAN, now: tick() });
    expect(
      reduce(state, {
        type: "archive-done",
        ids: ["t5"],
        by: HUMAN,
        now: tick(),
      }),
    ).toBe(state);
  });

  it("Scenario: Archive with nothing done — returns the same state object", () => {
    expect(countByStatus(state.items).done).toBe(0);
    expect(
      reduce(state, { type: "archive-done", by: HUMAN, now: tick() }),
    ).toBe(state);
  });
});

describe("Requirement: Sprint", () => {
  it("Scenario: Clamped minutes — a 900-minute sprint stores 480", () => {
    state = ok(state, {
      type: "start-sprint",
      name: " Sprint 43 ",
      minutes: 1000,
      now: tick(),
    });
    expect(state.sprint).toEqual({
      name: "Sprint 43",
      startedAt: now,
      minutes: 480,
    });
    expect(sprintRemainingMs(state.sprint, now + 60_000)).toBe(479 * 60_000);
    expect(sprintRemainingMs(state.sprint, now + 481 * 60_000)).toBe(0);
  });

  it("needs a name, clamps to at least one whole minute, and clears on end", () => {
    refused(
      state,
      { type: "start-sprint", name: " ", minutes: 5, now: tick() },
      "INVALID_INPUT",
    );
    state = ok(state, {
      type: "start-sprint",
      name: "Sprint 44",
      minutes: 0.4,
      now: tick(),
    });
    expect(state.sprint?.minutes).toBe(1);
    state = ok(state, { type: "end-sprint" });
    expect(state.sprint).toBeNull();
    expect(sprintRemainingMs(state.sprint, now)).toBeNull();
    expect(reduce(state, { type: "end-sprint" })).toBe(state);
  });
});

// ---- the transition table, every action against every status ---------------

const probeAction = (transition: ItemTransition, id: string): TrackerAction => {
  switch (transition) {
    case "claim":
      return { type: "claim", id, by: agent, now };
    case "release":
      return { type: "release", id, by: agent, now };
    case "progress":
      return { type: "progress", id, text: "t", by: agent, now };
    case "request-review":
      return { type: "request-review", id, summary: "s", by: agent, now };
    case "approve":
      return { type: "approve", id, by: HUMAN, now };
    case "request-changes":
      return { type: "request-changes", id, text: "t", by: HUMAN, now };
    case "block":
      return { type: "block", id, reason: "r", by: agent, now };
    case "unblock":
      return { type: "unblock", id, text: "t", by: agent, now };
    case "reprioritize":
      return { type: "reprioritize", id, priority: 3, by: HUMAN, now };
    case "link":
      return { type: "link", id, app: "/kickoff", by: agent, now };
    case "close":
      return { type: "close", id, by: HUMAN, now };
    case "reopen":
      return { type: "reopen", id, by: HUMAN, now };
  }
};

const probeItem = (status: Status): Item => ({
  id: "p1",
  title: "Probe",
  detail: "",
  priority: 2,
  status,
  assignee: status === "inbox" || status === "done" ? null : machine,
  notes: [],
  blockedReason: status === "blocked" ? "why" : null,
  app: null,
  createdBy: HUMAN,
  createdAt: now,
  updatedAt: now,
  closedAt: status === "done" ? now : null,
});

const probeState = (status: Status): TrackerState => ({
  ...EMPTY_TRACKER,
  hydrated: true,
  items: [probeItem(status)],
});

describe("Requirement: Allowed transitions", () => {
  it("Scenario: Every transition from every status — validate says ok exactly where the table allows it", () => {
    const transitions = Object.keys(ALLOWED_FROM) as ItemTransition[];
    for (const status of STATUSES) {
      const probe = probeState(status);
      for (const transition of transitions) {
        const verdict = validate(probe, probeAction(transition, "p1"));
        expect(verdict.ok, `${transition} from ${status}`).toBe(
          ALLOWED_FROM[transition].includes(status),
        );
      }
    }
  });

  it("Scenario: Claim a blocked item — the message names the status and what claim needs", () => {
    const verdict = validate(probeState("blocked"), {
      type: "claim",
      id: "p1",
      by: agent,
      now,
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.code).toBe("INVALID_TRANSITION");
      expect(verdict.message).toBe(
        "p1 is blocked; claim needs an item that is inbox or in progress.",
      );
    }
  });
});

describe("Requirement: Validation codes and input rules", () => {
  const base = probeState("in_progress");

  it("Scenario: Unknown id — an id the tracker does not have answers NOT_FOUND naming tracker.snapshot", () => {
    const verdict = validate(base, {
      type: "progress",
      id: "t99",
      text: "x",
      by: agent,
      now,
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.code).toBe("NOT_FOUND");
      expect(verdict.message).toContain("tracker.snapshot");
    }
  });

  it("refuses a blank title, sprint name, text, summary and reason with INVALID_INPUT", () => {
    refused(
      base,
      { type: "create", title: "   ", by: agent, now },
      "INVALID_INPUT",
    );
    refused(
      base,
      { type: "start-sprint", name: " ", minutes: 5, now },
      "INVALID_INPUT",
    );
    refused(
      base,
      { type: "progress", id: "p1", text: " ", by: agent, now },
      "INVALID_INPUT",
    );
    refused(
      base,
      { type: "request-review", id: "p1", summary: " ", by: agent, now },
      "INVALID_INPUT",
    );
    refused(
      base,
      { type: "block", id: "p1", reason: " ", by: agent, now },
      "INVALID_INPUT",
    );
    refused(
      probeState("review"),
      { type: "request-changes", id: "p1", text: " ", by: HUMAN, now },
      "INVALID_INPUT",
    );
    refused(
      probeState("blocked"),
      { type: "unblock", id: "p1", text: " ", by: agent, now },
      "INVALID_INPUT",
    );
  });

  it("Scenario: Same priority — reprioritizing to the priority the item already has is refused", () => {
    refused(
      base,
      { type: "reprioritize", id: "p1", priority: 2, by: HUMAN, now },
      "INVALID_TRANSITION",
    );
  });

  it("refuses claiming an item already assigned to the same actor and releasing one with no assignee", () => {
    refused(
      base,
      { type: "claim", id: "p1", by: machine, now },
      "INVALID_TRANSITION",
    );
    refused(
      probeState("inbox"),
      { type: "release", id: "p1", by: agent, now },
      "INVALID_TRANSITION",
    );
  });
});

describe("Requirement: Reducer is pure and revisioned", () => {
  it("Scenario: Refused action leaves the state — the same object comes back and the revision holds", () => {
    const before = probeState("done");
    const after = reduce(before, { type: "claim", id: "p1", by: agent, now });
    expect(after).toBe(before);
    expect(after.revision).toBe(before.revision);
  });

  it("bumps the revision by one and stamps updatedAt on every accepted change", () => {
    const before = probeState("in_progress");
    const after = reduce(before, {
      type: "progress",
      id: "p1",
      text: "moved",
      by: agent,
      now: now + 5,
    });
    expect(after.revision).toBe(before.revision + 1);
    expect(at(after, "p1").updatedAt).toBe(now + 5);
    expect(before.items[0].notes).toHaveLength(0);
  });
});

describe("Requirement: Statuses, lanes and priorities", () => {
  it("Scenario: Queue order — in-progress P3, inbox P1, done P1", () => {
    const make = (
      id: string,
      status: Status,
      priority: 1 | 2 | 3,
      createdAt: number,
    ): Item => ({
      ...probeItem(status),
      id,
      priority,
      createdAt,
    });
    const items = [
      make("a", "inbox", 1, 1),
      make("b", "in_progress", 3, 2),
      make("c", "done", 1, 3),
    ];
    expect(sortQueue(items).map((entry) => entry.id)).toEqual(["b", "a", "c"]);
  });

  it("orders by priority, then creation time, then id inside a lane", () => {
    const make = (
      id: string,
      priority: 1 | 2 | 3,
      createdAt: number,
    ): Item => ({ ...probeItem("inbox"), id, priority, createdAt });
    const older = make("t9", 2, 10);
    const newer = make("t8", 2, 20);
    expect(compareItems(older, newer)).toBeLessThan(0);
    expect(compareItems(make("t2", 1, 30), older)).toBeLessThan(0);
    expect(
      compareItems({ ...older, id: "t1" }, { ...older, id: "t2" }),
    ).toBeLessThan(0);
  });
});

describe("Requirement: Actors", () => {
  it("Scenario: Blank machine name — the label falls back to the kind", () => {
    expect(actorLabel({ kind: "machine", name: "  " })).toBe("Machine");
    expect(actorLabel({ kind: "agent", name: "" })).toBe("Agent");
    expect(actorLabel({ kind: "human", name: "anything" })).toBe("You");
  });

  it("Scenario: Same worker — two agents named Chrome are the same actor", () => {
    expect(
      sameActor(
        { kind: "agent", name: "Chrome" },
        { kind: "agent", name: "Chrome" },
      ),
    ).toBe(true);
    expect(actorKey({ kind: "agent", name: "Chrome" })).toBe("agent:Chrome");
    expect(
      sameActor(
        { kind: "agent", name: "Chrome" },
        { kind: "machine", name: "Chrome" },
      ),
    ).toBe(false);
  });
});

describe("Requirement: Workers and holdings", () => {
  it("lists every creator, assignee and note author in order of first appearance", () => {
    const sample = sampleTracker(now, "ChatGPT");
    expect(seenActors(sample).map((actor) => actor.kind)).toEqual([
      "human",
      "agent",
      "machine",
    ]);
    expect(seenActors(sample, "machine")).toEqual([sampleMachine]);
  });

  it("Scenario: Holdings exclude done — the machine's done item does not count", () => {
    const sample = sampleTracker(now, "ChatGPT");
    expect(itemsHeldBy(sample, sampleMachine)).toHaveLength(1);
    expect(itemsHeldBy(sample, HUMAN)).toHaveLength(2);
    expect(itemsHeldBy(sample, agent)).toHaveLength(1);
  });
});

describe("Requirement: Sample tracker", () => {
  const sample = sampleTracker(now, "ChatGPT");

  it("Scenario: Sample shape — eight items across every status", () => {
    expect(sample.items).toHaveLength(8);
    expect(countByStatus(sample.items)).toEqual({
      inbox: 3,
      in_progress: 1,
      review: 1,
      blocked: 1,
      approved: 1,
      done: 1,
    });
    expect(at(sample, "t2").assignee).toEqual(agent);
    expect(at(sample, "t7").assignee).toEqual(sampleMachine);
    expect(countInReview(sample)).toBe(1);
    expect(countBlocked(sample)).toBe(1);
    expect(nextItemId(sample)).toBe("t9");
  });

  it("keeps every item's fields consistent with its status", () => {
    for (const entry of sample.items) {
      expect(
        entry.status === "blocked",
        `${entry.id}: blocked reason follows the status`,
      ).toBe(entry.blockedReason !== null);
      expect(
        entry.status === "done",
        `${entry.id}: closedAt follows the status`,
      ).toBe(entry.closedAt !== null);
      if (entry.status === "in_progress" || entry.status === "review")
        expect(entry.assignee).not.toBeNull();
      if (entry.status === "inbox") expect(entry.assignee).toBeNull();
      expect(
        entry.updatedAt,
        `${entry.id}: updatedAt is the last note's time`,
      ).toBe(lastNote(entry)?.at ?? entry.createdAt);
    }
    const noteIds = sample.items.flatMap((entry) =>
      entry.notes.map((note) => note.id),
    );
    expect(new Set(noteIds).size).toBe(noteIds.length);
    expect(sample.nextNoteId).toBe(noteIds.length + 1);
  });

  it("describes an item as one line and views the blocked one with its block note", () => {
    expect(describeItem(at(sample, "t1"))).toBe(
      "t1 · P1 · In progress · Fix the flaky checkout e2e test · You",
    );
    expect(describeItem(at(sample, "t4"))).toBe(
      "t4 · P1 · Inbox · Rate limiter answers 500 instead of 429 on bursts",
    );
    const view = itemView(at(sample, "t3"));
    expect(view.status).toBe("blocked");
    expect(view.lastNote?.kind).toBe("block");
    expect(view.notes).toBe(1);
    expect(blockNote(at(sample, "t3"))?.id).toBe(view.lastNote?.id);
    expect(blockNote(at(sample, "t1"))).toBeNull();
  });

  it("sorts into the lanes in display order with the inbox by priority", () => {
    expect([
      ...new Set(sortQueue(sample.items).map((entry) => entry.status)),
    ]).toEqual([
      "in_progress",
      "review",
      "blocked",
      "inbox",
      "approved",
      "done",
    ]);
    expect(
      itemsByStatus(sample.items).inbox.map((entry) => entry.priority),
    ).toEqual([1, 2, 3]);
  });

  it("takes the browser client's label for the sample's agent and resets to empty", () => {
    const loaded = reduce(EMPTY_TRACKER, {
      type: "load-sample",
      now,
      agentName: "Chrome",
    });
    expect(loaded.hydrated).toBe(true);
    expect(at(loaded, "t2").assignee?.name).toBe("Chrome");
    expect(reduce(sample, { type: "reset" })).toEqual({
      ...EMPTY_TRACKER,
      hydrated: true,
    });
    expect(reduce(EMPTY_TRACKER, { type: "hydrate", state: null })).toEqual({
      ...EMPTY_TRACKER,
      hydrated: true,
    });
    expect(reduce(EMPTY_TRACKER, { type: "hydrate", state: sample })).toEqual({
      ...sample,
      hydrated: true,
    });
  });
});

describe("Requirement: Persistence is tolerant", () => {
  const sample = sampleTracker(now, "ChatGPT");

  it("Scenario: Round trip — the sample survives serialize and deserialize", () => {
    const restored = deserialize(serialize(sample));
    expect(restored).toEqual({ ...sample, hydrated: true });
  });

  it("stores the tracker without the hydrated flag", () => {
    expect(JSON.parse(serialize(sample))).not.toHaveProperty("hydrated");
  });

  it("clamps a stored sprint to the model's bounds and keeps one item per id", () => {
    const stored = deserialize(
      JSON.stringify({
        items: [
          {
            id: "t1",
            title: "Kept",
            status: "inbox",
            createdBy: HUMAN,
            notes: [],
          },
          {
            id: "t1",
            title: "The same id again",
            status: "inbox",
            createdBy: HUMAN,
            notes: [],
          },
        ],
        sprint: { name: "Forever", startedAt: now, minutes: 1e12 },
        revision: 1,
        nextId: 1,
        nextNoteId: 1,
      }),
    )!;

    expect(stored.items.map((entry) => entry.title)).toEqual(["Kept"]);
    expect(stored.sprint?.minutes).toBe(480);
  });

  it("Scenario: Malformed input — anything unreadable yields null", () => {
    expect(deserialize("{not json")).toBeNull();
    expect(deserialize(null)).toBeNull();
    expect(deserialize("")).toBeNull();
    expect(deserialize('{"items":"no"}')).toBeNull();
    expect(deserialize("[]")).toBeNull();
  });

  it("drops a damaged item, fills a sparse one and recomputes the counters from the ids", () => {
    const damaged = deserialize(
      JSON.stringify({
        items: [
          at(sample, "t7"),
          { id: "t42", title: 1 },
          { id: "t12", title: "Recovered", status: "inbox", createdBy: HUMAN },
        ],
        sprint: { name: "Sprint 9" },
      }),
    );
    expect(damaged).not.toBeNull();
    expect(damaged!.items.map((entry) => entry.id)).toEqual(["t7", "t12"]);
    expect(damaged!.nextId).toBe(13);
    expect(damaged!.items[1]).toEqual({
      id: "t12",
      title: "Recovered",
      detail: "",
      priority: 2,
      status: "inbox",
      assignee: null,
      notes: [],
      blockedReason: null,
      app: null,
      createdBy: HUMAN,
      createdAt: 0,
      updatedAt: 0,
      closedAt: null,
    });
    expect(damaged!.sprint).toBeNull();
    expect(damaged!.hydrated).toBe(true);
  });

  it("Scenario: Ids after reload — a stored counter below the highest id is raised", () => {
    const stored = JSON.stringify({
      items: [
        {
          id: "t12",
          title: "Kept",
          status: "inbox",
          createdBy: HUMAN,
          notes: [],
        },
      ],
      nextId: 5,
      nextNoteId: 1,
      revision: 3,
    });
    const read = deserialize(stored);
    expect(nextItemId(read!)).toBe("t13");
  });
});

describe("Requirement: Items carry an app link", () => {
  it("accepts a site-relative route with an optional fragment", () => {
    expect(validateApp("/kickoff")).toBe(true);
    expect(validateApp("/kickoff#brief")).toBe(true);
    expect(validateApp("/")).toBe(true);
  });

  it("Scenario: External link refused — a scheme, a protocol-relative link or 200+ characters", () => {
    expect(validateApp("https://example.com")).toBe(false);
    expect(validateApp("//example.com")).toBe(false);
    expect(validateApp("/a//b")).toBe(false);
    expect(validateApp("kickoff")).toBe(false);
    expect(validateApp("")).toBe(false);
    expect(validateApp(`/${"x".repeat(200)}`)).toBe(false);

    const linked = probeState("inbox");
    refused(
      linked,
      { type: "link", id: "p1", app: "https://example.com", by: agent, now },
      "INVALID_INPUT",
    );
    refused(
      linked,
      {
        type: "create",
        title: "External",
        app: "https://example.com",
        by: agent,
        now,
      },
      "INVALID_INPUT",
    );
  });

  it("Scenario: A link the URL parser would rewrite — a backslash or a stripped control character", () => {
    // The parser reads a backslash as a slash and drops tab, LF and CR before
    // parsing, so each of these leaves the origin while reading like a path.
    for (const app of [
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/\\/evil.example",
    ]) {
      expect(new URL(app, "https://site.invalid/").origin).toBe(
        "https://evil.example",
      );
      expect(validateApp(app)).toBe(false);
      refused(
        probeState("inbox"),
        { type: "link", id: "p1", app, by: agent, now },
        "INVALID_INPUT",
      );
      refused(
        probeState("inbox"),
        { type: "create", title: "Planted", app, by: agent, now },
        "INVALID_INPUT",
      );
    }
  });

  it("reads a stored link that leaves the origin as unlinked", () => {
    const stored = JSON.stringify({
      items: [
        {
          id: "t1",
          title: "Planted",
          status: "inbox",
          createdBy: HUMAN,
          notes: [],
          app: "/\\evil.example",
        },
      ],
      nextId: 2,
      nextNoteId: 1,
      revision: 1,
    });
    expect(deserialize(stored)!.items[0].app).toBeNull();
  });

  it("Scenario: Older stored items — a tracker written before app existed reads as unlinked", () => {
    const stored = JSON.stringify({
      items: [
        {
          id: "t1",
          title: "Older",
          status: "inbox",
          createdBy: HUMAN,
          notes: [],
        },
      ],
      nextId: 2,
      nextNoteId: 1,
      revision: 1,
    });
    const read = deserialize(stored);
    expect(read!.items.every((entry) => entry.app === null)).toBe(true);
  });

  it("sets the link with a decision note and clears it with an empty string", () => {
    let linked = reduce(probeState("inbox"), {
      type: "link",
      id: "p1",
      app: " /kickoff#page ",
      by: machine,
      now,
    });
    expect(at(linked, "p1").app).toBe("/kickoff#page");
    expect(lastNote(at(linked, "p1"))?.text).toBe("Linked to /kickoff#page");
    expect(lastNote(at(linked, "p1"))?.kind).toBe("decision");
    expect(lastNote(at(linked, "p1"))?.by).toEqual(machine);
    linked = reduce(linked, {
      type: "link",
      id: "p1",
      app: "",
      by: HUMAN,
      now: now + 1,
    });
    expect(at(linked, "p1").app).toBeNull();
    expect(lastNote(at(linked, "p1"))?.text).toBe("Link removed");
  });

  it("stores the link on create and carries it into the item view", () => {
    const created = reduce(
      { ...EMPTY_TRACKER, hydrated: true },
      {
        type: "create",
        title: "Draft the brief",
        app: "/kickoff#brief",
        by: HUMAN,
        now,
      },
    );
    expect(at(created, "t1").app).toBe("/kickoff#brief");
    expect(itemView(at(created, "t1")).app).toBe("/kickoff#brief");
  });

  it("refuses linking a done item and keeps the link through the codec", () => {
    refused(
      probeState("done"),
      { type: "link", id: "p1", app: "/kickoff", by: agent, now },
      "INVALID_TRANSITION",
    );
    const linked = reduce(probeState("inbox"), {
      type: "link",
      id: "p1",
      app: "/kickoff#plan",
      by: agent,
      now,
    });
    expect(deserialize(serialize(linked))!.items[0].app).toBe("/kickoff#plan");
  });
});
