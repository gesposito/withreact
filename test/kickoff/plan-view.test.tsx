// The Plan pane's calendar, mounted for real: the week it opens on, the adapter
// it puts on the pane's handle, what a drag leaves behind, and the marks an
// agent's event and a call's touch carry. react-big-calendar renders here in
// jsdom; the gesture itself is a pointer drag over boxes jsdom gives no size,
// so what the drop hands the week is proved on the handler and the whole
// gesture in the driver run.
//
// The pane anchors itself on the Monday of the week it is opened in, so the
// fixtures here are placed against that Monday rather than against a fixed date.
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_ROOM,
  SAMPLE_LAUNCH_NAME,
  type RoomState,
} from "@/kickoff/lib/room";
import { createSurfaceHandle, type SurfaceHandle } from "@/kickoff/lib/surface";
import PlanView, {
  createPlanAdapter,
  droppedEvent,
} from "@/kickoff/surfaces/plan/PlanView";
import { PlanTools } from "@/kickoff/surfaces/plan/PlanTools";
import {
  createPlanEventStore,
  createPlanMarkStore,
  makeEvent,
  samplePlan,
  type PlanAdapter,
  type PlanEvent,
  type PlanSlot,
} from "@/kickoff/surfaces/plan/adapter";
import { dayAt, localISO, weekStartOf } from "@/kickoff/surfaces/plan/schedule";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let handle: SurfaceHandle;

/** The Monday the pane anchors on: the one the week these tests run in starts on. */
const WEEK = weekStartOf(new Date());

const MONDAY = 0;
const THURSDAY = 3;
const FRIDAY = 4;

/** A local time on a day of the week the pane draws, as a caller writes one. */
const when = (day: number, hours: number, minutes = 0): string =>
  localISO(dayAt(WEEK, day, hours, minutes));

/** An event on a day of that week, the way the pane writes one. */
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

/** A room already holding a week, the way a reload finds one in storage. */
const storedRoom = (slot: PlanSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: SAMPLE_LAUNCH_NAME, createdAt: 1 },
  surfaces: { plan: slot },
});

/** Mounts the pane's tools beside the calendar itself, over a stored week. */
async function open(slot: PlanSlot): Promise<void> {
  handle = createSurfaceHandle("plan");
  harness = await mountSurfaces({
    room: storedRoom(slot),
    children: (
      <>
        <PlanTools handle={handle} />
        <PlanView handle={handle} />
      </>
    ),
  });
  await harness.settle();
}

const events = async (): Promise<EventRow[]> =>
  ((await run(() => harness.call("plan.get", {}))) as { events: EventRow[] })
    .events;

/** The pane's own week, held by the calendar the View mounted. */
const live = (): PlanAdapter => handle.adapter() as PlanAdapter;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The calendar loads lazily in the browser only", () => {
  it("Scenario: Before ready — the pane's tools answer while no calendar is mounted", async () => {
    handle = createSurfaceHandle("plan");
    harness = await mountSurfaces({ children: <PlanTools handle={handle} /> });

    expect(handle.isReady()).toBe(false);
    expect(await run(() => harness.call("plan.get", {}))).toEqual({
      ready: false,
    });
  });

  it("puts the adapter on the pane's handle and draws the week the room stored", async () => {
    await open(samplePlan(new Date()));

    expect(handle.isReady()).toBe(true);
    expect(screen.getByText("Standup")).toBeTruthy();
    expect(screen.getByText("Roadmap planning")).toBeTruthy();
    expect(screen.getByText("Ship review")).toBeTruthy();
    expect((await events()).map((held) => held.title)).toEqual([
      "Standup",
      "Roadmap planning",
      "Ship review",
    ]);
  });

  it("draws one week, from Monday, with no way out of it, and the schedule form under it", async () => {
    await open(samplePlan(new Date()));

    const headers = [
      ...document.querySelectorAll(".rbc-time-header-cell .rbc-header"),
    ].map((node) => node.textContent ?? "");
    expect(headers).toHaveLength(7);
    expect(headers[0]).toMatch(/Mon/);
    expect(headers[6]).toMatch(/Sun/);
    // The toolbar would navigate out of the launch week, so the pane has none.
    expect(document.querySelector(".rbc-toolbar")).toBeNull();
    expect(
      document.querySelector("form[toolname='plan.schedule_review']"),
    ).toBeTruthy();
  });
});

