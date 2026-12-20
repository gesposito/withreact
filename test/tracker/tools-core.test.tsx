// The tracker's root tools over the chrome152 fake: what they register, what
// they answer, whom a call is attributed to, and which of them ask the person.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WITHHELD_NAMES } from "@/tracker/lib/catalog";
import { useTrackerDispatch } from "@/tracker/lib/store";
import {
  EMPTY_TRACKER,
  HUMAN,
  findItem,
  reduce,
  sampleTracker,
  type Actor,
  type TrackerAction,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { SprintForm } from "@/tracker/components/SprintForm";
import {
  ask,
  confirmWith,
  decline,
  finish,
  mountTracker,
  run,
  type TrackerHarness,
} from "./harness";

const NOW = 1_700_000_000_000;
const machine: Actor = { kind: "machine", name: "Claude Code" };

/** A tracker with an item in each state a core tool needs. */
function fixture(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  state = reduce(state, {
    type: "create",
    title: "Yours to finish",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, { type: "claim", id: "t1", by: HUMAN, now: NOW });
  state = reduce(state, {
    type: "create",
    title: "Held by another agent",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, {
    type: "claim",
    id: "t2",
    by: { kind: "agent", name: "ChatGPT" },
    now: NOW,
  });
  state = reduce(state, {
    type: "create",
    title: "In the inbox",
    priority: 3,
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, {
    type: "create",
    title: "Finished last week",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, { type: "close", id: "t4", by: HUMAN, now: NOW });
  return state;
}

/** A card's own button, mounted beside the tools so the person can act while a dialog is open. */
const PersonHands = ({ action }: { action: TrackerAction }) => {
  const dispatch = useTrackerDispatch();
  return (
    <button type="button" onClick={() => dispatch(action)}>
      as the person
    </button>
  );
};

/** Presses that button, the way the person presses Close or Reopen on a card. */
const person = () =>
  act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "as the person" })),
  );

let harness: TrackerHarness;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: Tool counts", () => {
  it("Scenario: Counts on the native client — ten tools with an empty tracker", async () => {
    harness = await mountTracker({ children: <SprintForm /> });

    expect(harness.pageToolNames()).toEqual([
      "item.block",
      "item.claim",
      "item.create",
      "item.link",
      "item.progress",
      "item.reprioritize",
      "item.request_review",
      "sprint.start",
      "tracker.archive_done",
      "tracker.snapshot",
    ]);
    expect(harness.pageToolNames()).toHaveLength(10);
  });
});

describe("Requirement: Annotations", () => {
  it("marks the snapshot read-only and untrusted and every mutating tool an explicit write", async () => {
    harness = await mountTracker();
    const byName = new Map(
      harness.fake.tools().map((entry) => [entry.name, entry]),
    );

    expect(byName.get("tracker.snapshot")?.annotations).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    for (const name of [
      "item.create",
      "item.claim",
      "item.progress",
      "item.request_review",
      "item.block",
      "item.reprioritize",
      "item.link",
      "tracker.archive_done",
    ]) {
      expect(byName.get(name)?.annotations, name).toMatchObject({
        readOnlyHint: false,
      });
    }
  });

  it("marks the two consequential root tools on a client that carries the hint", async () => {
    harness = await mountTracker({ preset: "chrome153" });
    const byName = new Map(
      harness.fake.tools().map((entry) => [entry.name, entry]),
    );

    expect(byName.get("item.reprioritize")?.annotations).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    expect(byName.get("tracker.archive_done")?.annotations).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    expect(byName.get("item.progress")?.annotations).toMatchObject({
      consequentialHint: false,
    });
  });
});

describe("Requirement: Withheld tools", () => {
  it("Scenario: Never registered — no closing, reopening or seeding tool exists with the sample loaded", async () => {
    harness = await mountTracker({
      tracker: { ...sampleTracker(NOW, "Chrome"), hydrated: true },
    });
    for (const name of WITHHELD_NAMES)
      expect(harness.pageToolNames()).not.toContain(name);
  });
});

