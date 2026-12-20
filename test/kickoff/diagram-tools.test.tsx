// The Diagram's four tools, over an in-memory scene: what each answers, what it
// refuses, and what it leaves in the room behind it. The canvas is not loaded
// here — the adapter is the seam — so a call that arrives before the pane's
// chunk lands is proved as easily as one that lands after.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { DESCRIPTOR_LIMITS } from "model-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import {
  FONT_TIMEOUT_MS,
  LABEL_FONT,
  resetLabelFontForTests,
} from "@/kickoff/surfaces/diagram/fonts";
import { DEFAULT_WIDTH } from "@/kickoff/surfaces/diagram/skeleton";
import {
  box,
  fakeDiagram,
  type FakeDiagram,
  type FakeElement,
} from "./diagram-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let diagram: FakeDiagram;

interface Read {
  count: number;
  bounds: { x: number; y: number; width: number; height: number } | null;
  elements: Array<{
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
    from?: string;
    to?: string;
    by?: string;
  }>;
}

/** The four boxes and three arrows of the demo, in one call. */
const FOUR_BOXES = {
  shapes: [
    { type: "rectangle" as const, id: "browser", x: 0, y: 0, label: "Browser" },
    { type: "rectangle" as const, id: "agent", x: 300, y: 0, label: "Agent" },
    { type: "rectangle" as const, id: "page", x: 600, y: 0, label: "Page" },
    { type: "rectangle" as const, id: "plan", x: 900, y: 0, label: "Plan" },
  ],
  arrows: [
    { from: "browser", to: "agent", label: "asks" },
    { from: "agent", to: "page" },
    { from: "page", to: "plan" },
  ],
};

async function open(
  elements: readonly FakeElement[] = [],
  zoom?: number,
): Promise<void> {
  diagram = fakeDiagram({ elements, zoom });
  harness = await mountSurfaces({
    surfaces: [{ surface: diagram.surface, handle: diagram.handle }],
  });
  await act(async () => {
    diagram.setReady(true);
    await harness.fake.settle();
  });
}

const read = async (): Promise<Read> =>
  (await run(() => harness.call("diagram.get", {}))) as Read;

/** One rectangle, which is all a call needs to be carrying a label. */
const ONE_BOX = {
  shapes: [{ type: "rectangle" as const, id: "a", x: 0, y: 0, label: "A" }],
};

/**
 * A `document.fonts` this test drives, in place of the one jsdom does not have:
 * a set already holding the label face, the way the editor's document does by
 * the time a call arrives, with a `load` the test answers. The answer puts back
 * whatever the document carried before.
 */
function fakeFonts(load: (font: string) => Promise<unknown>): () => void {
  const held = Object.getOwnPropertyDescriptor(document, "fonts");
  const fonts = Object.assign(new Set([{ family: '"Excalifont"' }]), { load });
  Object.defineProperty(document, "fonts", {
    value: fonts,
    configurable: true,
  });
  return () => {
    if (held === undefined)
      delete (document as unknown as { fonts?: unknown }).fonts;
    else Object.defineProperty(document, "fonts", held);
  };
}

