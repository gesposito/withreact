// The review and blocked scopes: they exist while something is in that state,
// they vanish on the native client when it is not, and on the sticky ChatGPT
// shim they stay listed and answer SCOPE_INACTIVE.
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_TRACKER,
  findItem,
  HUMAN,
  reduce,
  sampleTracker,
  type Actor,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { SprintForm } from "@/tracker/components/SprintForm";
import {
  ask,
  decline,
  finish,
  mountTracker,
  run,
  type TrackerHarness,
} from "./harness";

const NOW = 1_700_000_000_000;
const agent: Actor = { kind: "agent", name: "ChatGPT" };

/** Nothing in review, nothing blocked: both scopes off. */
function quiet(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  state = reduce(state, {
    type: "create",
    title: "Yours to finish",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, { type: "claim", id: "t1", by: agent, now: NOW });
  return state;
}

const sample = (): TrackerState => ({
  ...sampleTracker(NOW, "Chrome"),
  hydrated: true,
});

let harness: TrackerHarness;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: review scope", () => {
  it("Scenario: Scope off on the native client — neither review tool is listed", async () => {
    harness = await mountTracker({ tracker: quiet() });

    expect(harness.toolNames()).not.toContain("review.approve");
    expect(harness.toolNames()).not.toContain("review.request_changes");
  });

  it("Scenario: Request review turns the review scope on", async () => {
    harness = await mountTracker({ tracker: quiet() });

    await run(() =>
      harness.call("item.request_review", { id: "t1", summary: "ready" }),
    );
    await harness.settle();

    expect(findItem(harness.state(), "t1")?.status).toBe("review");
    expect(harness.toolNames()).toContain("review.approve");
    expect(harness.toolNames()).toContain("review.request_changes");
  });

  it("Scenario: Approve declined — the reason comes back and the item stays in review", async () => {
    harness = await mountTracker({ tracker: sample() });
    const inReview = harness
      .state()
      .items.find((item) => item.status === "review")!;

    const pending = await ask(
      harness,
      "review.approve",
      { id: inReview.id },
      `Approve ${inReview.id}?`,
    );
    decline("check the imports first");
    await finish(harness, pending);

    expect(pending.result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "check the imports first" },
    });
    expect(findItem(harness.state(), inReview.id)?.status).toBe("review");
  });

  it("sends an item back to work on request changes, keeping its assignee", async () => {
    harness = await mountTracker({ tracker: sample() });
    const inReview = harness
      .state()
      .items.find((item) => item.status === "review")!;

    await run(() =>
      harness.call("review.request_changes", {
        id: inReview.id,
        text: "The examples still use the v1 import",
      }),
    );

    const item = findItem(harness.state(), inReview.id)!;
    expect(item.status).toBe("in_progress");
    expect(item.assignee).toEqual(inReview.assignee);
    expect(item.notes.at(-1)?.kind).toBe("review");
  });

  it("stays listed on the sticky shim and answers SCOPE_INACTIVE while nothing is in review", async () => {
    harness = await mountTracker({ preset: "chatgpt", tracker: quiet() });

    expect(harness.toolNames()).toContain("review.approve");
    const result = await run(() =>
      harness.call("review.approve", { id: "t1" }),
    );

    expect(result).toMatchObject({ error: { code: "SCOPE_INACTIVE" } });
  });
});

describe("Requirement: blocked scope", () => {
  it("registers the blocked tools only while something is blocked", async () => {
    harness = await mountTracker({ tracker: quiet() });
    expect(harness.toolNames()).not.toContain("blocked.list");

    await run(() =>
      harness.call("item.block", { id: "t1", reason: "Waiting on the DBA" }),
    );
    await harness.settle();

    expect(harness.toolNames()).toContain("blocked.list");
    expect(harness.toolNames()).toContain("blocked.unblock");
  });

  it("Scenario: List carries the thread — the whole note thread, how long, and where unblock sends it", async () => {
    let tracker = quiet();
    tracker = reduce(tracker, {
      type: "progress",
      id: "t1",
      text: "Asked infra",
      by: agent,
      now: NOW,
    });
    tracker = reduce(tracker, {
      type: "block",
      id: "t1",
      reason: "Waiting on the staging key",
      by: agent,
      now: NOW,
    });
    harness = await mountTracker({ tracker });

    const result = (await run(() => harness.call("blocked.list", {}))) as {
      count: number;
      items: Array<{
        id: string;
        thread: unknown[];
        blockedSince: number;
        blockedForMs: number;
        afterUnblock: string;
      }>;
    };

    expect(result.count).toBe(1);
    expect(result.items[0].id).toBe("t1");
    expect(result.items[0].thread).toHaveLength(2);
    expect(typeof result.items[0].blockedForMs).toBe("number");
    expect(result.items[0].afterUnblock).toBe("in_progress");
  });

  it("lists an unassigned blocked item as going back to the inbox and unblocks it with a note", async () => {
    let tracker: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
    tracker = reduce(tracker, {
      type: "create",
      title: "Nobody holds it",
      by: HUMAN,
      now: NOW,
    });
    tracker = reduce(tracker, {
      type: "block",
      id: "t1",
      reason: "Needs a decision",
      by: HUMAN,
      now: NOW,
    });
    harness = await mountTracker({ tracker });

    const listed = (await run(() => harness.call("blocked.list", {}))) as {
      items: Array<{ afterUnblock: string }>;
    };
    expect(listed.items[0].afterUnblock).toBe("inbox");

    await run(() =>
      harness.call("blocked.unblock", { id: "t1", text: "Decision made" }),
    );

    const item = findItem(harness.state(), "t1")!;
    expect(item.status).toBe("inbox");
    expect(item.blockedReason).toBeNull();
    expect(item.notes.at(-1)?.kind).toBe("unblock");
  });

  it("marks blocked.list read-only and untrusted", async () => {
    harness = await mountTracker({ tracker: sample() });
    const listed = harness.fake
      .tools()
      .find((entry) => entry.name === "blocked.list");

    expect(listed?.annotations).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
  });
});

describe("Requirement: Tool counts", () => {
  it("Scenario: Counts on the native client — fourteen tools with the sample loaded", async () => {
    harness = await mountTracker({
      tracker: sample(),
      children: <SprintForm />,
    });

    expect(harness.pageToolNames()).toEqual([
      "blocked.list",
      "blocked.unblock",
      "item.block",
      "item.claim",
      "item.create",
      "item.link",
      "item.progress",
      "item.reprioritize",
      "item.request_review",
      "review.approve",
      "review.request_changes",
      "sprint.start",
      "tracker.archive_done",
      "tracker.snapshot",
    ]);
    expect(harness.pageToolNames()).toHaveLength(14);
  });

  it("registers and unregisters a scope as items move", async () => {
    harness = await mountTracker({ tracker: sample() });
    const blocked = harness
      .state()
      .items.find((item) => item.status === "blocked")!;

    await run(() =>
      harness.call("blocked.unblock", {
        id: blocked.id,
        text: "The DBA signed off",
      }),
    );
    await harness.settle();

    expect(harness.toolNames()).not.toContain("blocked.list");
    expect(harness.toolNames()).toContain("review.approve");
  });
});
