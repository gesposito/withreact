// One `diagram.add` call turned into element skeletons, with no canvas behind
// it: the boxes a caller left the size of, the ids an arrow may name, the
// elements already on the board that travel with the call, and the refusal that
// draws nothing when an endpoint names neither.
import { describe, expect, it } from "vitest";
import {
  buildSkeleton,
  DEFAULT_BACKGROUND,
  DEFAULT_HEIGHT,
  DEFAULT_STROKE,
  DEFAULT_WIDTH,
  freeId,
  slug,
  type Box,
  type SkeletonBuild,
  type SkeletonOutcome,
} from "@/kickoff/surfaces/diagram/skeleton";

/** A skeleton as this test reads it; the editor's own union hides the fields behind its element types. */
interface Skeleton {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  label?: { text: string };
  backgroundColor?: string;
  strokeColor?: string;
  customData?: { by?: string };
  start?: { id: string };
  end?: { id: string };
}

const built = (outcome: SkeletonOutcome): SkeletonBuild & { rows: Skeleton[] } => {
  if (!outcome.ok) throw new Error(`expected a build, got ${outcome.code}`);
  return { ...outcome, rows: outcome.skeletons as unknown as Skeleton[] };
};

/** The four boxes of the demo, laid out left to right. */
const FOUR = [
  { type: "rectangle" as const, id: "browser", x: 0, y: 0, label: "Browser" },
  { type: "rectangle" as const, id: "agent", x: 300, y: 0, label: "Agent" },
  { type: "rectangle" as const, id: "page", x: 600, y: 0, label: "Page" },
  { type: "rectangle" as const, id: "plan", x: 900, y: 0, label: "Plan" },
];

const ARROWS = [
  { from: "browser", to: "agent", label: "asks" },
  { from: "agent", to: "page", label: "writes" },
  { from: "page", to: "plan" },
];

