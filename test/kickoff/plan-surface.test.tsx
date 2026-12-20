// The Plan as a pane of the room: what it reports to the snapshot, what the
// sample launch puts in it, what the panel lists for it, and what comes back
// after a reload. The whole room is mounted here with the real calendar — the
// week renders in jsdom — behind the same handle the room gives every surface.
import { cleanup, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DESCRIPTOR_LIMITS } from "model-context";
import { RoomTools } from "@/kickoff/components/RoomTools";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import { SNAPSHOT_BOUNDS } from "@/kickoff/lib/snapshot";
import {
  EMPTY_ROOM,
  SAMPLE_LAUNCH_NAME,
  STORAGE_KEY,
  type RoomState,
} from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandles,
} from "@/kickoff/lib/surface";
import { SURFACES } from "@/kickoff/surfaces";
import { planSurface } from "@/kickoff/surfaces/plan";
import PlanView from "@/kickoff/surfaces/plan/PlanView";
import {
  makeEvent,
  planSlotOf,
  summaryOf,
  type PlanEvent,
  type PlanSlot,
} from "@/kickoff/surfaces/plan/adapter";
import { dayAt, localISO, weekStartOf } from "@/kickoff/surfaces/plan/schedule";
import { mountRoom, mountSurfaces, run, type KickoffHarness } from "./harness";

/** The shim's ceiling on the whole tool set, as the testing fake models it. */
const MAX_DESCRIPTOR_BYTES = 65_536;

let harness: KickoffHarness;

/** The Monday the pane anchors on: the one the week these tests run in starts on. */
const WEEK = weekStartOf(new Date());

const MONDAY = 0;
const WEDNESDAY = 2;
const THURSDAY = 3;
const FRIDAY = 4;

const when = (day: number, hours: number, minutes = 0): string =>
  localISO(dayAt(WEEK, day, hours, minutes));

const event = (
  id: string,
  title: string,
  day: number,
  from: [number, number],
  to: [number, number],
  by?: string,
): PlanEvent =>
  makeEvent(
    id,
    title,
    dayAt(WEEK, day, from[0], from[1]),
    dayAt(WEEK, day, to[0], to[1]),
    by,
  );

interface EventRow {
  id: string;
  title: string;
  start: string;
  end: string;
  weekday: string;
  durationMinutes: number;
  by?: string;
}

/** The pane as the room mounts it, with the calendar imported rather than fetched as a chunk. */
const mounted: Surface = { ...planSurface, View: PlanView };

/** A room already holding a week, the way a reload finds one in storage. */
const storedRoom = (slot: PlanSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: SAMPLE_LAUNCH_NAME, createdAt: 1 },
  surfaces: { plan: slot },
});

// The room makes its own handle per pane; the harness only reads the surface.
const listed = (surface: Surface) => ({
  surface,
  handle: createSurfaceHandle(surface.id),
});

async function openRoom(slot: PlanSlot): Promise<void> {
  harness = await mountRoom({
    surfaces: [listed(mounted)],
    room: storedRoom(slot),
  });
  await harness.settle();
}

const events = async (): Promise<EventRow[]> =>
  ((await run(() => harness.call("plan.get", {}))) as { events: EventRow[] })
    .events;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The plan summarises itself for the room", () => {
  it("Scenario: Summary in the snapshot — surfaces.plan.events has three entries after the sample loads", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as {
      surfaces: {
        plan: { events: Array<{ id: string; title: string; start: string }> };
      };
      withheld: string[];
    };

    expect(snapshot.surfaces.plan.events).toHaveLength(3);
    expect(snapshot.surfaces.plan.events.map((held) => held.title)).toEqual([
      "Standup",
      "Roadmap planning",
      "Ship review",
    ]);
    expect(snapshot.surfaces.plan.events[0]).toEqual({
      id: "e1",
      title: "Standup",
      start: when(MONDAY, 9, 30),
    });
  });

  it("holds the summary's events to the room's own bound", () => {
    const many = Array.from(
      { length: SNAPSHOT_BOUNDS.events + 20 },
      (_, index) =>
        makeEvent(
          `e${index + 1}`,
          `Slot ${index + 1}`,
          dayAt(WEEK, index, 9, 0),
          dayAt(WEEK, index, 10, 0),
        ),
    );

    const summary = summaryOf(many);

    expect(summary.events).toHaveLength(SNAPSHOT_BOUNDS.events);
    expect(summary.events[0]).toEqual({
      id: "e1",
      title: "Slot 1",
      start: when(MONDAY, 9, 0),
    });
  });

  it("reports the pane as not ready while its calendar has not loaded", async () => {
    harness = await mountRoom({
      surfaces: [listed({ ...planSurface, View: () => null })],
      room: storedRoom(planSurface.sample() as PlanSlot),
    });
    await harness.settle();

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as { surfaces: { plan: { ready?: false } } };

    expect(snapshot.surfaces.plan).toEqual({ ready: false });
  });
});

