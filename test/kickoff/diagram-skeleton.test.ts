// One `diagram.add` call turned into element skeletons, with no canvas behind
// it: the box a label makes, the columns the pane lays the shapes a caller left
// the position of out in, the ids an arrow may name, the elements already on
// the board that travel with the call, and the refusal that draws nothing when
// an endpoint names neither.
import { describe, expect, it } from "vitest";
import {
  arrowLabel,
  ARROW_WRAP_CHARS,
  buildSkeleton,
  COLUMN_GAP,
  DEFAULT_BACKGROUND,
  DEFAULT_HEIGHT,
  DEFAULT_STROKE,
  DEFAULT_WIDTH,
  EDGE_FAR,
  EDGE_NEAR,
  freeId,
  LABEL_AIR,
  LANE_AIR,
  LANE_EDGE,
  LANE_GAP,
  LANE_MARGIN,
  LEG_OUT,
  labelBox,
  MAX_LABEL_WIDTH,
  slug,
  wrapLabel,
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
  points?: number[][];
  start?: { id: string };
  end?: { id: string };
}

const built = (
  outcome: SkeletonOutcome,
): SkeletonBuild & { rows: Skeleton[] } => {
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
    const { rows, ids, carried } = built(
      buildSkeleton({ shapes: FOUR, arrows: ARROWS }, []),
    );

    expect(rows.filter((entry) => entry.type === "rectangle")).toHaveLength(4);
    expect(rows.filter((entry) => entry.type === "arrow")).toHaveLength(3);
    expect(rows.slice(0, 4).map((entry) => entry.label?.text)).toEqual([
      "Browser",
      "Agent",
      "Page",
      "Plan",
    ]);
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
    expect(arrows[0]).toMatchObject({
      x: rows[0].width,
      y: rows[0].height! / 2,
      width: 100,
      height: 0,
    });
  });

  it("gives a shape the size, the fill and the stroke the pane draws with when the call leaves them out", () => {
    const { rows } = built(
      buildSkeleton(
        { shapes: [{ type: "ellipse", x: 10, y: 20, label: "Queue" }] },
        [],
      ),
    );

    // "Queue" is 5 characters, so even scaled for an ellipse it asks for
    // 5 x 11 + 80 = 135 px x sqrt 2 = 191 and the pane's own 200 stands; one
    // line of it with the padding around it is 105 px, taller than the pane's own 90.
    expect(rows[0]).toMatchObject({
      type: "ellipse",
      x: 10,
      y: 20,
      width: DEFAULT_WIDTH,
      height: 105,
      backgroundColor: DEFAULT_BACKGROUND,
      strokeColor: DEFAULT_STROKE,
    });
    expect(DEFAULT_WIDTH).toBe(200);
    expect(DEFAULT_HEIGHT).toBe(90);
    expect(rows[0].id).toBe("queue");
  });

  it("keeps the size, the fill and the stroke a call asks for", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            {
              type: "diamond",
              x: 0,
              y: 0,
              width: 120,
              height: 60,
              backgroundColor: "#dcefe3",
              strokeColor: "#1e6b4b",
            },
          ],
        },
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

  it("draws a text shape as its own words, with no box and no fill, whatever size the call asked for", () => {
    const { rows, ids } = built(
      buildSkeleton(
        {
          shapes: [
            {
              type: "text",
              x: 5,
              y: 6,
              width: 400,
              height: 300,
              label: "one tab, four editors",
            },
          ],
        },
        [],
      ),
    );

    expect(rows[0]).toMatchObject({
      type: "text",
      x: 5,
      y: 6,
      text: "one tab, four editors",
      strokeColor: DEFAULT_STROKE,
    });
    // The editor measures a text element from its own words, so the 400 x 300 goes nowhere.
    expect(rows[0].width).toBeUndefined();
    expect(rows[0].height).toBeUndefined();
    expect(rows[0].backgroundColor).toBeUndefined();
    expect(ids).toEqual(["one-tab-four-editors"]);
  });

  it("stamps the caller into every element it draws", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "a", x: 0, y: 0 },
            { type: "text", x: 0, y: 0, label: "note" },
          ],
          arrows: [],
        },
        [],
        {
          by: "Claude Code",
        },
      ),
    );

    expect(rows.every((entry) => entry.customData?.by === "Claude Code")).toBe(
      true,
    );
  });

  it("never gives a new element an id the canvas has spoken for, a deleted one included", () => {
    const { ids } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "agent", x: 0, y: 0, label: "Agent" },
          ],
        },
        [],
        { taken: ["agent"] },
      ),
    );

    expect(ids).toEqual(["agent-2"]);
  });

  it("names an arrow past the id a deleted arrow between the same two boxes still holds", () => {
    const browser: Box = { id: "browser", x: 0, y: 0, width: 200, height: 90 };
    const agent: Box = { id: "agent", x: 300, y: 0, width: 200, height: 90 };
    const { rows, ids } = built(
      buildSkeleton(
        { arrows: [{ from: "browser", to: "agent" }] },
        [browser, agent],
        {
          taken: ["browser", "agent", "arrow-browser-agent"],
        },
      ),
    );

    expect(ids).toEqual(["arrow-browser-agent-2"]);
    // The new arrow still binds to the boxes themselves.
    expect(rows[0]).toMatchObject({
      type: "arrow",
      start: { id: "browser" },
      end: { id: "agent" },
    });
  });

  it("answers EMPTY for a call that draws nothing", () => {
    expect(buildSkeleton({}, [])).toEqual({ ok: false, code: "EMPTY" });
    expect(buildSkeleton({ shapes: [], arrows: [] }, [])).toEqual({
      ok: false,
      code: "EMPTY",
    });
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — the edge an arrow leaves by", () => {
  /** Two boxes the caller placed, and the arrow between them as the skeleton draws it. */
  const between = (
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): Skeleton => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "a", ...from },
            { type: "rectangle", id: "b", ...to },
          ],
          arrows: [{ from: "a", to: "b" }],
        },
        [],
      ),
    );
    return rows.find((entry) => entry.type === "arrow")!;
  };

  it("leaves the right edge for a box to the right and lands on its left edge", () => {
    // Both boxes are the pane's own 200 x 90, so the arrow runs at half their height.
    expect(between({ x: 0, y: 0 }, { x: 400, y: 0 })).toMatchObject({
      x: 200,
      y: 45,
      width: 200,
      height: 0,
    });
  });

  it("leaves the left edge for a box to the left and lands on its right edge", () => {
    expect(between({ x: 400, y: 0 }, { x: 0, y: 0 })).toMatchObject({
      x: 400,
      y: 45,
      width: -200,
      height: 0,
    });
  });

  it("leaves the bottom edge for a box below and lands on its top edge", () => {
    expect(between({ x: 0, y: 0 }, { x: 0, y: 300 })).toMatchObject({
      x: 100,
      y: 90,
      width: 0,
      height: 210,
    });
  });

  it("leaves the top edge for a box above and lands on its bottom edge", () => {
    expect(between({ x: 0, y: 300 }, { x: 0, y: 0 })).toMatchObject({
      x: 100,
      y: 300,
      width: 0,
      height: -210,
    });
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — Scenario: Arrow to an existing element", () => {
  const s1: Box = { id: "s1", x: 400, y: 100, width: 200, height: 90 };

  it("binds to the element already on the canvas and carries it through the converter", () => {
    const { rows, carried, ids } = built(
      buildSkeleton(
        {
          shapes: [{ type: "rectangle", id: "n", x: 0, y: 100, label: "New" }],
          arrows: [{ from: "n", to: "s1" }],
        },
        [s1],
      ),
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
      buildSkeleton(
        {
          arrows: [
            { from: "s1", to: "s2" },
            { from: "s2", to: "s1" },
          ],
        },
        [s1, s2],
      ),
    );

    expect(carried.sort()).toEqual(["s1", "s2"]);
  });

  it("gives a shape whose id is already on the canvas a free one, and binds this call's arrows to that", () => {
    const { rows, ids, carried } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "s1", x: 0, y: 0, label: "Another" },
          ],
          arrows: [{ from: "s1", to: "s1" }],
        },
        [s1],
      ),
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
      {
        shapes: [{ type: "rectangle", id: "a", x: 0, y: 0 }],
        arrows: [{ from: "a", to: "nowhere" }],
      },
      [{ id: "s1", x: 0, y: 0, width: 10, height: 10 }],
    );

    expect(outcome).toEqual({
      ok: false,
      code: "UNKNOWN_ID",
      unknown: ["nowhere"],
    });
  });

  it("names every unknown endpoint once", () => {
    const outcome = buildSkeleton(
      {
        arrows: [
          { from: "x", to: "y" },
          { from: "x", to: "s1" },
        ],
      },
      [{ id: "s1", x: 0, y: 0, width: 10, height: 10 }],
    );

    expect(outcome).toMatchObject({ ok: false, code: "UNKNOWN_ID" });
    expect((outcome as { unknown: string[] }).unknown.sort()).toEqual([
      "x",
      "y",
    ]);
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — ids a caller can refer to", () => {
  it("makes an id a caller can read and refer to out of a label", () => {
    expect(slug("Browser tab")).toBe("browser-tab");
    expect(slug("  ¡Hola!  ")).toBe("hola");
    expect(slug("···")).toBe("");
    expect(freeId("browser", (id) => id === "browser")).toBe("browser-2");
    expect(
      freeId("browser", (id) => ["browser", "browser-2"].includes(id)),
    ).toBe("browser-3");
    expect(freeId("browser", () => false)).toBe("browser");
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — a box that fits its label", () => {
  it("estimates a label at the editor's font size: about 11 px a character, 25 px a line, 40 px of padding a side", () => {
    expect(wrapLabel("one two three")).toEqual(["one two three"]);
    // 13 characters at 11 px, one line at 25 px, 40 px of padding on each side.
    expect(labelBox("one two three")).toEqual({ width: 223, height: 105 });
    expect(wrapLabel("Live tool registry, owned by the wrapper")).toEqual([
      "Live tool registry, owned",
      "by the wrapper",
    ]);
    // A word too long for a line of its own is broken, the way the editor breaks one.
    expect(wrapLabel("supercalifragilisticexpialidocious")).toEqual([
      "supercalifragilisticexpia",
      "lidocious",
    ]);
    // A label of nothing asks for nothing.
    expect(labelBox("   ")).toEqual({ width: 0, height: 0 });
  });

  it("Scenario: The box grows to its label — a long label makes the box wider and taller than the pane's own size", () => {
    const label = "React page: one import + one wrapper";
    const { rows } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", x: 0, y: 0, label }] }, []),
    );

    // "React page: one import +" and "one wrapper": 24 characters at 11 px
    // plus the padding is 344, and two lines plus the padding is 130.
    expect(wrapLabel(label)).toEqual([
      "React page: one import +",
      "one wrapper",
    ]);
    expect(rows[0]).toMatchObject({ width: 344, height: 130 });
    expect(rows[0].width).toBeLessThanOrEqual(MAX_LABEL_WIDTH);
  });

  it("wraps rather than widens past the width a label may reach, so the words become lines", () => {
    const label = "mounted component A: offers tools while mounted";
    const { rows } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", x: 0, y: 0, label }] }, []),
    );

    // The wrap is the cap: no line of 25 characters can ask for a box past 360.
    expect(wrapLabel(label)).toEqual([
      "mounted component A:",
      "offers tools while",
      "mounted",
    ]);
    expect(rows[0]).toMatchObject({ width: 300, height: 155 });
    expect(rows[0].width).toBeLessThanOrEqual(MAX_LABEL_WIDTH);
  });

  it("Scenario: A size below the label's need is raised — the call's size is the least the box may be", () => {
    const label = "Live tool registry, owned by the wrapper";
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", x: 0, y: 0, width: 120, height: 40, label },
          ],
        },
        [],
      ),
    );

    // 25 characters at 11 px and two lines, not the 120 x 40 the call asked for.
    expect(rows[0]).toMatchObject({ width: 355, height: 130 });
  });

  it("gives an ellipse and a diamond the wider box the editor's own text room asks for", () => {
    const label = "Live tool registry, owned by the wrapper";
    const drawn = (type: "rectangle" | "ellipse" | "diamond") =>
      built(buildSkeleton({ shapes: [{ type, x: 0, y: 0, label }] }, []))
        .rows[0];

    // The label wraps to "Live tool registry, owned" and "by the wrapper", so
    // its widest line is 25 characters: 25 x 11 + 80 = 355 px in a rectangle's
    // terms, x sqrt 2 in an ellipse and x 2 in a diamond. Two lines and the
    // padding stand 130 px tall whichever shape holds them.
    expect(drawn("rectangle")).toMatchObject({ width: 355, height: 130 });
    expect(drawn("ellipse")).toMatchObject({ width: 503, height: 130 });
    expect(drawn("diamond")).toMatchObject({ width: 710, height: 130 });

    // What the editor would let the words use of each of those boxes, against
    // the 275 px the widest line takes.
    expect(355 - 10).toBeGreaterThanOrEqual(25 * 11);
    expect(Math.round((503 / 2) * Math.SQRT2) - 10).toBeGreaterThanOrEqual(
      25 * 11,
    );
    expect(Math.round(710 / 2) - 10).toBeGreaterThanOrEqual(25 * 11);
  });

  it("leaves a size the label has room in, past the width a label alone may reach", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            {
              type: "rectangle",
              x: 0,
              y: 0,
              width: 500,
              height: 300,
              label: "Hub",
            },
          ],
        },
        [],
      ),
    );

    expect(rows[0]).toMatchObject({ width: 500, height: 300 });
  });
});

