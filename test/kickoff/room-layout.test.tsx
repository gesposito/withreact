// The pane grid: where the person leaves a pane is where it is after a reload,
// "Reset layout" puts the panes back, and the drag layer never takes a gesture
// that belongs to an editor — a pointer down in a pane body draws, it does not
// move the pane.
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DRAG_HANDLE } from "@/kickoff/components/RoomGrid";
import {
  defaultLayout,
  deserialize,
  EMPTY_ROOM,
  STORAGE_KEY,
  type RoomState,
} from "@/kickoff/lib/room";
import { mountRoom, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let surfaces: StubSurface[];
let restoreLayout: (() => void) | null = null;

/** A room with a launch in it, so the panes are on screen. */
const loaded = (layout: RoomState["layout"] = {}): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
  layout,
});

/**
 * jsdom lays nothing out. The grid needs three measurements to behave as it
 * does in a browser: the width of its container, a pane's offsetParent, and a
 * box for the pane it is dragging.
 */
function withLayout(width: number): () => void {
  const proto = HTMLElement.prototype as unknown as { offsetParent: unknown };
  const offsetParent = Object.getOwnPropertyDescriptor(proto, "offsetParent");
  Object.defineProperty(proto, "offsetParent", {
    configurable: true,
    get: () => document.body,
  });

  const rect = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function box(
    this: HTMLElement,
  ) {
    const wide =
      this.classList.contains("kk-grid") ||
      this.classList.contains("react-grid-layout");
    const w = wide ? width : width / 2;
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: w,
      bottom: 400,
      width: w,
      height: 400,
      toJSON: () => ({}),
    } as DOMRect;
  };

  const computed = window.getComputedStyle.bind(window);
  window.getComputedStyle = ((node: Element, pseudo?: string | null) => {
    const style = computed(node, pseudo);
    if (node instanceof HTMLElement && node.classList.contains("kk-grid")) {
      return new Proxy(style, {
        get: (target, key) =>
          key === "width" ? `${width}px` : Reflect.get(target, key, target),
      });
    }
    return style;
  }) as typeof window.getComputedStyle;

  return () => {
    if (offsetParent)
      Object.defineProperty(proto, "offsetParent", offsetParent);
    else delete (proto as Record<string, unknown>).offsetParent;
    HTMLElement.prototype.getBoundingClientRect = rect;
    window.getComputedStyle = computed;
  };
}

const ids = (): string[] => surfaces.map((stub) => stub.surface.id);

const paneOf = (title: string): HTMLElement => screen.getByLabelText(title);
const itemOf = (title: string): HTMLElement =>
  paneOf(title).closest(".react-grid-item") as HTMLElement;
const boxOf = (state: RoomState, id: string) =>
  state.layout.lg?.find((box) => box.i === id);

beforeEach(() => {
  window.localStorage.clear();
  surfaces = [
    stubSurface("brief"),
    stubSurface("diagram"),
    stubSurface("page"),
  ];
  restoreLayout = withLayout(1400);
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  restoreLayout?.();
  restoreLayout = null;
  window.localStorage.clear();
});