describe("Requirement: The week is the current week and persists", () => {
  it("Scenario: Reload — the same events are shown at their moved times", async () => {
    // The week as the person left it: the review dragged off Thursday on to Friday.
    await openRoom({
      events: [
        event("e1", "Standup", MONDAY, [9, 30], [10, 0]),
        event("e7", "Launch review", FRIDAY, [11, 0], [11, 45], "Chrome"),
      ],
      seq: 7,
    });

    const restored = await events();

    expect(restored.map((held) => held.title)).toEqual([
      "Standup",
      "Launch review",
    ]);
    expect(restored[1]).toMatchObject({
      start: when(FRIDAY, 11, 0),
      end: when(FRIDAY, 11, 45),
      weekday: "Friday",
      by: "Chrome",
    });
    expect(screen.getByText("Launch review")).toBeTruthy();
  });

  it("puts what a caller added into surfaces.plan and on to the room's key", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(THURSDAY, 15, 0),
        durationMinutes: 45,
      }),
    );
    await harness.settle();

    const slot = harness.state().surfaces.plan as PlanSlot;
    expect(slot.events.map((held) => held.id)).toEqual([
      "e1",
      "e2",
      "e4",
      "e3",
    ]);
    expect(slot.seq).toBe(4);
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Launch review");
  });

  it("opens on a counter no lower than the ids the week it restored carries", async () => {
    // A slot whose counter fell behind its events — hand written, or from
    // another build — would mint an id the week already holds, and every tool
    // keyed by that id would then answer for two events at once.
    await openRoom({
      events: [event("e4", "Standup", MONDAY, [9, 30], [10, 0])],
      seq: 0,
    });

    const result = (await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(THURSDAY, 15, 0),
      }),
    )) as {
      event: EventRow;
    };
    await harness.settle();

    expect(result.event.id).toBe("e5");
    expect(
      (harness.state().surfaces.plan as PlanSlot).events.map((held) => held.id),
    ).toEqual(["e4", "e5"]);
    expect(
      planSlotOf({
        events: [event("e7", "Standup", MONDAY, [9, 30], [10, 0])],
        seq: 0,
      }).seq,
    ).toBe(7);
  });

  it("starts a fresh room on an empty week and the sample launch on three events relative to that Monday", () => {
    expect(planSurface.initial()).toEqual({ events: [], seq: 0 });

    const sample = planSurface.sample() as PlanSlot;
    expect(sample.seq).toBe(3);
    expect(sample.events.map((held) => held.start)).toEqual([
      when(MONDAY, 9, 30),
      when(WEDNESDAY, 11, 0),
      when(FRIDAY, 15, 0),
    ]);
    // Thursday is left clear: it is the day the headline beat schedules into.
    expect(
      sample.events.some((held) =>
        held.start.startsWith(when(THURSDAY, 0, 0).slice(0, 10)),
      ),
    ).toBe(false);
  });
});

