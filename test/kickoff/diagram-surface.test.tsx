// The Diagram as a pane of the room: the box the adapter reads off an element,
// what the pane reports to the snapshot, what the sample launch puts in it,
// what the panel lists for it, and what comes back after a reload. The whole
// room is mounted here, with the fake canvas in place of Excalidraw — the
// editor draws on a real canvas, which jsdom has none of, and the adapter is
// the seam the room was built around.
import { useEffect, type ComponentType } from "react";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import { EMPTY_ROOM, STORAGE_KEY, type RoomState } from "@/kickoff/lib/room";
import { useRoomSelector, useRoomStore } from "@/kickoff/lib/store";
import {
  useSurfaceChanged,
  type Surface,
  type SurfaceProps,
} from "@/kickoff/lib/surface";
import { diagramSurface } from "@/kickoff/surfaces/diagram";
import {
  boundsOf,
  describeScene,
  diagramSlotOf,
  type DiagramSlot,
} from "@/kickoff/surfaces/diagram/adapter";
import {
  box,
  fakeDiagram,
  storedElements,
  type FakeDiagram,
} from "./diagram-fake";
import { mountRoom, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let diagram: FakeDiagram;

const selectHydrated = (state: RoomState): boolean => state.hydrated;

/**
 * The pane's View as the room mounts it, over the fake canvas: it opens on the
 * slot the room stored, reports every change back to the room and only then
 * puts its adapter on the handle — the sequence DiagramView follows with
 * Excalidraw's own `initialData`.
 */
function fakeView(fake: FakeDiagram): ComponentType<SurfaceProps> {
  return function FakeDiagramView({ handle }: SurfaceProps) {
    const store = useRoomStore();
    const hydrated = useRoomSelector(selectHydrated);
    const changed = useSurfaceChanged(handle);
    useEffect(() => {
      if (!hydrated) return;
      fake.load(diagramSlotOf(store.getState().surfaces.diagram).elements);
      const detach = fake.adapter.onChange(changed);
      const uninstall = handle.ready(fake.adapter);
      return () => {
        uninstall();
        detach();
      };
    }, [changed, handle, hydrated, store]);
    return <div className="dg" />;
  };
}

/** A room already holding a drawing, the way a reload finds one in storage. */
const storedRoom = (slot: DiagramSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { diagram: slot },
});

async function openRoom(room?: RoomState): Promise<void> {
  diagram = fakeDiagram();
  const surface: Surface = { ...diagramSurface, View: fakeView(diagram) };
  harness = await mountRoom({
    surfaces: [{ surface, handle: diagram.handle }],
    room,
  });
  await harness.settle();
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: diagram.get reads the canvas — the box an element covers", () => {
  it("measures an arrow from its points, so one running left and up keeps the room it covers", () => {
    // The editor holds a linear element's x/y at its first point and its
    // width/height as extents, so this arrow runs from (300, 200) to (120, 80).
    const scene = storedElements(
      { id: "hub", type: "rectangle", x: 300, y: 200, width: 200, height: 90 },
      {
        id: "a1",
        type: "arrow",
        x: 300,
        y: 200,
        width: 180,
        height: 120,
        points: [
          [0, 0],
          [-180, -120],
        ],
      },
    );

    expect(describeScene(scene)[1]).toMatchObject({
      id: "a1",
      x: 120,
      y: 80,
      width: 180,
      height: 120,
    });
    expect(boundsOf(scene)).toEqual({ x: 120, y: 80, width: 380, height: 210 });
  });

  it("reports the points an arrow runs through, on the canvas and rounded, and none for a shape", () => {
    // An arrow the pane sent over the top: four points from its own origin,
    // the way the editor keeps them.
    const scene = storedElements(
      { id: "hub", type: "rectangle", x: 0, y: 0, width: 200, height: 90 },
      {
        id: "a1",
        type: "arrow",
        x: 100.4,
        y: 50,
        width: 560,
        height: 40.2,
        points: [
          [0, 0],
          [0, -40.2],
          [560, -40.2],
          [560, 0],
        ],
      },
      {
        id: "a2",
        type: "arrow",
        x: 200,
        y: 45,
        width: 100,
        height: 0,
        points: [
          [0, 0],
          [100, 0],
        ],
      },
    );
    const [hub, over, straight] = describeScene(scene);

    expect(hub.points).toBeUndefined();
    expect(over.points).toEqual([
      [100, 50],
      [100, 10],
      [660, 10],
      [660, 50],
    ]);
    expect(straight.points).toEqual([
      [200, 45],
      [300, 45],
    ]);
  });

  it("leaves a shape's own box alone: its x and y are its top left corner", () => {
    const scene = storedElements({
      id: "hub",
      type: "rectangle",
      x: 40,
      y: 60,
      width: 200,
      height: 90,
    });

    expect(describeScene(scene)[0]).toMatchObject({
      x: 40,
      y: 60,
      width: 200,
      height: 90,
    });
    expect(boundsOf(scene)).toEqual({ x: 40, y: 60, width: 200, height: 90 });
  });
});

