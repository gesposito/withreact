// One read of the whole room: what it carries, how much of it, and when it
// says a pane is not ready yet.
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ROOM, type RoomState } from "@/kickoff/lib/room";
import {
  boundSummary,
  SNAPSHOT_BOUNDS,
  SNAPSHOT_MAX_BYTES,
  type RoomSnapshot,
} from "@/kickoff/lib/snapshot";
import { mountRoom, run, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let brief: StubSurface;
let diagram: StubSurface;
let page: StubSurface;

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
});

/** The four sections of the sample brief. */
const HEADINGS = ["Why now", "Who it is for", "How it works", "When it ships"];

const snapshot = async (): Promise<RoomSnapshot> =>
  (await run(() => harness.call("kickoff.snapshot", {}))) as RoomSnapshot;

/** Lets a surface's debounced report of an editor change land. */
const tick = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  window.localStorage.clear();
  brief = stubSurface("brief", {
    summary: (items) => ({
      headings: [...HEADINGS, ...items.map((item) => item.text)],
      words: 120,
      signedOff: false,
    }),
  });
  diagram = stubSurface("diagram", {
    summary: (items) => ({
      count: items.length,
      bounds: null,
      labels: items.map((item) => item.text),
    }),
  });
  page = stubSurface("page", {
    summary: (items) => ({
      title: "Aurora",
      blocks: items.map((item) => ({ id: item.id, type: "Hero" })),
      published: false,
    }),
  });
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

/** Mounts the room and lets the editors arrive. */
async function ready(...stubs: StubSurface[]): Promise<void> {
  await act(async () => {
    for (const stub of stubs) stub.setReady(true);
    await harness.fake.settle();
  });
}

describe("Requirement: kickoff.snapshot reads the whole room", () => {
  it("Scenario: Whole room in one read — every pane is summarised and the withheld list names page.publish", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(brief, diagram, page);
    await act(async () => {
      page.adapter.add("a hero");
    });

    const result = await snapshot();

    expect(result.launch).toEqual({ name: "Aurora launch week" });
    expect(result.surfaces.brief).toMatchObject({
      headings: HEADINGS,
      words: 120,
      signedOff: false,
    });
    expect(result.surfaces.diagram).toMatchObject({ count: 0, labels: [] });
    expect(result.surfaces.page).toMatchObject({
      title: "Aurora",
      blocks: [{ type: "Hero" }],
      published: false,
    });
    expect(result.withheld).toContain("page.publish");
    expect(result.withheld).toContain("kickoff.reset");
    expect(result.focused).toBeNull();
  });

  it("Scenario: Surface not ready — the pane whose editor has not loaded answers { ready: false }", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(brief, page);

    const result = await snapshot();

    expect(result.surfaces.diagram).toEqual({ ready: false });
    expect(result.surfaces.brief).toMatchObject({ words: 120 });
    expect(result.surfaces.page).toMatchObject({ title: "Aurora" });
  });

  it("is read-only and its result is untrusted content", async () => {
    harness = await mountRoom({ surfaces: [brief], room: loaded() });
    const listed = harness.fake
      .tools()
      .find((entry) => entry.name === "kickoff.snapshot");

    expect(listed?.annotations).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
  });

  it("names everyone who has written in the room", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(diagram);

    await run(() =>
      harness.call("diagram.add", { text: "a box", as: "Claude Code" }),
    );
    await harness.settle();

    expect((await snapshot()).workers).toEqual(["Claude Code"]);
  });
});