/** Whether two boxes share any of the board. */
const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/** The boxes a build drew, as the layout left them. */
const boxesOf = (rows: Skeleton[]): Box[] =>
  rows
    .filter((row) => row.type !== "arrow")
    .map((row) => ({
      id: row.id,
      x: row.x,
      y: row.y,
      width: row.width ?? 0,
      height: row.height ?? 0,
    }));

describe("Requirement: diagram.add draws shapes and bound arrows in one call — the pane's own layout", () => {
  /** Shapes with nothing said about where they go; a short label leaves the box the pane's own 200 x 105. */
  const loose = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      type: "rectangle" as const,
      id: `n${index}`,
      label: `Box ${index}`,
    }));

  it("Scenario: Four shapes in a chain make four columns — one column per rank, left to right", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: loose(4),
          arrows: [
            { from: "n0", to: "n1" },
            { from: "n1", to: "n2" },
            { from: "n2", to: "n3" },
          ],
        },
        [],
      ),
    );
    const drawn = boxesOf(rows);

    // A column of one 200 px box and an 80 px gap steps 280 px each time.
    expect(drawn.map((box) => box.x)).toEqual([0, 280, 560, 840]);
    expect(drawn.map((box) => box.y)).toEqual([0, 0, 0, 0]);
    expect(drawn.every((box) => box.width === 200 && box.height === 105)).toBe(
      true,
    );
    expect(
      drawn.every((box, index) =>
        drawn.slice(index + 1).every((other) => !overlap(box, other)),
      ),
    ).toBe(true);
  });

  it("stacks a column in the order the call lists it and centres a box narrower than its column", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "thin", label: "Thin" },
            { type: "rectangle", id: "wide", width: 400, label: "Wide" },
            { type: "rectangle", id: "end", label: "End" },
          ],
          arrows: [
            { from: "thin", to: "end" },
            { from: "wide", to: "end" },
          ],
        },
        [],
      ),
    );
    const [thin, wide, end] = boxesOf(rows);

    // The first column is 400 wide, so the 200 px box sits 100 px in; the
    // second box opens 105 + 40 below it and the next column 400 + 80 across.
    // That column's one box is centred down the 250 px the first stands:
    // (250 - 105) / 2, rounded to a whole pixel.
    expect(thin).toMatchObject({ x: 100, y: 0, width: 200 });
    expect(wide).toMatchObject({ x: 0, y: 145, width: 400 });
    expect(end).toMatchObject({ x: 480, y: 73, width: 200 });
  });

  it("centres a column shorter than the tallest down the block, so its arrows run as matching diagonals", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "hub", label: "Hub" },
            { type: "rectangle", id: "a", label: "A" },
            { type: "rectangle", id: "b", label: "B" },
          ],
          arrows: [
            { from: "hub", to: "a" },
            { from: "hub", to: "b" },
          ],
        },
        [],
      ),
    );
    const [hub, a, b] = boxesOf(rows);
    const arrows = rows.filter((entry) => entry.type === "arrow");

    // A and B stack 250 px tall; the hub's 105 sits 73 px down — 72.5, rounded
    // to a whole pixel — level with the middle of the stack, and the two
    // arrows out of it rise and fall by the same 73 px, give or take that
    // half pixel, rather than one running flat and the other steep.
    expect(hub).toMatchObject({ x: 0, y: 73 });
    expect([a.y, b.y]).toEqual([0, 145]);
    expect(arrows.map((entry) => [entry.y, entry.height])).toEqual([
      [125.5, -73],
      [125.5, 72],
    ]);
  });

  it("breaks a cycle at the arrow that would close it, and ranks the shapes by the rest", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: loose(2),
          arrows: [
            { from: "n0", to: "n1" },
            { from: "n1", to: "n0" },
          ],
        },
        [],
      ),
    );

    expect(boxesOf(rows).map((box) => box.x)).toEqual([0, 280]);
  });

  it("Scenario: Two shapes with no arrows sit in a row below — untouched shapes go in rows of four", () => {
    const { rows } = built(
      buildSkeleton(
        { shapes: loose(4), arrows: [{ from: "n0", to: "n1" }] },
        [],
      ),
    );
    const drawn = boxesOf(rows);

    expect(drawn.slice(0, 2).map((box) => [box.x, box.y])).toEqual([
      [0, 0],
      [280, 0],
    ]);
    // The two the arrow never names open a row 105 + 60 below the columns, 200 + 60 apart.
    expect(drawn.slice(2).map((box) => [box.x, box.y])).toEqual([
      [0, 165],
      [260, 165],
    ]);
    expect(
      drawn.every((box, index) =>
        drawn.slice(index + 1).every((other) => !overlap(box, other)),
      ),
    ).toBe(true);
  });

  it("gives a row of untouched shapes the height of its tallest, and opens the next below that", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "n0", label: "Box 0" },
            { type: "rectangle", id: "tall", height: 300, label: "Tall" },
            { type: "rectangle", id: "n2", label: "Box 2" },
            { type: "rectangle", id: "n3", label: "Box 3" },
            { type: "rectangle", id: "n4", label: "Box 4" },
          ],
        },
        [],
      ),
    );
    const drawn = boxesOf(rows);

    // The second row opens 300 + 60 down, below the tallest box of the first
    // rather than below the 105 px ones beside it.
    expect(drawn.map((box) => box.y)).toEqual([0, 0, 0, 0, 360]);
    expect(drawn.map((box) => box.x)).toEqual([0, 260, 520, 780, 0]);
  });

  it("opens a second call's block below the first call's, not on top of it", () => {
    const first = boxesOf(
      built(
        buildSkeleton(
          { shapes: [{ type: "rectangle", id: "one", label: "One" }] },
          [],
        ),
      ).rows,
    );
    const { rows } = built(
      buildSkeleton(
        { shapes: [{ type: "rectangle", id: "two", label: "Two" }] },
        first,
      ),
    );

    expect(first[0]).toMatchObject({ x: 0, y: 0, height: 105 });
    // The second call reads the first call's boxes as the canvas: 105 + 80.
    expect(rows[0]).toMatchObject({ x: 0, y: 185 });
    expect(overlap(first[0], boxesOf(rows)[0])).toBe(false);
  });

  it("opens a fifth untouched shape on a row of its own", () => {
    const { rows } = built(buildSkeleton({ shapes: loose(5) }, []));
    const drawn = boxesOf(rows);

    expect(drawn.map((box) => box.x)).toEqual([0, 260, 520, 780, 0]);
    expect(drawn.map((box) => box.y)).toEqual([0, 0, 0, 0, 165]);
  });

  it("opens the block below everything already on the canvas", () => {
    const held: Box = { id: "s1", x: 40, y: 200, width: 200, height: 90 };
    const { rows } = built(
      buildSkeleton({ shapes: [{ type: "rectangle", label: "New" }] }, [held]),
    );

    // 200 + 90 of the board's own box, and the 80 px margin below it.
    expect(rows[0]).toMatchObject({ x: 0, y: 370 });
  });

  it("Scenario: A mix keeps placed shapes where they are — the unplaced one clears the placed one", () => {
    const held: Box = { id: "s1", x: 0, y: 0, width: 200, height: 90 };
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "here", x: 600, y: 400, label: "Here" },
            { type: "rectangle", id: "anywhere", label: "Anywhere" },
          ],
        },
        [held],
      ),
    );
    const [placed, laid] = boxesOf(rows);

    // The placed box stands at 400 + 105, which is lower than the board's own
    // box, so the block opens 80 px under it.
    expect(placed).toMatchObject({ x: 600, y: 400, height: 105 });
    expect(laid).toMatchObject({ x: 0, y: 585 });
    expect(overlap(placed, laid)).toBe(false);
    expect(overlap(held, laid)).toBe(false);
  });

  it("reads only the arrows between two shapes it is placing, so a placed end opens no column", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "here", x: 0, y: 0, label: "Here" },
            { type: "rectangle", id: "anywhere", label: "Anywhere" },
          ],
          arrows: [{ from: "here", to: "anywhere" }],
        },
        [],
      ),
    );
    const [, laid] = boxesOf(rows);

    // The arrow leaves a shape the caller placed, so it says nothing about the
    // columns: the unplaced shape opens a row 105 + 80 below it instead.
    expect(laid).toMatchObject({ x: 0, y: 185 });
  });

  it("lays out a shape that carries one coordinate of the two", () => {
    const { rows } = built(
      buildSkeleton(
        { shapes: [{ type: "rectangle", x: 500, label: "Half a place" }] },
        [],
      ),
    );

    expect(rows[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("draws an architecture of seven shapes, none of them given a place, without one box on another", () => {
    const labels = [
      "React page: one import + one wrapper",
      "Live tool registry, owned by the wrapper",
      "mounted component A: offers tools while mounted",
      "mounted component B: offers tools while mounted",
      "browser agent: discovers and invokes WebMCP tools",
      "person in the tab: sees every action and answers",
    ];
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            ...labels.map((label, index) => ({
              id: `s${index}`,
              type: index < 4 ? ("rectangle" as const) : ("ellipse" as const),
              label,
            })),
            {
              type: "text" as const,
              label: "shared in the tab by every caller of its tools",
            },
          ],
          arrows: [
            { from: "s0", to: "s2", label: "renders" },
            { from: "s0", to: "s3", label: "renders" },
            { from: "s2", to: "s1", label: "registers" },
            { from: "s3", to: "s1" },
            { from: "s4", to: "s1", label: "calls" },
            { from: "s5", to: "s4" },
          ],
        },
        [],
      ),
    );
    const drawn = boxesOf(rows);

    // Three columns: the page and the person, what they reach, and the
    // registry. The first is 487 wide because the person's ellipse is, so the
    // page's 344 sits 72 px in; the second opens 137 px later — "renders" is
    // 7 characters and the gap gives it 60 px of air — and is 487 wide too, so
    // the 300 px boxes sit 94 px in; the third opens 159 px past that, which is
    // what "registers" asks for. The second column stands 520 px tall, so the
    // first's 300 is centred 110 px down and the third's 130 is 195 px down.
    // The text no arrow names goes 60 px below the lowest of them.
    expect(drawn).toEqual([
      { id: "s0", x: 72, y: 110, width: 344, height: 130 },
      { id: "s1", x: 1270, y: 195, width: 355, height: 130 },
      { id: "s2", x: 718, y: 0, width: 300, height: 155 },
      { id: "s3", x: 718, y: 195, width: 300, height: 155 },
      { id: "s4", x: 624, y: 390, width: 487, height: 130 },
      { id: "s5", x: 0, y: 280, width: 487, height: 130 },
      // A text element carries no box of its own; the layout still keeps its
      // 45 characters clear of the shapes above it.
      {
        id: "shared-in-the-tab-by-every-caller-of-its",
        x: 0,
        y: 580,
        width: 0,
        height: 0,
      },
    ]);
    expect(
      drawn.every((box, index) =>
        drawn.slice(index + 1).every((other) => !overlap(box, other)),
      ),
    ).toBe(true);
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — an arrow's label and the room it needs", () => {
  /** Two boxes the pane ranks into two columns, with the arrows the call draws between them. */
  const across = (
    arrows: readonly { from: string; to: string; label?: string }[],
  ) =>
    built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "registry", label: "Registry" },
            { type: "rectangle", id: "agent", label: "Agent" },
          ],
          arrows,
        },
        [],
      ),
    );

  it("Scenario: Arrow labels get their gap — the gap opens for the widest line of the label crossing it", () => {
    const { rows } = across([
      {
        from: "registry",
        to: "agent",
        label: "asks before anything destructive",
      },
    ]);
    const [registry, agent] = boxesOf(rows);
    const arrow = rows.find((entry) => entry.type === "arrow")!;

    // 380 px of label at 11 px a character, so a sentence stays on one line.
    expect(ARROW_WRAP_CHARS).toBe(34);
    expect(arrow.label?.text).toBe("asks before anything destructive");
    // 32 characters is 352 px, which is past the 220 the editor gives a label
    // whatever its arrow, so the gap opens to the 503 px an arrow needs to
    // leave 352 of itself to the label, and 60 px of air.
    expect(agent.x - (registry.x + registry.width)).toBe(563);
  });

  it("wraps a label past the width one may open a gap to, and opens the gap to its widest line", () => {
    const label = "asks before anything destructive, and takes the reason";
    const { rows } = across([{ from: "registry", to: "agent", label }]);
    const [registry, agent] = boxesOf(rows);
    const arrow = rows.find((entry) => entry.type === "arrow")!;

    expect(wrapLabel(label, ARROW_WRAP_CHARS)).toEqual([
      "asks before anything destructive,",
      "and takes the reason",
    ]);
    expect(arrowLabel(label)).toBe(
      "asks before anything destructive,\nand takes the reason",
    );
    expect(arrow.label?.text).toBe(
      "asks before anything destructive,\nand takes the reason",
    );
    // The widest line is 33 characters — 363 px — which needs 519 px of arrow.
    expect(agent.x - (registry.x + registry.width)).toBe(579);
  });

  it("leaves two columns the least gap when no arrow across them carries a label", () => {
    const { rows } = across([{ from: "registry", to: "agent" }]);
    const [registry, agent] = boxesOf(rows);

    expect(COLUMN_GAP).toBe(80);
    expect(agent.x - (registry.x + registry.width)).toBe(COLUMN_GAP);
  });

  it("gives a gap the widest of the labels crossing it, the arrow drawn back across it included", () => {
    const { rows } = across([
      { from: "registry", to: "agent", label: "tool descriptions" },
      { from: "agent", to: "registry", label: "calls" },
    ]);
    const [registry, agent] = boxesOf(rows);

    // "tool descriptions" is 17 characters on one line: 187 px, which is under
    // the 220 the editor gives a label whatever its arrow, and 60 px of air.
    expect(agent.x - (registry.x + registry.width)).toBe(247);
  });

  it("Scenario: Opposite arrows run apart — 35 % and 65 % down the facing edges at the least, for a pair with no labels", () => {
    const { rows } = across([
      { from: "registry", to: "agent" },
      { from: "agent", to: "registry" },
    ]);
    const [there, back] = rows.filter((entry) => entry.type === "arrow");

    expect([EDGE_NEAR, EDGE_FAR]).toEqual([0.35, 0.65]);
    // Both boxes stand 105 px tall from y = 0, so the two runs are 36.75 and
    // 68.25 down them: parallel and level at both ends.
    expect(there).toMatchObject({ x: 200, y: 36.75, width: 80, height: 0 });
    expect(back).toMatchObject({ x: 280, y: 68.25, width: -80, height: 0 });
  });

  it("Scenario: Opposite arrows run apart — further apart when the labels need it", () => {
    const { rows } = across([
      { from: "registry", to: "agent", label: "tool descriptions" },
      { from: "agent", to: "registry", label: "calls" },
    ]);
    const [there, back] = rows.filter((entry) => entry.type === "arrow");

    // Two one-line labels on level runs need 25 px between their middles and
    // 8 px of air: 33 px, which on 105 px boxes is 0.157 each side of the
    // middle, so the runs are 36 and 69 down the edges rather than 36.75 and
    // 68.25.
    expect(LABEL_AIR).toBe(8);
    expect(there).toMatchObject({ x: 200, y: 36, width: 247, height: 0 });
    expect(back).toMatchObject({ x: 447, y: 69, width: -247, height: 0 });
  });

  it("reads the demo sketch's two pairs off their geometry: the same-height diagonals, the labels' room", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { id: "page", type: "rectangle", label: "React page" },
            {
              id: "wrapper",
              type: "rectangle",
              label: "AutoTools, the wrapper",
            },
            { id: "registry", type: "rectangle", label: "Registry" },
            { id: "mounted", type: "rectangle", label: "Mounted components" },
            { id: "agent", type: "ellipse", label: "Browser's agent" },
            { id: "person", type: "ellipse", label: "Person in the tab" },
            {
              id: "demo",
              type: "rectangle",
              label: "Handoff and Kickoff, the demo",
            },
          ],
          arrows: [
            { from: "page", to: "wrapper", label: "renders" },
            { from: "wrapper", to: "registry", label: "owns" },
            {
              from: "mounted",
              to: "registry",
              label: "offer tools while mounted",
            },
            { from: "registry", to: "agent", label: "tool descriptions" },
            { from: "agent", to: "registry", label: "calls" },
            {
              from: "registry",
              to: "person",
              label: "asks before anything destructive",
            },
            {
              from: "person",
              to: "registry",
              label: "answers, or declines with a reason",
            },
            { from: "demo", to: "page", label: "two pages built this way" },
            { from: "demo", to: "registry", label: "runs on" },
          ],
        },
        [],
      ),
    );
    const registry = boxesOf(rows).find((box) => box.id === "registry")!;
    const arrow = (id: string) => rows.find((entry) => entry.id === id)!;
    /** Where an arrow of a pair meets the Registry, as a fraction down its edge. */
    const atRegistry = (entry: Skeleton): number =>
      ((entry.start?.id === "registry" ? entry.y : entry.y + entry.height!) -
        registry.y) /
      registry.height;

    // The Registry stands 105 px tall, centred beside the agent's and the
    // person's column, so both pairs fall or rise 72 or 73 px over 611 and
    // 595 px of run. "tool descriptions" and "calls" need 33 px between the
    // runs, the same as on level ground; the two sentences of the other pair
    // are 352 and 374 px wide and the slope's share of that pushes its runs
    // 43.4 px apart.
    expect(atRegistry(arrow("arrow-registry-agent"))).toBeCloseTo(0.3429, 4);
    expect(atRegistry(arrow("arrow-agent-registry"))).toBeCloseTo(0.6571, 4);
    expect(atRegistry(arrow("arrow-registry-person"))).toBeCloseTo(0.2931, 4);
    expect(atRegistry(arrow("arrow-person-registry"))).toBeCloseTo(0.7069, 4);
    expect(arrow("arrow-registry-agent").height).toBe(-72);
    expect(arrow("arrow-registry-person").height).toBeCloseTo(73, 6);

    // The check by hand: each run of the person pair passes at least 8 px
    // above or below the box of the other run's label, where the label is a
    // line of 25 px centred on its own run's midpoint.
    const there = arrow("arrow-registry-person");
    const back = arrow("arrow-person-registry");
    const labelBoxOf = (run: Skeleton, width: number) => {
      const midX = run.x + run.width! / 2;
      const midY = run.y + run.height! / 2;
      return {
        left: midX - width / 2,
        right: midX + width / 2,
        top: midY - 12.5,
        bottom: midY + 12.5,
      };
    };
    const yOn = (run: Skeleton, x: number): number =>
      run.y + ((x - run.x) / run.width!) * run.height!;
    const asks = labelBoxOf(there, 32 * 11);
    const answers = labelBoxOf(back, 34 * 11);
    // The run back passes below "asks before anything destructive" ...
    expect(
      Math.min(yOn(back, asks.left), yOn(back, asks.right)) - asks.bottom,
    ).toBeGreaterThanOrEqual(8);
    // ... and the run there passes above "answers, or declines with a reason".
    expect(
      answers.top -
        Math.max(yOn(there, answers.left), yOn(there, answers.right)),
    ).toBeGreaterThanOrEqual(8 - 1e-9);
  });

  it("leaves an arrow the middle of the facing edges when the call draws no arrow back", () => {
    const { rows } = across([
      { from: "registry", to: "agent", label: "tool descriptions" },
    ]);
    const arrow = rows.find((entry) => entry.type === "arrow")!;

    expect(arrow).toMatchObject({ y: 52.5, height: 0 });
  });

  it("reads two arrows the same way round as one run, not as a pair", () => {
    const { rows } = across([
      { from: "registry", to: "agent", label: "tool descriptions" },
      { from: "registry", to: "agent", label: "calls" },
    ]);
    const arrows = rows.filter((entry) => entry.type === "arrow");

    expect(arrows.map((entry) => entry.y)).toEqual([52.5, 52.5]);
  });

  it("leaves an arrow bare when its label is nothing but spaces", () => {
    const { rows } = across([{ from: "registry", to: "agent", label: "   " }]);
    const arrow = rows.find((entry) => entry.type === "arrow")!;

    expect(arrow.label).toBeUndefined();
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — an arrow that skips a column", () => {
  /** A chain of labelled boxes the pane ranks into a column each, with the arrows a call adds to it. */
  const chain = (
    count: number,
    extra: readonly { from: string; to: string; label?: string }[],
  ) =>
    built(
      buildSkeleton(
        {
          shapes: Array.from({ length: count }, (_, index) => ({
            type: "rectangle" as const,
            id: `n${index}`,
            label: `Box ${index}`,
          })),
          arrows: [
            ...Array.from({ length: count - 1 }, (_, index) => ({
              from: `n${index}`,
              to: `n${index + 1}`,
            })),
            ...extra,
          ],
        },
        [],
      ),
    );

  it("Scenario: An arrow that skips a column goes over the top — four points, a lane above the rows, both ends bound", () => {
    const { rows } = chain(3, [
      { from: "n0", to: "n2", label: "over the top" },
    ]);
    const long = rows.find((entry) => entry.id === "arrow-n0-n2")!;

    expect(LANE_MARGIN).toBe(40);
    // The three 200 px boxes stand at 0, 280 and 560, so the arrow leaves the
    // middle of the first's top edge at x = 100 and lands on the third's at
    // 660, by way of a lane 40 px above the top of the rows.
    expect(long).toMatchObject({ x: 100, y: 0, width: 560, height: 40 });
    expect(long.points).toEqual([
      [0, 0],
      [0, -40],
      [560, -40],
      [560, 0],
    ]);
    expect(long).toMatchObject({
      start: { id: "n0" },
      end: { id: "n2" },
      label: { text: "over the top" },
    });
  });

  it("opens a lane of its own for each further arrow over the top, a line of label and air apart", () => {
    const { rows } = chain(4, [
      { from: "n0", to: "n2" },
      { from: "n1", to: "n3" },
    ]);
    const first = rows.find((entry) => entry.id === "arrow-n0-n2")!;
    const second = rows.find((entry) => entry.id === "arrow-n1-n3")!;

    // Both span two columns, so the one the call lists first takes the lower lane.
    expect(LANE_GAP).toBe(40);
    expect(first.points).toEqual([
      [0, 0],
      [0, -40],
      [560, -40],
      [560, 0],
    ]);
    expect(second).toMatchObject({ x: 380, y: 0, width: 560, height: 80 });
    expect(second.points).toEqual([
      [0, 0],
      [0, -80],
      [560, -80],
      [560, 0],
    ]);
  });

  it("gives the shorter span the lower lane, whichever the call lists first", () => {
    const { rows } = chain(4, [
      { from: "n0", to: "n3" },
      { from: "n1", to: "n3" },
    ]);
    const longer = rows.find((entry) => entry.id === "arrow-n0-n3")!;
    const shorter = rows.find((entry) => entry.id === "arrow-n1-n3")!;

    // n1 → n3 spans two columns and n0 → n3 three, so the shorter run takes
    // the lane nearest the boxes although the call lists it second, and the
    // longer one crosses over it 40 px higher.
    expect(shorter.points).toEqual([
      [0, 0],
      [0, -40],
      [560, -40],
      [560, 0],
    ]);
    expect(longer.points).toEqual([
      [0, 0],
      [0, -80],
      [840, -80],
      [840, 0],
    ]);
  });

  it("gives an opposite pair over the top a lane each and the near and far fractions of the top edges", () => {
    const { rows } = chain(3, [
      { from: "n0", to: "n2", label: "there" },
      { from: "n2", to: "n0", label: "back" },
    ]);
    const there = rows.find((entry) => entry.id === "arrow-n0-n2")!;
    const back = rows.find((entry) => entry.id === "arrow-n2-n0")!;

    // The first-listed leaves 35 % across the top edges — x = 70 on a 200 px
    // box — and the other 65 % across them, so the two pairs of legs stand
    // 60 px apart, and the second run takes the lane above the first.
    expect(there).toMatchObject({ x: 70, y: 0, width: 560, height: 40 });
    expect(there.points).toEqual([
      [0, 0],
      [0, -40],
      [560, -40],
      [560, 0],
    ]);
    expect(back).toMatchObject({
      x: 690,
      y: 0,
      width: 560,
      height: 80,
      start: { id: "n2" },
      end: { id: "n0" },
    });
    expect(back.points).toEqual([
      [0, 0],
      [0, -80],
      [-560, -80],
      [-560, 0],
    ]);
  });

  it("leaves through the gap beside its column when a box stands above its source", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "n0", label: "Zero" },
            { type: "rectangle", id: "up", label: "Upper" },
            { type: "rectangle", id: "low", label: "Lower" },
            { type: "rectangle", id: "n2", label: "Two" },
            { type: "rectangle", id: "n3", label: "Three" },
          ],
          arrows: [
            { from: "n0", to: "up" },
            { from: "n0", to: "low" },
            { from: "up", to: "n2" },
            { from: "n2", to: "n3" },
            { from: "low", to: "n3", label: "over the top" },
          ],
        },
        [],
      ),
    );
    const boxes = boxesOf(rows);
    const long = rows.find((entry) => entry.id === "arrow-low-n3")!;

    // Upper and Lower share the second column, Lower under Upper at y = 145,
    // and the single boxes of the other columns are centred 73 px down beside
    // them; the columns stand at 0, 280, 560 and 840. A leg up out of Lower's
    // top edge would run through Upper, so the arrow leaves Lower's right side
    // 15 % down it, runs 20 px past its column into the gap, up to the lane,
    // across, down the gap before Three's column, and in through Three's left
    // side 15 % down it: six points, the lane the middle segment.
    expect([LANE_EDGE, LEG_OUT]).toEqual([0.15, 20]);
    expect(boxes.find((box) => box.id === "up")).toMatchObject({
      x: 280,
      y: 0,
    });
    expect(boxes.find((box) => box.id === "low")).toMatchObject({
      x: 280,
      y: 145,
    });
    expect(boxes.find((box) => box.id === "n3")).toMatchObject({
      x: 840,
      y: 73,
    });
    expect(long).toMatchObject({
      x: 480,
      y: 160.75,
      width: 360,
      height: 200.75,
      start: { id: "low" },
      end: { id: "n3" },
    });
    expect(long.points).toEqual([
      [0, 0],
      [20, 0],
      [20, -200.75],
      [340, -200.75],
      [340, -72],
      [360, -72],
    ]);
    expect(long.label?.text).toBe("over the top");
    // Neither leg stands inside a column: 500 is in the gap 480..560 and 820 in the gap 760..840.
    expect(boxes.every((box) => 500 <= box.x || 500 >= box.x + box.width)).toBe(
      true,
    );
    expect(boxes.every((box) => 820 <= box.x || 820 >= box.x + box.width)).toBe(
      true,
    );
  });

  it("opens the block far enough below the canvas for its lanes and the label on the highest one", () => {
    const held: Box = { id: "s1", x: 0, y: 0, width: 200, height: 90 };
    const twoLanes = (extra: readonly { from: string; to: string }[]) =>
      built(
        buildSkeleton(
          {
            shapes: Array.from({ length: 4 }, (_, index) => ({
              type: "rectangle" as const,
              id: `n${index}`,
              label: `Box ${index}`,
            })),
            arrows: [
              { from: "n0", to: "n1" },
              { from: "n1", to: "n2" },
              { from: "n2", to: "n3" },
              ...extra,
            ],
          },
          [held],
        ),
      );

    // One lane needs 40 + 12.5 + 20 = 72.5 px, under the 80 the block opens
    // anyway; two need 40 more, so the block opens 113 px below the box on
    // the canvas and the higher lane's label still clears it by 20.
    expect(LANE_AIR).toBe(20);
    const one = twoLanes([{ from: "n0", to: "n2" }]);
    expect(boxesOf(one.rows)[0]).toMatchObject({ y: 170 });
    expect(one.rows.find((entry) => entry.id === "arrow-n0-n2")).toMatchObject({
      y: 170,
      height: 40,
    });

    const two = twoLanes([
      { from: "n0", to: "n2" },
      { from: "n1", to: "n3" },
    ]);
    expect(boxesOf(two.rows)[0]).toMatchObject({ y: 203 });
    expect(two.rows.find((entry) => entry.id === "arrow-n1-n3")).toMatchObject({
      y: 203,
      height: 80,
    });
  });

  it("leaves an arrow between neighbouring columns the straight run it had", () => {
    const { rows } = chain(3, []);

    expect(
      rows
        .filter((entry) => entry.type === "arrow")
        .every((entry) => entry.points === undefined),
    ).toBe(true);
  });

  it("leaves an arrow the straight run when the pane placed neither end in a column", () => {
    const { rows } = built(
      buildSkeleton(
        {
          shapes: [
            { type: "rectangle", id: "here", x: 0, y: 0, label: "Here" },
            { type: "rectangle", id: "there", x: 900, y: 0, label: "There" },
          ],
          arrows: [{ from: "here", to: "there" }],
        },
        [],
      ),
    );
    const arrow = rows.find((entry) => entry.type === "arrow")!;

    expect(arrow.points).toBeUndefined();
    expect(arrow).toMatchObject({ x: 200, y: 52.5, height: 0 });
  });
});