describe("Requirement: The diagram summarises itself for the room", () => {
  it("Scenario: Summary in the snapshot — count is at least 7 and the labels name Browser and Agent", async () => {
    await openRoom(storedRoom({ elements: [] }));
    await run(() =>
      harness.call("diagram.add", {
        shapes: [
          { type: "rectangle", id: "browser", x: 0, y: 0, label: "Browser" },
          { type: "rectangle", id: "agent", x: 300, y: 0, label: "Agent" },
          { type: "rectangle", id: "page", x: 600, y: 0, label: "Page" },
          { type: "rectangle", id: "plan", x: 900, y: 0, label: "Plan" },
        ],
        arrows: [
          { from: "browser", to: "agent", label: "asks" },
          { from: "agent", to: "page" },
          { from: "page", to: "plan" },
        ],
      }),
    );

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as {
      surfaces: {
        diagram: {
          count: number;
          bounds: { width: number } | null;
          labels: string[];
        };
      };
      withheld: string[];
    };

    expect(snapshot.surfaces.diagram.count).toBeGreaterThanOrEqual(7);
    expect(snapshot.surfaces.diagram.labels).toContain("Browser");
    expect(snapshot.surfaces.diagram.labels).toContain("Agent");
    expect(snapshot.surfaces.diagram.labels).toContain("asks");
    expect(snapshot.surfaces.diagram.bounds?.width).toBe(1100);
    expect(snapshot.withheld).toContain("diagram.export");
  });

  it("holds the summary's labels to the room's own bound", async () => {
    await openRoom(storedRoom({ elements: [] }));
    const many = Array.from({ length: 70 }, (_, index) => ({
      type: "rectangle" as const,
      id: `n${index}`,
      x: index * 10,
      y: 0,
      label: `Label ${index}`,
    }));

    await run(() => harness.call("diagram.add", { shapes: many.slice(0, 60) }));
    await run(() => harness.call("diagram.add", { shapes: many.slice(60) }));
    const summary = diagram.adapter.summary();

    expect(summary.labels).toHaveLength(60);
    expect(summary.labels[0]).toBe("Label 0");
    expect(summary.count).toBe(140);
  });
});

describe("Requirement: The drawing persists and restores", () => {
  it("Scenario: Reload — the same elements with their ids are on the canvas", async () => {
    await openRoom(
      storedRoom({
        elements: storedElements(...box("s1", 40, 60, "Existing")),
      }),
    );

    const result = (await run(() => harness.call("diagram.get", {}))) as {
      count: number;
      elements: Array<{ id: string; label?: string; x: number; y: number }>;
    };

    expect(result.elements.map((element) => element.id)).toEqual([
      "s1",
      "s1-label",
    ]);
    expect(result.elements[0]).toMatchObject({
      id: "s1",
      x: 40,
      y: 60,
      label: "Existing",
    });
  });

  it("puts what a caller drew into surfaces.diagram and on to the room's key", async () => {
    await openRoom(storedRoom({ elements: [] }));

    await run(() =>
      harness.call("diagram.add", {
        shapes: [{ type: "rectangle", id: "hub", x: 0, y: 0, label: "Hub" }],
      }),
    );
    await harness.settle();

    const slot = harness.state().surfaces.diagram as DiagramSlot;
    expect(slot.elements.map((element) => element.id)).toEqual([
      "hub",
      "hub-label",
    ]);
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain("hub");
    });
  });

  it("leaves the board empty on the sample launch and on a fresh room", () => {
    expect(diagramSurface.sample()).toEqual({ elements: [] });
    expect(diagramSurface.initial()).toEqual({ elements: [] });
  });
});

describe("Requirement: Export stays human", () => {
  it("Scenario: Withheld listed — diagram.export is under withheld and absent from getTools()", async () => {
    await openRoom(storedRoom({ elements: [] }));

    expect(harness.toolNames()).toEqual([
      "diagram.add",
      "diagram.clear",
      "diagram.fit",
      "diagram.get",
      "kickoff.focus_pane",
      "kickoff.snapshot",
    ]);
    expect(harness.toolNames()).not.toContain("diagram.export");
    expect(kickoffCatalog([diagramSurface], null).withheld).toContainEqual({
      name: "diagram.export",
      why: "sharing a drawing stays human",
    });
  });
});

describe("Requirement: A surface declares itself to the room", () => {
  it("shows the Diagram as a pane, in the footer's credits and as a group of the panel's catalog", async () => {
    await openRoom(storedRoom({ elements: [] }));

    expect(screen.getByLabelText("Diagram")).toBeTruthy();
    expect(screen.getByText("Excalidraw")).toBeTruthy();

    const catalog = kickoffCatalog([diagramSurface], "diagram");
    const entries = catalog.entries ?? [];
    expect((catalog.groups ?? []).map((group) => group.key)).toEqual([
      "kickoff",
      "diagram",
    ]);
    expect(
      entries
        .filter((entry) => entry.group === "diagram")
        .map((entry) => entry.name),
    ).toEqual(["diagram.get", "diagram.add", "diagram.fit", "diagram.clear"]);
    expect(
      entries.find((entry) => entry.name === "diagram.get")?.badges,
    ).toEqual(["read-only"]);
    expect(
      entries.find((entry) => entry.name === "diagram.clear")?.badges,
    ).toEqual(["asks-you", "destructive"]);
    // The console's first call draws the way the tool's description asks for:
    // a chain of shapes, and not a coordinate between them.
    expect(
      entries.find((entry) => entry.name === "diagram.add")?.sample,
    ).toEqual({
      shapes: [
        { id: "browser", type: "rectangle", label: "Browser" },
        { id: "agent", type: "rectangle", label: "Agent" },
        { id: "page", type: "rectangle", label: "Page" },
      ],
      arrows: [
        { from: "browser", to: "agent", label: "asks" },
        { from: "agent", to: "page", label: "writes" },
      ],
    });
  });
});