describe("Requirement: A surface declares itself to the room", () => {
  it("shows the Plan as a pane, in the footer's credits and as a group of the panel's catalog", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    expect(screen.getByLabelText("Plan")).toBeTruthy();
    expect(screen.getByText("react-big-calendar")).toBeTruthy();

    const catalog = kickoffCatalog([planSurface], "plan");
    const entries = catalog.entries ?? [];
    expect((catalog.groups ?? []).map((group) => group.key)).toEqual([
      "kickoff",
      "plan",
    ]);
    expect((catalog.groups ?? [])[1].title).toBe("plan · focused");
    expect(
      entries
        .filter((entry) => entry.group === "plan")
        .map((entry) => entry.name),
    ).toEqual([
      "plan.get",
      "plan.find_free_slot",
      "plan.add_event",
      "plan.move_event",
      "plan.delete_event",
      "plan.schedule_review",
    ]);
    expect(entries.find((entry) => entry.name === "plan.get")?.badges).toEqual([
      "read-only",
    ]);
    expect(
      entries.find((entry) => entry.name === "plan.delete_event")?.badges,
    ).toEqual(["asks-you", "destructive"]);
    expect(
      entries.find((entry) => entry.name === "plan.schedule_review")?.badges,
    ).toEqual(["form"]);
    expect(
      entries.find((entry) => entry.name === "plan.add_event")?.sample,
    ).toMatchObject({ title: "Launch review" });
    expect(
      entries.find((entry) => entry.name === "plan.move_event")?.sample,
    ).toEqual({ id: "e2", start: when(FRIDAY, 11, 0) });
  });

  it("registers the pane's five tools beside the room's own, in one tool set", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    expect(harness.toolNames()).toEqual([
      "kickoff.focus_pane",
      "kickoff.snapshot",
      "plan.add_event",
      "plan.delete_event",
      "plan.find_free_slot",
      "plan.get",
      "plan.move_event",
    ]);
    expect(harness.changes()).toBe(1);
  });

  it("takes the fourth box of the room's default layout", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    expect(SURFACES.map((surface) => surface.id)).toEqual([
      "brief",
      "diagram",
      "page",
      "plan",
    ]);
    // Four panes are two rows of two: none of them is the odd one that takes a whole row.
    expect(screen.getByLabelText("Plan").getAttribute("data-surface")).toBe(
      "plan",
    );
  });
});

describe("Requirement: Invitations and clearing stay human", () => {
  it("Scenario: Withheld listed — both names are in the room's read and neither is in getTools()", async () => {
    await openRoom(planSurface.sample() as PlanSlot);

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as { withheld: string[] };

    expect(snapshot.withheld).toContain("plan.send_invites");
    expect(snapshot.withheld).toContain("plan.clear_week");
    expect(harness.toolNames()).not.toContain("plan.send_invites");
    expect(harness.toolNames()).not.toContain("plan.clear_week");
    expect(
      (kickoffCatalog([planSurface], null).withheld ?? []).map(
        (entry) => entry.name,
      ),
    ).toEqual(["plan.send_invites", "plan.clear_week", "kickoff.reset"]);
  });
});

describe("Requirement: The tool set fits the shim's budget", () => {
  it("holds the four panes this build ships to the shim's 64 KB, in one tool-set change", async () => {
    // Every pane's real tools, registered the way the room registers them, with
    // no editor behind them: a tool answers NOT_READY, but it carries the same
    // descriptor either way, and the descriptor is what the shim is charged for.
    const handles: SurfaceHandles = new Map(
      SURFACES.map((surface) => [surface.id, createSurfaceHandle(surface.id)]),
    );
    harness = await mountSurfaces({
      preset: "chatgpt",
      room: storedRoom(planSurface.sample() as PlanSlot),
      children: createElement(RoomTools, { surfaces: SURFACES, handles }),
    });
    harness.observe();

    expect(SURFACES).toHaveLength(4);
    expect(
      harness.toolNames().filter((name) => name.startsWith("plan.")),
    ).toHaveLength(5);
    expect(harness.changes()).toBe(1);
    expect(harness.fake.budget.descriptorBytes).toBeLessThan(
      MAX_DESCRIPTOR_BYTES,
    );
    expect(harness.fake.budget.disabled).toBe(false);
    for (const entry of harness.fake.tools()) {
      expect(entry.description.length, entry.name).toBeLessThanOrEqual(
        DESCRIPTOR_LIMITS.descriptionWarnChars,
      );
    }
  });
});