describe("Requirement: diagram.add draws shapes and bound arrows in one call", () => {
  it("Scenario: Four boxes and three arrows — every box keeps its label and every arrow names both ends", () => {
    const { rows, ids, carried } = built(buildSkeleton({ shapes: FOUR, arrows: ARROWS }, []));

    expect(rows.filter((entry) => entry.type === "rectangle")).toHaveLength(4);
    expect(rows.filter((entry) => entry.type === "arrow")).toHaveLength(3);
    expect(rows.slice(0, 4).map((entry) => entry.label?.text)).toEqual(["Browser", "Agent", "Page", "Plan"]);
    expect(ids.slice(0, 4)).toEqual(["browser", "agent", "page", "plan"]);
    expect(carried).toEqual([]);

    const arrows = rows.filter((entry) => entry.type === "arrow");
    expect(arrows.map((entry) => [entry.start?.id, entry.end?.id])).toEqual([
      ["browser", "agent"],
      ["agent", "page"],
      ["page", "plan"],
    ]);
    expect(arrows[0].label?.text).toBe("asks");
    expect(arrows[2].label).toBeUndefined();
    // The arrow leaves the right edge of one box and lands on the left edge of the next.
    expect(arrows[0]).toMatchObject({ x: DEFAULT_WIDTH, y: DEFAULT_HEIGHT / 2, width: 100, height: 0 });
  });

  it("gives a shape the size, the fill and the stroke the pane draws with when the call leaves them out", () => {
    const { rows } = built(buildSkeleton({ shapes: [{ type: "ellipse", x: 10, y: 20, label: "Queue" }] }, []));

    expect(rows[0]).toMatchObject({
      type: "ellipse",
      x: 10,
      y: 20,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      backgroundColor: DEFAULT_BACKGROUND,
      strokeColor: DEFAULT_STROKE,
    });
    expect(rows[0].id).toBe("queue");
  });

  it("keeps the size, the fill and the stroke a call asks for", () => {
    const { rows } = built(
      buildSkeleton(
        { shapes: [{ type: "diamond", x: 0, y: 0, width: 120, height: 60, backgroundColor: "#dcefe3", strokeColor: "#1e6b4b" }] },
        [],
      ),
    );

    expect(rows[0]).toMatchObject({
      type: "diamond",
      width: 120,
      height: 60,
      backgroundColor: "#dcefe3",
      strokeColor: "#1e6b4b",
    });
    expect(rows[0].label).toBeUndefined();
  });

  it("draws a text shape as its own words, with no box and no fill", () => {
    const { rows, ids } = built(buildSkeleton({ shapes: [{ type: "text", x: 5, y: 6, label: "one tab, four editors" }] }, []));

    expect(rows[0]).toMatchObject({ type: "text", x: 5, y: 6, text: "one tab, four editors", strokeColor: DEFAULT_STROKE });
    expect(rows[0].width).toBeUndefined();
    expect(rows[0].height).toBeUndefined();
    expect(rows[0].backgroundColor).toBeUndefined();
    expect(ids).toEqual(["one-tab-four-editors"]);
  });

  it("stamps the caller into every element it draws", () => {
    const { rows } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", id: "a", x: 0, y: 0 }, { type: "text", x: 0, y: 0, label: "note" }], arrows: [] }, [], {
        by: "Claude Code",
      }),
    );

    expect(rows.every((entry) => entry.customData?.by === "Claude Code")).toBe(true);
  });

  it("never gives a new element an id the canvas has spoken for, a deleted one included", () => {
    const { ids } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", id: "agent", x: 0, y: 0, label: "Agent" }] }, [], { taken: ["agent"] }),
    );

    expect(ids).toEqual(["agent-2"]);
  });

  it("names an arrow past the id a deleted arrow between the same two boxes still holds", () => {
    const browser: Box = { id: "browser", x: 0, y: 0, width: 200, height: 90 };
    const agent: Box = { id: "agent", x: 300, y: 0, width: 200, height: 90 };
    const { rows, ids } = built(
      buildSkeleton({ arrows: [{ from: "browser", to: "agent" }] }, [browser, agent], {
        taken: ["browser", "agent", "arrow-browser-agent"],
      }),
    );

    expect(ids).toEqual(["arrow-browser-agent-2"]);
    // The new arrow still binds to the boxes themselves.
    expect(rows[0]).toMatchObject({ type: "arrow", start: { id: "browser" }, end: { id: "agent" } });
  });

  it("answers EMPTY for a call that draws nothing", () => {
    expect(buildSkeleton({}, [])).toEqual({ ok: false, code: "EMPTY" });
    expect(buildSkeleton({ shapes: [], arrows: [] }, [])).toEqual({ ok: false, code: "EMPTY" });
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — Scenario: Arrow to an existing element", () => {
  const s1: Box = { id: "s1", x: 400, y: 100, width: 200, height: 90 };

  it("binds to the element already on the canvas and carries it through the converter", () => {
    const { rows, carried, ids } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", id: "n", x: 0, y: 100, label: "New" }], arrows: [{ from: "n", to: "s1" }] }, [s1]),
    );

    const arrow = rows.find((entry) => entry.type === "arrow")!;
    expect(arrow.start?.id).toBe("n");
    expect(arrow.end?.id).toBe("s1");
    expect(carried).toEqual(["s1"]);
    expect(ids).toEqual(["n", "arrow-n-s1"]);
    // The board's own element is not redrawn: the call only names it.
    expect(rows.some((entry) => entry.id === "s1")).toBe(false);
  });

  it("carries each end once, however many arrows name it", () => {
    const s2: Box = { id: "s2", x: 400, y: 300, width: 200, height: 90 };
    const { carried } = built(
      buildSkeleton({ arrows: [{ from: "s1", to: "s2" }, { from: "s2", to: "s1" }] }, [s1, s2]),
    );

    expect(carried.sort()).toEqual(["s1", "s2"]);
  });

  it("gives a shape whose id is already on the canvas a free one, and binds this call's arrows to that", () => {
    const { rows, ids, carried } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", id: "s1", x: 0, y: 0, label: "Another" }], arrows: [{ from: "s1", to: "s1" }] }, [s1]),
    );

    expect(ids[0]).toBe("s1-2");
    expect(carried).toEqual([]);
    const arrow = rows.find((entry) => entry.type === "arrow")!;
    expect(arrow.start?.id).toBe("s1-2");
    expect(arrow.end?.id).toBe("s1-2");
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — Scenario: Unknown endpoint", () => {
  it("draws nothing and names the id neither the call nor the canvas has", () => {
    const outcome = buildSkeleton(
      { shapes: [{ type: "rectangle", id: "a", x: 0, y: 0 }], arrows: [{ from: "a", to: "nowhere" }] },
      [{ id: "s1", x: 0, y: 0, width: 10, height: 10 }],
    );

    expect(outcome).toEqual({ ok: false, code: "UNKNOWN_ID", unknown: ["nowhere"] });
  });

  it("names every unknown endpoint once", () => {
    const outcome = buildSkeleton({ arrows: [{ from: "x", to: "y" }, { from: "x", to: "s1" }] }, [
      { id: "s1", x: 0, y: 0, width: 10, height: 10 },
    ]);

    expect(outcome).toMatchObject({ ok: false, code: "UNKNOWN_ID" });
    expect((outcome as { unknown: string[] }).unknown.sort()).toEqual(["x", "y"]);
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — ids a caller can refer to", () => {
  it("makes an id a caller can read and refer to out of a label", () => {
    expect(slug("Browser tab")).toBe("browser-tab");
    expect(slug("  ¡Hola!  ")).toBe("hola");
    expect(slug("···")).toBe("");
    expect(freeId("browser", (id) => id === "browser")).toBe("browser-2");
    expect(freeId("browser", (id) => ["browser", "browser-2"].includes(id))).toBe("browser-3");
    expect(freeId("browser", () => false)).toBe("browser");
  });
});