describe("Requirement: Panes are draggable and resizable from their header", () => {
  it("Scenario: Pointer in the editor body does not move the pane — only the header starts a drag", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    const pane = paneOf("Brief");
    const item = itemOf("Brief");
    const body = pane.querySelector(".kk-pane-body") as HTMLElement;

    fireEvent.mouseDown(body, { clientX: 40, clientY: 120, button: 0 });
    expect(item.className).not.toContain("react-draggable-dragging");
    fireEvent.mouseUp(body);

    fireEvent.mouseDown(pane.querySelector(DRAG_HANDLE) as HTMLElement, {
      clientX: 40,
      clientY: 20,
      button: 0,
    });
    expect(item.className).toContain("react-draggable-dragging");
    fireEvent.mouseUp(document);
  });

  it("Scenario: Layout persists — a pane dragged to the other column is there after a reload", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    // Nothing is stored until the person moves something: the panes start on
    // the default layout, with the Brief in the left column.
    expect(harness.state().layout.lg).toBeUndefined();
    expect(defaultLayout(ids() as never, "lg")[0]).toMatchObject({
      i: "brief",
      x: 0,
    });

    // One event at a time: the grid takes the pane on the pointer down and
    // follows the pointer only from the commit that started the drag.
    const handle = paneOf("Brief").querySelector(DRAG_HANDLE) as HTMLElement;
    fireEvent.mouseDown(handle, { clientX: 40, clientY: 20, button: 0 });
    fireEvent.mouseMove(document, { clientX: 400, clientY: 20 });
    fireEvent.mouseMove(document, { clientX: 740, clientY: 20 });
    fireEvent.mouseUp(document, { clientX: 740, clientY: 20 });
    await harness.settle();

    const moved = boxOf(harness.state(), "brief");
    expect(moved?.x).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Reset layout" })).toBeDefined();
    // What a reload would read back.
    await waitFor(() =>
      expect(
        deserialize(window.localStorage.getItem(STORAGE_KEY))?.layout.lg,
      ).toEqual(harness.state().layout.lg),
    );
  });

  it("remembers a pane the person resized", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    const grip = itemOf("Brief").querySelector(
      ".react-resizable-handle",
    ) as HTMLElement;
    expect(grip).not.toBeNull();

    fireEvent.mouseDown(grip, { clientX: 700, clientY: 400, button: 0 });
    fireEvent.mouseMove(document, { clientX: 1000, clientY: 700 });
    fireEvent.mouseUp(document, { clientX: 1000, clientY: 700 });
    await harness.settle();

    const resized = boxOf(harness.state(), "brief");
    expect(resized?.w).toBeGreaterThan(
      defaultLayout(ids() as never, "lg")[0].w,
    );
    expect(screen.getByRole("button", { name: "Reset layout" })).toBeDefined();
  });

  it("lays the panes out where the room stored them", async () => {
    const stored = [
      { i: "brief", x: 6, y: 0, w: 6, h: 12 },
      { i: "diagram", x: 0, y: 0, w: 6, h: 12 },
      { i: "page", x: 0, y: 12, w: 12, h: 12 },
    ];
    harness = await mountRoom({ surfaces, room: loaded({ lg: stored }) });

    expect(harness.state().layout.lg).toEqual(stored);
  });

  it("offers no reset while no pane has been moved", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    await harness.settle();

    // The grid computes a layout at mount; a room that remembered it would
    // write kickoff:v1 on a plain visit and offer a reset that resets nothing.
    expect(harness.state().layout).toEqual({});
    expect(screen.queryByRole("button", { name: "Reset layout" })).toBeNull();
  });

  it("offers no reset to a room with no panes either", async () => {
    harness = await mountRoom({ surfaces: [], room: loaded() });
    await harness.settle();

    expect(harness.state().layout).toEqual({});
    expect(screen.queryByRole("button", { name: "Reset layout" })).toBeNull();
  });

  it('restores the default with "Reset layout"', async () => {
    const moved = [{ i: "brief", x: 6, y: 24, w: 6, h: 12 }];
    harness = await mountRoom({ surfaces, room: loaded({ lg: moved }) });

    const displaced = itemOf("Brief").style.transform;

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Reset layout" }));
      await harness.fake.settle();
    });

    // Keeping no layout is the default layout: the panes go back to where the
    // room puts them and the control has nothing left to reset.
    expect(harness.state().layout).toEqual({});
    expect(displaced).not.toBe("");
    expect(itemOf("Brief").style.transform).not.toBe(displaced);
    expect(screen.queryByRole("button", { name: "Reset layout" })).toBeNull();
  });
});

describe("Requirement: Views load lazily and only in the browser", () => {
  it("holds a pane's place with a skeleton under the surface's title while its editor loads", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    for (const stub of surfaces) {
      const pane = paneOf(stub.surface.title);
      expect(pane.querySelector(".kk-skeleton")).not.toBeNull();
      expect(pane.textContent).toContain(stub.surface.title);
    }

    await act(async () => {
      surfaces[0].setReady(true);
      await harness.fake.settle();
    });

    expect(paneOf("Brief").querySelector(".kk-skeleton")).toBeNull();
    expect(screen.getByTestId("brief-editor")).toBeDefined();
  });
});

describe("Requirement: A surface declares itself to the room", () => {
  it("Scenario: Registered surface appears as a pane — one pane per surface, in the order registered", async () => {
    harness = await mountRoom({
      surfaces: [stubSurface("brief"), stubSurface("page")],
      room: loaded(),
    });

    const panes = [...document.querySelectorAll(".kk-pane")].map((pane) =>
      pane.getAttribute("aria-label"),
    );
    expect(panes).toEqual(["Brief", "Page"]);
  });
});