describe("Requirement: Mutations validate first and answer typed errors", () => {
  it("Scenario: Progress on a done item — the result is INVALID_TRANSITION and the tracker is unchanged", async () => {
    harness = await mountTracker({ tracker: fixture() });
    const before = harness.state().revision;

    const result = await run(() =>
      harness.call("item.progress", { id: "t4", text: "x" }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_TRANSITION" },
    });
    expect(harness.state().revision).toBe(before);
  });

  it("answers NOT_FOUND for an unknown id and INVALID_INPUT for a schema violation", async () => {
    harness = await mountTracker({ tracker: fixture() });

    expect(
      await run(() => harness.call("item.progress", { id: "t99", text: "x" })),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_FOUND" },
    });
    expect(
      await run(() => harness.call("item.create", { title: "" })),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
  });
});

describe("Requirement: Single-item results", () => {
  it("Scenario: Result after claim — the item view, its summary line and the touched id", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = (await run(() =>
      harness.call("item.claim", { id: "t3" }),
    )) as {
      ok: boolean;
      item: { id: string; status: string; notes: number };
      summary: string;
      revision: number;
    };

    expect(result.ok).toBe(true);
    expect(result.item.status).toBe("in_progress");
    expect(result.summary.startsWith("t3 · ")).toBe(true);
    expect(result.summary).toBe(
      "t3 · P3 · In progress · In the inbox · Chrome",
    );
    expect(result.revision).toBe(harness.state().revision);
    expect(
      harness.fake.calls.execute.some((call) => call.name === "item.claim"),
    ).toBe(true);
  });
});

describe("Requirement: Attribution with `as`", () => {
  it("Scenario: Machine claim — the item is held by the machine agent the call names", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() =>
      harness.call("item.claim", { id: "t3", as: "Claude Code" }),
    );

    expect(findItem(harness.state(), "t3")?.assignee).toEqual(machine);
  });

  it("Scenario: Browser agent on the native client — a call without `as` is signed Chrome", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() => harness.call("item.progress", { id: "t1", text: "x" }));

    expect(findItem(harness.state(), "t1")?.notes.at(-1)?.by).toEqual({
      kind: "agent",
      name: "Chrome",
    });
  });
});

describe("Requirement: tracker.snapshot", () => {
  it("Scenario: Snapshot of the sample — totals, lanes, workers and the withheld names", async () => {
    harness = await mountTracker({
      tracker: { ...sampleTracker(NOW, "Chrome"), hydrated: true },
    });

    const snapshot = (await run(() =>
      harness.call("tracker.snapshot", {}),
    )) as {
      total: number;
      revision: number;
      counts: Record<string, number>;
      lanes: Array<{ status: string; label: string }>;
      byStatus: Record<string, Array<{ id: string }>>;
      sprint: unknown;
      you: Actor;
      agent: Actor;
      workers: Array<{ kind: string; name: string; holding: number }>;
      withheld: string[];
    };

    expect(snapshot.total).toBe(8);
    expect(snapshot.byStatus.review).toHaveLength(1);
    expect(snapshot.lanes.map((lane) => lane.status)).toEqual([
      "in_progress",
      "review",
      "blocked",
      "inbox",
      "approved",
      "done",
    ]);
    expect(snapshot.sprint).toBeNull();
    expect(snapshot.you).toEqual(HUMAN);
    expect(snapshot.agent).toEqual({ kind: "agent", name: "Chrome" });
    expect(
      snapshot.workers.find((worker) => worker.name === "Coding agent"),
    ).toMatchObject({ kind: "machine", holding: 1 });
    expect(snapshot.withheld).toEqual([
      "item.close",
      "item.reopen",
      "tracker.load_seed",
    ]);
    expect(snapshot.counts).toEqual({
      inbox: 3,
      in_progress: 1,
      review: 1,
      blocked: 1,
      approved: 1,
      done: 1,
    });
  });

  it("reports the running sprint with its end and remaining seconds", async () => {
    const started = reduce(
      { ...EMPTY_TRACKER, hydrated: true },
      { type: "start-sprint", name: "Sprint 43", minutes: 45, now: Date.now() },
    );
    harness = await mountTracker({ tracker: started });

    const snapshot = (await run(() =>
      harness.call("tracker.snapshot", {}),
    )) as {
      sprint: {
        name: string;
        minutes: number;
        endsAt: number;
        remainingSeconds: number;
        over: boolean;
      };
    };

    expect(snapshot.sprint.name).toBe("Sprint 43");
    expect(snapshot.sprint.minutes).toBe(45);
    expect(snapshot.sprint.over).toBe(false);
    expect(snapshot.sprint.remainingSeconds).toBeGreaterThan(0);
    expect(snapshot.sprint.endsAt).toBeGreaterThan(Date.now());
  });
});