beforeEach(() => {
  window.localStorage.clear();
  // The font's load is shared by every call on a document, so each test starts
  // with none asked for.
  resetLabelFontForTests();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: diagram.get reads the canvas", () => {
  it("Scenario: Human move visible to the next read — the box's x is 200 larger than before", async () => {
    await open(box("agent", 300, 0, "Agent"));
    const before = await read();

    act(() => {
      diagram.move("agent", 200, 0);
    });
    const after = await read();

    expect(before.elements.find((element) => element.id === "agent")?.x).toBe(
      300,
    );
    expect(after.elements.find((element) => element.id === "agent")?.x).toBe(
      500,
    );
  });

  it("reports the count, the bounds and every element with its label, ends and author", async () => {
    await open();
    await run(() =>
      harness.call("diagram.add", { ...FOUR_BOXES, as: "Claude Code" }),
    );

    const result = await read();
    const shapes = result.elements.filter(
      (element) => element.type === "rectangle",
    );
    const arrows = result.elements.filter(
      (element) => element.type === "arrow",
    );

    expect(result.count).toBe(result.elements.length);
    expect(shapes.map((element) => element.label)).toEqual([
      "Browser",
      "Agent",
      "Page",
      "Plan",
    ]);
    expect(arrows.map((element) => [element.from, element.to])).toEqual([
      ["browser", "agent"],
      ["agent", "page"],
      ["page", "plan"],
    ]);
    expect(shapes.every((element) => element.by === "Claude Code")).toBe(true);
    // Every box is as tall as one line of its label with the padding around it.
    // Four boxes from x = 0 to x = 1100, each one line of label tall: 25 px of
    // line and 40 px of padding on each side.
    expect(result.bounds).toEqual({ x: 0, y: 0, width: 1100, height: 105 });
  });

  it("leaves out what the person deleted and rounds every coordinate", async () => {
    await open([
      {
        id: "kept",
        type: "rectangle",
        x: 10.4,
        y: 20.6,
        width: 200.2,
        height: 90,
      },
      { id: "gone", type: "rectangle", x: 0, y: 0, width: 10, height: 10 },
    ]);
    act(() => {
      diagram.remove("gone");
    });

    const result = await read();

    expect(result.count).toBe(1);
    expect(result.elements).toEqual([
      { id: "kept", type: "rectangle", x: 10, y: 21, width: 200, height: 90 },
    ]);
  });

  it("carries readOnlyHint and untrustedContentHint, and takes no arguments", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "diagram.get")!;

    expect(entry.annotations).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    expect(JSON.parse(entry.inputSchema as string)).toMatchObject({
      type: "object",
      properties: {},
    });
  });
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call", () => {
  it("Scenario: Four boxes and three arrows — seven elements, every arrow bound and every box labelled", async () => {
    await open();

    const result = (await run(() =>
      harness.call("diagram.add", FOUR_BOXES),
    )) as {
      ok: true;
      added: Array<{ id: string; type: string }>;
      count: number;
    };
    await harness.settle();
    const scene = await read();

    expect(result.ok).toBe(true);
    expect(result.added).toEqual([
      { id: "browser", type: "rectangle" },
      { id: "agent", type: "rectangle" },
      { id: "page", type: "rectangle" },
      { id: "plan", type: "rectangle" },
      { id: "arrow-browser-agent", type: "arrow" },
      { id: "arrow-agent-page", type: "arrow" },
      { id: "arrow-page-plan", type: "arrow" },
    ]);
    expect(result.count).toBe(scene.count);
    expect(
      scene.elements.filter((element) => element.type !== "text"),
    ).toHaveLength(7);
    expect(lastEdit(harness.state(), "diagram")).toMatchObject({
      by: "Chrome",
      summary: "drew 4 shapes and 3 arrows",
    });
  });

  it("Scenario: Arrow to an existing element — the arrow is bound to it and it keeps its position", async () => {
    await open(box("s1", 400, 100, "Existing"));

    const result = (await run(() =>
      harness.call("diagram.add", {
        shapes: [{ type: "rectangle", id: "n", x: 0, y: 100 }],
        arrows: [{ from: "n", to: "s1" }],
      }),
    )) as { ok: true };
    const scene = await read();

    expect(result.ok).toBe(true);
    expect(
      scene.elements.find((element) => element.type === "arrow"),
    ).toMatchObject({ from: "n", to: "s1" });
    expect(scene.elements.find((element) => element.id === "s1")).toMatchObject(
      { x: 400, y: 100 },
    );
  });

  it("Scenario: Unknown endpoint — nothing is drawn and the code is UNKNOWN_ID", async () => {
    await open(box("s1", 0, 0));
    const before = diagram.elements().length;

    const result = await run(() =>
      harness.call("diagram.add", { arrows: [{ from: "s1", to: "nowhere" }] }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "UNKNOWN_ID" } });
    expect((result as { error: { message: string } }).error.message).toContain(
      "nowhere",
    );
    expect(diagram.elements()).toHaveLength(before);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("answers EMPTY for a call that draws nothing", async () => {
    await open();

    const result = await run(() => harness.call("diagram.add", {}));

    expect(result).toMatchObject({ ok: false, error: { code: "EMPTY" } });
    expect(diagram.elements()).toHaveLength(0);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("draws again what the person deleted, under an id of its own, and names it in the answer", async () => {
    await open();
    await run(() =>
      harness.call("diagram.add", {
        ...FOUR_BOXES,
        arrows: [{ from: "browser", to: "agent" }],
      }),
    );
    // The person deletes the arrow; the editor keeps it in the scene, so its id
    // is still its own.
    act(() => {
      diagram.remove("arrow-browser-agent");
    });

    const result = (await run(() =>
      harness.call("diagram.add", {
        arrows: [{ from: "browser", to: "agent" }],
      }),
    )) as {
      ok: true;
      added: Array<{ id: string; type: string }>;
      count: number;
    };
    const scene = await read();

    expect(result.added).toEqual([
      { id: "arrow-browser-agent-2", type: "arrow" },
    ]);
    expect(result.count).toBe(scene.count);
    expect(
      scene.elements.filter((element) => element.type === "arrow"),
    ).toEqual([
      expect.objectContaining({
        id: "arrow-browser-agent-2",
        from: "browser",
        to: "agent",
      }),
    ]);
  });

  it("Scenario: Labels are measured with the label font — the call draws only once that font has loaded", async () => {
    await open();
    const asked: string[] = [];
    let loaded!: () => void;
    const restore = fakeFonts((font) => {
      asked.push(font);
      return new Promise((resolve) => {
        loaded = () => resolve([]);
      });
    });

    try {
      const pending = harness.call("diagram.add", ONE_BOX);
      await harness.settle();

      expect(asked).toEqual([LABEL_FONT]);
      expect(diagram.elements()).toHaveLength(0);

      loaded();
      const result = await act(async () => await pending);

      expect(result).toMatchObject({ ok: true });
      expect(diagram.elements().length).toBeGreaterThan(0);
    } finally {
      restore();
    }
  });

  it("draws once the timeout has passed when the font never loads, rather than holding the call", async () => {
    await open();
    const restore = fakeFonts(() => new Promise(() => {}));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.useFakeTimers();
    let result: unknown;

    try {
      await act(async () => {
        const pending = harness.call("diagram.add", ONE_BOX).then((answer) => {
          result = answer;
        });
        await vi.advanceTimersByTimeAsync(FONT_TIMEOUT_MS);
        await pending;
      });
    } finally {
      vi.useRealTimers();
      restore();
    }

    expect(result).toMatchObject({ ok: true });
    expect(diagram.elements().length).toBeGreaterThan(0);
    // The wait that ran out is said once, on the console.
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(LABEL_FONT);
    warn.mockRestore();
  });

  it("gives a box the pane's own size when the call leaves it out", async () => {
    await open();

    await run(() =>
      harness.call("diagram.add", {
        shapes: [{ type: "ellipse", x: 0, y: 0, label: "Queue" }],
      }),
    );
    const scene = await read();

    // A word of a label fits across the pane's own width; one line of it with
    // the padding around it stands 105 px, taller than the pane's own 90.
    expect(scene.elements[0]).toMatchObject({
      type: "ellipse",
      width: DEFAULT_WIDTH,
      height: 105,
      label: "Queue",
    });
  });

  it("Scenario: No position given — the pane lays the shapes out in rows below the drawing", async () => {
    await open(box("s1", 0, 0, "Existing"));

    await run(() =>
      harness.call("diagram.add", {
        shapes: Array.from({ length: 5 }, (_, index) => ({
          type: "rectangle",
          id: `n${index}`,
          label: `Box ${index}`,
        })),
      }),
    );
    const laid = (await read()).elements.filter(
      (element) => element.type === "rectangle" && element.id.startsWith("n"),
    );

    // No arrow names any of them, so they go in rows of four, 200 + 60 apart.
    expect(laid.map((element) => element.x)).toEqual([0, 260, 520, 780, 0]);
    // The first row clears the 90 px box on the canvas by the 80 px margin;
    // the fifth shape opens a second row 105 + 60 below the first.
    expect(laid.map((element) => element.y)).toEqual([170, 170, 170, 170, 335]);
  });

  it("tells the caller what draws well, in a description the client will not warn about", async () => {
    await open();

    const add = harness.fake
      .tools()
      .find((tool) => tool.name === "diagram.add")!;

    expect(add.description).toContain("Labels of a few words");
    expect(add.description).toContain("the box grows to fit its label");
    expect(add.description).toContain("Leave x and y out");
    expect(add.description).toContain("Arrows bind to shapes by id");
    expect(add.description.length).toBeLessThan(
      DESCRIPTOR_LIMITS.descriptionWarnChars,
    );
  });

  it("says in the schema that half a position is none and that a text shape takes no box", async () => {
    await open();

    const add = harness.fake
      .tools()
      .find((tool) => tool.name === "diagram.add")!;
    const shape = JSON.parse(add.inputSchema as string).properties.shapes.items
      .properties as Record<string, { description?: string }>;

    expect(shape.x.description).toContain(
      "Give x and y together or leave both out",
    );
    expect(shape.x.description).toContain(
      "with only one of them the pane lays the shape out",
    );
    expect(shape.y.description).toContain("Where to put it, with x");
    expect(shape.width.description).toContain("Ignored for a text shape");
    expect(shape.height.description).toContain("Ignored for a text shape");
  });

  it("scrolls to what it drew, marks it and reports the ids as touched", async () => {
    await open();

    await run(() =>
      harness.call("diagram.add", {
        shapes: [{ type: "rectangle", id: "a", x: 0, y: 0, label: "A" }],
      }),
    );
    await harness.settle();

    expect(diagram.scrolled()).toEqual(["a"]);
    expect(diagram.highlighted()).toEqual(["a"]);
    expect(harness.touched()?.ids).toEqual(["a"]);
    expect(harness.touched()?.tool).toBe("diagram.add");
  });

  it("records the machine agent a call names, and marks itself a write", async () => {
    await open();

    await run(() =>
      harness.call("diagram.add", {
        shapes: [{ type: "rectangle", x: 0, y: 0, label: "Box" }],
        as: "Claude Code",
      }),
    );
    await harness.settle();

    expect(lastEdit(harness.state(), "diagram")?.by).toBe("Claude Code");
    expect(workersOf(harness.state())).toEqual(["Claude Code"]);
    expect(
      harness.fake.tools().find((tool) => tool.name === "diagram.add")
        ?.annotations,
    ).toMatchObject({ readOnlyHint: false });
  });
});

describe("Requirement: diagram.fit only moves the view", () => {
  it("Scenario: Fit — the whole drawing is asked into view and the scene is untouched", async () => {
    await open(box("s1", 0, 0, "One"), 0.75);
    const before = await read();

    const result = await run(() => harness.call("diagram.fit", {}));
    const after = await read();

    expect(result).toEqual({ ok: true, elements: before.count, zoom: 0.75 });
    expect(diagram.scrolled()).toBe("all");
    expect(after.elements).toEqual(before.elements);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("carries readOnlyHint false, because it writes the viewport", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "diagram.fit")!;

    expect(entry.annotations).toMatchObject({ readOnlyHint: false });
  });
});

describe("Requirement: diagram.clear asks first", () => {
  /** Calls the destructive tool and waits for its dialog, leaving the call pending. */
  async function ask(): Promise<{ settled: Promise<unknown> }> {
    const settled = harness.call("diagram.clear", {});
    await harness.settle();
    await screen.findByText("Empty the diagram?");
    return { settled };
  }

  it("Scenario: Declined — the canvas is unchanged and the result carries the reason", async () => {
    await open(box("s1", 0, 0, "One"));
    const before = diagram.elements().length;
    const pending = await ask();

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "that's the final sketch" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "that's the final sketch" },
    });
    expect(diagram.elements()).toHaveLength(before);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("shows the element count, empties the canvas on a confirmation and reports what went", async () => {
    await open([...box("s1", 0, 0, "One"), ...box("s2", 300, 0, "Two")]);
    const removed = diagram.elements().length;
    const pending = await ask();

    expect(screen.getByText(`− ${removed} elements`)).toBeTruthy();
    expect(screen.getByText(/undo still holds it/)).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);
    await harness.settle();

    expect(result).toEqual({ ok: true, removed });
    expect(diagram.elements()).toHaveLength(0);
    expect(lastEdit(harness.state(), "diagram")?.summary).toContain(
      "emptied the diagram",
    );
  });

  it("counts what actually goes when a call draws while the question is up", async () => {
    await open(box("s1", 0, 0, "One"));
    const pending = await ask();

    // The tools are concurrent: the dialog holds the person, not another call.
    await run(() =>
      harness.call("diagram.add", {
        shapes: [
          { type: "rectangle", id: "late", x: 300, y: 0, label: "Late" },
        ],
      }),
    );
    const onCanvas = diagram.elements().length;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);
    await harness.settle();

    expect(onCanvas).toBeGreaterThan(2);
    expect(result).toEqual({ ok: true, removed: onCanvas });
    expect(diagram.elements()).toHaveLength(0);
    expect(lastEdit(harness.state(), "diagram")?.summary).toContain(
      `${onCanvas} elements`,
    );
  });

  it("answers an empty canvas without asking, and changes nothing", async () => {
    await open();

    const result = await run(() => harness.call("diagram.clear", {}));

    expect(result).toEqual({ ok: true, removed: 0, unchanged: true });
    expect(screen.queryByText("Empty the diagram?")).toBeNull();
    expect(harness.state().edits).toHaveLength(0);
  });

  it("is the pane's one consequential tool on a client that carries the hint", async () => {
    diagram = fakeDiagram();
    harness = await mountSurfaces({
      preset: "chrome153",
      surfaces: [{ surface: diagram.surface, handle: diagram.handle }],
    });
    const annotations = (name: string) =>
      harness.fake.tools().find((tool) => tool.name === name)?.annotations;

    expect(annotations("diagram.clear")).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    expect(annotations("diagram.add")).toMatchObject({
      consequentialHint: false,
    });
    expect(annotations("diagram.fit")).toMatchObject({
      consequentialHint: false,
    });
  });
});

describe("Requirement: The canvas loads lazily in the browser only", () => {
  it("Scenario: Before ready — a mutation answers NOT_READY and a read answers { ready: false }", async () => {
    diagram = fakeDiagram();
    harness = await mountSurfaces({
      surfaces: [{ surface: diagram.surface, handle: diagram.handle }],
    });

    expect(harness.toolNames()).toEqual([
      "diagram.add",
      "diagram.clear",
      "diagram.fit",
      "diagram.get",
    ]);
    expect(
      await run(() =>
        harness.call("diagram.add", {
          shapes: [{ type: "rectangle", x: 0, y: 0 }],
        }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("diagram.fit", {}))).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("diagram.clear", {}))).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("diagram.get", {}))).toEqual({
      ready: false,
    });
    expect(harness.state().edits).toHaveLength(0);
  });
});