describe("Requirement: The snapshot is bounded", () => {
  it("Scenario: Large diagram — the count is the whole scene and the labels stop at sixty", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(diagram);
    await act(async () => {
      for (let i = 0; i < 200; i += 1) diagram.adapter.add(`shape ${i}`);
    });

    const result = (await snapshot()).surfaces.diagram as {
      count: number;
      labels: string[];
    };

    expect(result.count).toBe(200);
    expect(result.labels).toHaveLength(SNAPSHOT_BOUNDS.labels);
    expect(JSON.stringify(await snapshot()).length).toBeLessThan(16 * 1024);
  });

  it("stays under its ceiling when every pane fills its lists with long strings", async () => {
    const long = "y".repeat(400);
    const rows = <T,>(count: number, make: (index: number) => T): T[] =>
      Array.from({ length: count }, (_, i) => make(i));
    brief = stubSurface("brief", {
      summary: () => ({
        headings: rows(SNAPSHOT_BOUNDS.headings, () => long),
        words: 9,
        signedOff: false,
      }),
    });
    diagram = stubSurface("diagram", {
      summary: () => ({
        count: 500,
        bounds: null,
        labels: rows(SNAPSHOT_BOUNDS.labels, () => long),
      }),
    });
    page = stubSurface("page", {
      summary: () => ({
        title: long,
        blocks: rows(SNAPSHOT_BOUNDS.blocks, (i) => ({
          id: `${i}${long}`,
          type: long,
        })),
        published: false,
      }),
    });
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(brief, diagram, page);

    const result = await snapshot();

    expect(
      new TextEncoder().encode(JSON.stringify(result)).length,
    ).toBeLessThan(SNAPSHOT_MAX_BYTES);
    // Every pane is still in the answer, cut rather than dropped, and what a
    // pane counts rather than lists is untouched.
    expect(Object.keys(result.surfaces)).toEqual(["brief", "diagram", "page"]);
    expect((result.surfaces.diagram as { count: number }).count).toBe(500);
    expect(
      (result.surfaces.brief as { headings: string[] }).headings.length,
    ).toBeGreaterThan(0);
  });

  it("cuts each list to its own bound and every string to 120 characters", () => {
    const long = "x".repeat(400);
    const bounded = boundSummary({
      headings: Array.from({ length: 60 }, () => long),
      labels: Array.from({ length: 80 }, () => "l"),
      blocks: Array.from({ length: 140 }, (_, i) => ({
        id: `b${i}`,
        type: long,
      })),
      events: Array.from({ length: 90 }, (_, i) => ({
        id: `e${i}`,
        title: long,
        start: "2026-09-01",
      })),
      other: Array.from({ length: 300 }, () => 1),
      title: long,
    }) as Record<string, unknown[]> & { title: string };

    expect(bounded.headings).toHaveLength(SNAPSHOT_BOUNDS.headings);
    expect(bounded.labels).toHaveLength(SNAPSHOT_BOUNDS.labels);
    expect(bounded.blocks).toHaveLength(SNAPSHOT_BOUNDS.blocks);
    expect(bounded.events).toHaveLength(SNAPSHOT_BOUNDS.events);
    expect(bounded.other).toHaveLength(SNAPSHOT_BOUNDS.list);
    expect(bounded.title).toHaveLength(SNAPSHOT_BOUNDS.text);
    expect((bounded.headings[0] as string).endsWith("…")).toBe(true);
  });

  it("leaves a pane that is not ready alone", () => {
    expect(boundSummary({ ready: false })).toEqual({ ready: false });
  });

  it("bounds a field named after something every object inherits", () => {
    const bounded = boundSummary({
      toString: ["a", "b"],
      constructor: ["x"],
      labels: ["l"],
    }) as Record<string, unknown[]>;

    expect(bounded.toString).toEqual(["a", "b"]);
    expect(bounded.constructor).toEqual(["x"]);
    expect(bounded.labels).toEqual(["l"]);
  });

  it("answers for a summary that points back at itself instead of overflowing", () => {
    const scene: Record<string, unknown> = { title: "Aurora" };
    scene.parent = scene;
    scene.blocks = [{ id: "b1", scene }];

    const bounded = boundSummary(scene) as {
      title: string;
      parent: unknown;
      blocks: Array<{ id: string; scene: unknown }>;
    };

    expect(bounded.title).toBe("Aurora");
    expect(bounded.parent).toBeNull();
    expect(bounded.blocks[0]).toEqual({ id: "b1", scene: null });
    expect(() => JSON.stringify(bounded)).not.toThrow();
  });
});

describe("Requirement: The revision moves on every mutation", () => {
  it("Scenario: Human edit bumps the revision — the next snapshot reports one more", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(brief);
    const before = (await snapshot()).revision;

    // The person types in the pane; the surface puts its slot in the room.
    await act(async () => {
      brief.adapter.add("Why now, in one line");
      await tick();
    });

    expect((await snapshot()).revision).toBe(before + 1);
  });

  it("counts a tool's edit once, though the editor reports it too", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(page);
    const before = (await snapshot()).revision;

    await run(() => harness.call("page.add", { text: "a hero" }));
    await act(async () => {
      await tick();
    });

    expect((await snapshot()).revision).toBe(before + 1);
  });
});

describe("Requirement: The snapshot reads live state", () => {
  it("Scenario: Fresh read — a heading the person just typed is in the result", async () => {
    harness = await mountRoom({
      surfaces: [brief, diagram, page],
      room: loaded(),
    });
    await ready(brief);

    await act(async () => {
      brief.adapter.add("Why now, in one line");
    });
    const result = (await snapshot()).surfaces.brief as { headings: string[] };

    expect(result.headings).toContain("Why now, in one line");
  });
});