describe("Requirement: item.create", () => {
  it("Scenario: Create with defaults — an unassigned P2 inbox item created by the caller", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = (await run(() =>
      harness.call("item.create", { title: "Add a retry" }),
    )) as { item: { id: string } };

    const created = findItem(harness.state(), result.item.id)!;
    expect(result.item.id).toBe("t5");
    expect(created.status).toBe("inbox");
    expect(created.priority).toBe(2);
    expect(created.assignee).toBeNull();
    expect(created.createdBy).toEqual({ kind: "agent", name: "Chrome" });
  });
});

describe("Requirement: item.claim asks only when the item is the person's", () => {
  it("Scenario: Declined with a reason — the item stays the person's and the reason comes back", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const pending = await ask(
      harness,
      "item.claim",
      { id: "t1" },
      "Chrome wants to take t1 from you",
    );
    decline("finishing it now");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "finishing it now" },
    });
    expect(findItem(harness.state(), "t1")?.assignee).toEqual(HUMAN);
  });

  it("hands the item over on confirmation, with the previous assignee in the result", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const pending = await ask(
      harness,
      "item.claim",
      { id: "t1", as: "Claude Code" },
      "Claude Code wants to take t1 from you",
    );
    await confirmWith("Hand it over");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: true,
      previousAssignee: HUMAN,
    });
    expect(findItem(harness.state(), "t1")?.assignee).toEqual(machine);
  });

  it("names the assignee it actually took the item from, not the one the dialog showed", async () => {
    harness = await mountTracker({
      tracker: fixture(),
      children: (
        <PersonHands
          action={{ type: "release", id: "t1", by: HUMAN, now: NOW }}
        />
      ),
    });

    const pending = await ask(
      harness,
      "item.claim",
      { id: "t1", as: "Claude Code" },
      "Claude Code wants to take t1 from you",
    );
    await person();
    await confirmWith("Hand it over");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: true,
      previousAssignee: null,
    });
    expect(findItem(harness.state(), "t1")?.assignee).toEqual(machine);
  });

  it("Scenario: Takeover from another agent does not ask", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() => harness.call("item.claim", { id: "t2" }));

    expect(screen.queryByText(/wants to take/)).toBeNull();
    expect(findItem(harness.state(), "t2")?.assignee).toEqual({
      kind: "agent",
      name: "Chrome",
    });
    expect(findItem(harness.state(), "t2")?.notes.at(-1)?.text).toBe(
      "Taken over from ChatGPT",
    );
  });
});

