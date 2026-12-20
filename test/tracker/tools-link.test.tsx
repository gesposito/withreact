// The link an item carries to the app where its work happens: what item.link
// sets and clears, what it refuses, and where the link shows up afterwards.
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_TRACKER,
  findItem,
  HUMAN,
  reduce,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { mountTracker, run, type TrackerHarness } from "./harness";

const NOW = 1_700_000_000_000;

function fixture(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  state = reduce(state, {
    type: "create",
    title: "Yours to finish",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, {
    type: "create",
    title: "Draft the page",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, {
    type: "create",
    title: "Finished last week",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, { type: "close", id: "t3", by: HUMAN, now: NOW });
  return state;
}

let harness: TrackerHarness;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: item.link", () => {
  it("Scenario: Link set by a machine agent — the route lands on the item with its note", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = await run(() =>
      harness.call("item.link", {
        id: "t2",
        app: "/kickoff#page",
        as: "Claude Code",
      }),
    );

    const item = findItem(harness.state(), "t2")!;
    expect(item.app).toBe("/kickoff#page");
    expect(item.notes.at(-1)?.text).toBe("Linked to /kickoff#page");
    expect(item.notes.at(-1)?.kind).toBe("decision");
    expect(item.notes.at(-1)?.by).toEqual({
      kind: "machine",
      name: "Claude Code",
    });
    expect(result).toMatchObject({
      ok: true,
      item: { id: "t2", app: "/kickoff#page" },
    });
  });

  it("clears the link on an empty string, leaving a note that says so", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() =>
      harness.call("item.link", { id: "t2", app: "/kickoff#page" }),
    );
    await run(() => harness.call("item.link", { id: "t2", app: "" }));

    const item = findItem(harness.state(), "t2")!;
    expect(item.app).toBeNull();
    expect(item.notes.at(-1)?.text).toBe("Link removed");
  });

  it("does not ask the person, and refuses an item that is done", async () => {
    harness = await mountTracker({ tracker: fixture() });

    await run(() => harness.call("item.link", { id: "t1", app: "/kickoff" }));
    expect(screen.queryByText(/The agent is asking/)).toBeNull();

    const refused = await run(() =>
      harness.call("item.link", { id: "t3", app: "/kickoff" }),
    );
    expect(refused).toMatchObject({
      ok: false,
      error: { code: "INVALID_TRANSITION" },
    });
    expect(findItem(harness.state(), "t3")?.app).toBeNull();
  });

  it("returns the single-item result with its summary and the tracker's revision", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = (await run(() =>
      harness.call("item.link", { id: "t1", app: "/handoff" }),
    )) as {
      ok: boolean;
      summary: string;
      revision: number;
    };

    expect(result.ok).toBe(true);
    expect(result.summary).toBe("t1 · P2 · Inbox · Yours to finish");
    expect(result.revision).toBe(harness.state().revision);
  });
});

describe("Requirement: Items carry an app link", () => {
  it("Scenario: External link refused — the result is INVALID_INPUT and the item is unchanged", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = await run(() =>
      harness.call("item.link", { id: "t1", app: "https://example.com" }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(findItem(harness.state(), "t1")?.app).toBeNull();
    expect(findItem(harness.state(), "t1")?.notes).toHaveLength(0);
  });

  it("refuses a protocol-relative link and one that is not a path", async () => {
    harness = await mountTracker({ tracker: fixture() });

    expect(
      await run(() =>
        harness.call("item.link", { id: "t1", app: "//example.com" }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(
      await run(() => harness.call("item.link", { id: "t1", app: "kickoff" })),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
  });

  it("refuses a link the URL parser would read as a host", async () => {
    harness = await mountTracker({ tracker: fixture() });

    for (const app of ["/\\evil.example", "/\t/evil.example"]) {
      expect(
        await run(() => harness.call("item.link", { id: "t1", app })),
      ).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      expect(
        await run(() => harness.call("item.create", { title: "Planted", app })),
      ).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    }
    expect(findItem(harness.state(), "t1")?.app).toBeNull();
    expect(harness.state().items).toHaveLength(3);
  });
});

describe("Requirement: item.create accepts app", () => {
  it("Scenario: Create with a link — the new item carries the route", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = (await run(() =>
      harness.call("item.create", {
        title: "Draft the brief",
        app: "/kickoff#brief",
      }),
    )) as {
      item: { id: string; app: string };
    };

    expect(result.item.app).toBe("/kickoff#brief");
    expect(findItem(harness.state(), result.item.id)?.app).toBe(
      "/kickoff#brief",
    );
  });

  it("refuses a created item whose link leaves the site", async () => {
    harness = await mountTracker({ tracker: fixture() });

    const result = await run(() =>
      harness.call("item.create", {
        title: "Elsewhere",
        app: "https://example.com",
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(harness.state().items).toHaveLength(3);
  });
});

describe("Requirement: Snapshot and views carry the link", () => {
  it("Scenario: Snapshot shows links — the entry for t2 has its app", async () => {
    harness = await mountTracker({ tracker: fixture() });
    await run(() =>
      harness.call("item.link", { id: "t2", app: "/kickoff#page" }),
    );

    const snapshot = (await run(() =>
      harness.call("tracker.snapshot", {}),
    )) as {
      byStatus: Record<string, Array<{ id: string; app: string | null }>>;
    };

    const entry = snapshot.byStatus.inbox.find((item) => item.id === "t2");
    expect(entry?.app).toBe("/kickoff#page");
    expect(
      snapshot.byStatus.inbox.find((item) => item.id === "t1")?.app,
    ).toBeNull();
  });
});