describe("Requirement: plan.get reads the week", () => {
  it("Scenario: Human drag visible to the next read — the drop's times are what plan.get answers with", async () => {
    await open({
      events: [event("e7", "Launch review", THURSDAY, [15, 0], [15, 45])],
      seq: 7,
    });

    // What the calendar hands the pane when the person lets go on Friday 11:00.
    const dropped = droppedEvent({
      event: {
        id: "e7",
        title: "Launch review",
        start: dayAt(WEEK, THURSDAY, 15, 0),
        end: dayAt(WEEK, THURSDAY, 15, 45),
      },
      start: dayAt(WEEK, FRIDAY, 11, 0),
      end: dayAt(WEEK, FRIDAY, 11, 45),
    })!;
    live().move("e7", dropped);

    expect((await events())[0]).toMatchObject({
      start: when(FRIDAY, 11, 0),
      weekday: "Friday",
      durationMinutes: 45,
    });
    expect(screen.getByText("Launch review")).toBeTruthy();
  });

  it("keeps a dropped event's id, its title and the agent that put it there", () => {
    const start = dayAt(WEEK, FRIDAY, 11, 0);
    const end = dayAt(WEEK, FRIDAY, 12, 0);

    const dropped = droppedEvent({
      event: {
        id: "e7",
        title: "Launch review",
        start,
        end,
        by: "Claude Code",
      },
      start,
      end,
    });

    expect(dropped).toEqual(
      makeEvent("e7", "Launch review", start, end, "Claude Code"),
    );
  });

  it("reads the times back whether the calendar handed dates or strings, and drops a gesture that ended nowhere", () => {
    const held = {
      id: "e1",
      title: "Standup",
      start: dayAt(WEEK, MONDAY, 9, 30),
      end: dayAt(WEEK, MONDAY, 10, 0),
    };

    const asStrings = droppedEvent({
      event: held,
      start: when(MONDAY, 14, 0),
      end: when(MONDAY, 15, 0),
    });

    expect(asStrings).toMatchObject({
      start: when(MONDAY, 14, 0),
      end: when(MONDAY, 15, 0),
    });
    expect(
      droppedEvent({
        event: held,
        start: when(MONDAY, 15, 0),
        end: when(MONDAY, 14, 0),
      }),
    ).toBeNull();
    expect(
      droppedEvent({
        event: held,
        start: when(MONDAY, 15, 0),
        end: when(MONDAY, 15, 0),
      }),
    ).toBeNull();
  });
});

describe("Requirement: The week is the current week and persists", () => {
  it("Scenario: Reload — the calendar opens on the week the room had stored", async () => {
    await open({
      events: [
        event("e7", "Launch review", THURSDAY, [15, 0], [15, 45], "Chrome"),
      ],
      seq: 7,
    });

    expect((await events())[0]).toMatchObject({
      id: "e7",
      title: "Launch review",
      by: "Chrome",
    });
    expect(live().seq()).toBe(7);
    // The next event never takes an id the restored week already carries.
    expect(live().nextId()).toBe("e8");
  });

  it("anchors the pane on the Monday of the week it was opened in", async () => {
    await open(samplePlan(new Date()));

    expect(live().weekStart().getTime()).toBe(WEEK.getTime());
    expect(live().weekStart().getDay()).toBe(1);
  });

  it("marks the events a call just touched, and takes the mark off again", async () => {
    const store = createPlanEventStore({
      events: [event("e1", "Standup", MONDAY, [9, 30], [10, 0], "Chrome")],
      seq: 1,
    });
    const marks = createPlanMarkStore();
    const adapter = createPlanAdapter(store, marks, WEEK, { markMs: 5 });

    adapter.highlight(["e1"]);
    expect(marks.marked()).toEqual(["e1"]);

    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(marks.marked()).toEqual([]);
    adapter.dispose();
  });

  it("draws an agent's event apart from the person's own", async () => {
    await open({
      events: [
        event("e1", "Standup", MONDAY, [9, 30], [10, 0]),
        event("e2", "Launch review", THURSDAY, [15, 0], [16, 0], "Chrome"),
      ],
      seq: 2,
    });

    const drawn = [...document.querySelectorAll(".pl-event")];
    expect(drawn).toHaveLength(2);
    expect(
      drawn.filter((node) => node.classList.contains("is-agents")),
    ).toHaveLength(1);
  });
});