describe("Requirement: item.progress, item.request_review, item.block", () => {
  it("appends a note, sends an item to review and blocks one, none of them asking the person", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() =>
      harness.call("item.progress", { id: "t1", text: "Narrowed it down" }),
    );
    await run(() =>
      harness.call("item.request_review", { id: "t2", summary: "ready" }),
    );
    await run(() =>
      harness.call("item.block", { id: "t3", reason: "Needs the staging key" }),
    );

    expect(findItem(harness.state(), "t1")?.notes.at(-1)).toMatchObject({
      kind: "progress",
      text: "Narrowed it down",
    });
    expect(findItem(harness.state(), "t2")?.status).toBe("review");
    expect(findItem(harness.state(), "t3")?.status).toBe("blocked");
    expect(findItem(harness.state(), "t3")?.blockedReason).toBe(
      "Needs the staging key",
    );
    expect(screen.queryByText(/The agent is asking/)).toBeNull();
  });
});

describe("Requirement: item.reprioritize is the person's decision", () => {
  it("Scenario: Confirmed by the person — the change is theirs and the result names the proposer", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const pending = await ask(
      harness,
      "item.reprioritize",
      { id: "t3", priority: 1 },
      "Raise t3 to P1 · urgent?",
    );
    await confirmWith("Change priority");
    await finish(harness, pending);

    const item = findItem(harness.state(), "t3")!;
    expect(item.priority).toBe(1);
    expect(item.notes.at(-1)?.text).toBe("Priority P3 → P1 · asked by Chrome");
    expect(item.notes.at(-1)?.by).toEqual(HUMAN);
    expect(pending.result()).toMatchObject({
      ok: true,
      proposedBy: { kind: "agent", name: "Chrome" },
    });
  });

  it("returns DECLINED with the reason and leaves the priority alone", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const pending = await ask(
      harness,
      "item.reprioritize",
      { id: "t3", priority: 1 },
      "Raise t3 to P1 · urgent?",
    );
    decline("P3 is right for now");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "P3 is right for now" },
    });
    expect(findItem(harness.state(), "t3")?.priority).toBe(3);
  });
});

describe("Requirement: tracker.archive_done", () => {
  it("Scenario: Nothing to archive — no confirmation is requested and removed is 0", async () => {
    harness = await mountTracker();

    const result = await run(() => harness.call("tracker.archive_done", {}));

    expect(result).toMatchObject({
      ok: true,
      removed: 0,
      ids: [],
      unchanged: true,
    });
    expect(screen.queryByText(/The agent is asking/)).toBeNull();
  });

  it("asks with the done items and no undo, then removes them on confirmation", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const pending = await ask(
      harness,
      "tracker.archive_done",
      {},
      "Archive 1 done item?",
    );
    expect(screen.getByText("− no undo")).toBeDefined();
    await confirmWith("Archive done items");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: true,
      removed: 1,
      ids: ["t4"],
    });
    expect(findItem(harness.state(), "t4")).toBeUndefined();
  });

  it("Scenario: Closed while the dialog was open — that item stays and the result names only what went", async () => {
    harness = await mountTracker({
      tracker: fixture(),
      children: (
        <PersonHands
          action={{ type: "close", id: "t3", by: HUMAN, now: NOW }}
        />
      ),
    });

    const pending = await ask(
      harness,
      "tracker.archive_done",
      {},
      "Archive 1 done item?",
    );
    await person();
    await confirmWith("Archive done items");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: true,
      removed: 1,
      ids: ["t4"],
    });
    expect(findItem(harness.state(), "t3")?.status).toBe("done");
    expect(findItem(harness.state(), "t4")).toBeUndefined();
  });

  it("removes nothing when the person reopened the item the dialog listed", async () => {
    harness = await mountTracker({
      tracker: fixture(),
      children: (
        <PersonHands
          action={{ type: "reopen", id: "t4", by: HUMAN, now: NOW }}
        />
      ),
    });

    const pending = await ask(
      harness,
      "tracker.archive_done",
      {},
      "Archive 1 done item?",
    );
    await person();
    await confirmWith("Archive done items");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: true,
      removed: 0,
      ids: [],
      unchanged: true,
    });
    expect(findItem(harness.state(), "t4")?.status).toBe("inbox");
  });
});
