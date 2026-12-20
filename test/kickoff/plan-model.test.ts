// The Plan's arithmetic, with no calendar and no room behind it: which Monday a
// week starts on, what a caller's time string means, when two events collide,
// which windows of a working day are still open, and what a stored week reads
// back as. Every time here is local, the way the pane writes and reads them.
import { describe, expect, it } from "vitest";
import { SNAPSHOT_BOUNDS } from "@/kickoff/lib/snapshot";
import {
  emptyPlan,
  makeEvent,
  planSlotOf,
  rangeOf,
  samplePlan,
  seqFor,
  sortEvents,
  spansOf,
  summaryOf,
  createPlanEventStore,
  describeEvent,
  inWeek,
  type PlanEvent,
} from "@/kickoff/surfaces/plan/adapter";
import {
  DAYS_BOUNDS,
  DEFAULT_DURATION_MINUTES,
  DURATION_BOUNDS,
  LIMIT_BOUNDS,
  WORKING_HOURS_TEXT,
  dayAt,
  freeSlots,
  localISO,
  minutesOf,
  overlaps,
  parseWhen,
  weekStartOf,
  weekdayOf,
  type Span,
} from "@/kickoff/surfaces/plan/schedule";

/** Thursday 27 August 2026, in the week that starts on Monday the 24th. */
const THURSDAY = new Date(2026, 7, 27, 10, 15);
const MONDAY = new Date(2026, 7, 24, 0, 0);

/** A span from two local times on the same day. */
const span = (
  day: Date,
  from: [number, number],
  to: [number, number],
): Span => ({
  start: dayAt(day, 0, from[0], from[1]),
  end: dayAt(day, 0, to[0], to[1]),
});

/** An event on a day of the week the plan draws, so a test reads its times as the pane writes them. */
const event = (
  id: string,
  title: string,
  day: Date,
  from: [number, number],
  to: [number, number],
  by?: string,
): PlanEvent =>
  makeEvent(
    id,
    title,
    dayAt(day, 0, from[0], from[1]),
    dayAt(day, 0, to[0], to[1]),
    by,
  );

const windows = (slots: ReturnType<typeof freeSlots>): string[] =>
  slots.map((slot) => `${slot.start.slice(11)}-${slot.end.slice(11)}`);

describe("Requirement: The week is the current week and persists", () => {
  it("Scenario: Reload — a stored week reads back as the events it was written from", () => {
    const week = samplePlan(THURSDAY);

    const restored = planSlotOf(JSON.parse(JSON.stringify(week)));

    expect(restored).toEqual(week);
    expect(restored.events.map((held) => held.start)).toEqual([
      "2026-08-24T09:30",
      "2026-08-26T11:00",
      "2026-08-28T15:00",
    ]);
  });

  it("anchors the week on the Monday of the week it is asked about, whichever day that is", () => {
    expect(localISO(weekStartOf(THURSDAY))).toBe("2026-08-24T00:00");
    // The Monday itself, at any hour, is its own week's start.
    expect(localISO(weekStartOf(new Date(2026, 7, 24, 23, 59)))).toBe(
      "2026-08-24T00:00",
    );
    // Sunday belongs to the week it ends, not the one it opens.
    expect(localISO(weekStartOf(new Date(2026, 7, 30, 8, 0)))).toBe(
      "2026-08-24T00:00",
    );
    expect(localISO(weekStartOf(new Date(2026, 7, 31, 8, 0)))).toBe(
      "2026-08-31T00:00",
    );
  });

  it("names the visible week as the Monday it starts on and the Monday after it", () => {
    expect(rangeOf(MONDAY)).toEqual({
      start: "2026-08-24T00:00",
      end: "2026-08-31T00:00",
    });
    expect(
      inWeek(event("e1", "Standup", MONDAY, [9, 30], [10, 0]), MONDAY),
    ).toBe(true);
    expect(
      inWeek(
        event("e9", "Retro", dayAt(MONDAY, 7, 0), [9, 30], [10, 0]),
        MONDAY,
      ),
    ).toBe(false);
  });

  it("places the sample launch's three events against that Monday and leaves Thursday clear", () => {
    const week = samplePlan(THURSDAY);

    expect(
      week.events.map((held) => [
        held.title,
        weekdayOf(parseWhen(held.start)!),
      ]),
    ).toEqual([
      ["Standup", "Monday"],
      ["Roadmap planning", "Wednesday"],
      ["Ship review", "Friday"],
    ]);
    expect(week.seq).toBe(3);
    expect(week.events.every((held) => held.by === undefined)).toBe(true);
    expect(emptyPlan()).toEqual({ events: [], seq: 0 });
  });

  it("drops a stored event it cannot place, and never keeps two under one id", () => {
    const good = event("e1", "Standup", MONDAY, [9, 30], [10, 0]);

    const slot = planSlotOf({
      events: [
        good,
        { id: "e2", title: "No end", start: "2026-08-24T09:30" },
        {
          id: "e3",
          title: "Backwards",
          start: "2026-08-24T11:00",
          end: "2026-08-24T10:00",
        },
        {
          id: "e4",
          title: "Offset",
          start: "2026-08-24T11:00Z",
          end: "2026-08-24T12:00Z",
        },
        { ...good, title: "A second under one id" },
      ],
      seq: 0,
    });

    expect(slot.events).toEqual([good]);
    // The counter never falls behind the ids the week already carries.
    expect(slot.seq).toBe(1);
    expect(planSlotOf(null)).toEqual({ events: [], seq: 0 });
    expect(
      seqFor([event("e7", "Launch review", MONDAY, [15, 0], [16, 0])], 0),
    ).toBe(7);
  });

  it("mints an id the week does not already hold and never hands one out twice", () => {
    const store = createPlanEventStore({
      events: [event("e1", "Standup", MONDAY, [9, 30], [10, 0])],
      seq: 0,
    });

    expect(store.seq()).toBe(1);
    expect(store.nextId()).toBe("e2");
    store.add(event("e3", "Roadmap planning", MONDAY, [11, 0], [12, 0]));
    // e3 is taken by the event just added, so the counter walks past it.
    expect(store.nextId()).toBe("e4");
  });

  it("keeps the week earliest first, whoever changed it", () => {
    const later = event("e1", "Ship review", MONDAY, [15, 0], [16, 0]);
    const earlier = event("e2", "Standup", MONDAY, [9, 30], [10, 0]);

    expect(sortEvents([later, earlier]).map((held) => held.id)).toEqual([
      "e2",
      "e1",
    ]);
    expect(
      spansOf([later, earlier]).map((held) => held.start.getHours()),
    ).toEqual([9, 15]);
  });
});

describe("Requirement: plan.get reads the week", () => {
  it("Scenario: Human drag visible to the next read — an event reads back on the day it was dragged to", () => {
    const thursday = event("e7", "Launch review", THURSDAY, [15, 0], [15, 45]);

    const dragged = makeEvent(
      "e7",
      "Launch review",
      dayAt(THURSDAY, 1, 11, 0),
      dayAt(THURSDAY, 1, 11, 45),
    );

    expect(describeEvent(thursday)).toEqual({
      id: "e7",
      title: "Launch review",
      start: "2026-08-27T15:00",
      end: "2026-08-27T15:45",
      weekday: "Thursday",
      durationMinutes: 45,
    });
    expect(describeEvent(dragged)).toMatchObject({
      start: "2026-08-28T11:00",
      weekday: "Friday",
      durationMinutes: 45,
    });
  });

  it("names the caller on an event an agent added and leaves it off the person's own", () => {
    expect(
      describeEvent(
        event("e8", "Launch review", THURSDAY, [15, 0], [16, 0], "Claude Code"),
      ).by,
    ).toBe("Claude Code");
    expect(
      describeEvent(event("e9", "Launch review", THURSDAY, [15, 0], [16, 0]))
        .by,
    ).toBeUndefined();
  });

  it("reads a day and a time, and refuses anything carrying an offset", () => {
    expect(localISO(parseWhen("2026-08-27T15:00")!)).toBe("2026-08-27T15:00");
    expect(localISO(parseWhen("2026-08-27T15:00:30")!)).toBe(
      "2026-08-27T15:00",
    );
    expect(localISO(parseWhen("2026-08-27")!)).toBe("2026-08-27T00:00");
    expect(localISO(parseWhen(" 2026-08-27 15:00 ")!)).toBe("2026-08-27T15:00");

    for (const refused of [
      "2026-08-27T15:00Z",
      "2026-08-27T15:00+02:00",
      "27/08/2026",
      "Thursday at 3",
      "2026-02-30",
      "2026-08-27T25:00",
      "",
    ]) {
      expect(parseWhen(refused), refused).toBeNull();
    }
    expect(parseWhen(undefined)).toBeNull();
    expect(parseWhen(1_700_000_000_000)).toBeNull();
  });
});

describe("Requirement: plan.add_event adds without overlapping", () => {
  it("Scenario: Conflict refused — an event inside another one overlaps it", () => {
    const roadmap = span(THURSDAY, [11, 0], [12, 30]);

    expect(overlaps(roadmap, span(THURSDAY, [11, 30], [12, 0]))).toBe(true);
    expect(overlaps(roadmap, span(THURSDAY, [10, 0], [11, 30]))).toBe(true);
    expect(overlaps(roadmap, span(THURSDAY, [12, 0], [13, 0]))).toBe(true);
    expect(overlaps(roadmap, span(THURSDAY, [10, 0], [13, 0]))).toBe(true);
  });

  it("lets two events sit back to back: one ending where the next starts is no overlap", () => {
    const roadmap = span(THURSDAY, [11, 0], [12, 30]);

    expect(overlaps(roadmap, span(THURSDAY, [12, 30], [13, 30]))).toBe(false);
    expect(overlaps(roadmap, span(THURSDAY, [10, 0], [11, 0]))).toBe(false);
    // A different day never collides with this one.
    expect(
      overlaps(roadmap, span(dayAt(THURSDAY, 1, 0), [11, 0], [12, 30])),
    ).toBe(false);
  });

  it("measures an event in minutes, and runs an hour on from a start that named no end", () => {
    expect(minutesOf(span(THURSDAY, [15, 0], [15, 45]))).toBe(45);
    expect(DEFAULT_DURATION_MINUTES).toBe(60);
    expect(DURATION_BOUNDS).toEqual({ min: 5, max: 480 });
  });
});

describe("Requirement: plan.find_free_slot lists open windows", () => {
  it("Scenario: Thursday afternoon — the windows are 09:00-11:00 and 12:30-18:00", () => {
    const busy = [span(THURSDAY, [11, 0], [12, 30])];

    const slots = freeSlots(busy, {
      from: dayAt(THURSDAY, 0, 0),
      days: 1,
      durationMinutes: 60,
      limit: 5,
    });

    expect(windows(slots)).toEqual(["09:00-11:00", "12:30-18:00"]);
    expect(slots.map((slot) => slot.minutes)).toEqual([120, 330]);
    expect(slots.every((slot) => slot.weekday === "Thursday")).toBe(true);
    expect(slots[0].start).toBe("2026-08-27T09:00");
  });

  it("answers a whole working day for a day nothing is booked on", () => {
    const slots = freeSlots([], {
      from: dayAt(THURSDAY, 0, 0),
      days: 1,
      durationMinutes: 60,
      limit: 5,
    });

    expect(windows(slots)).toEqual(["09:00-18:00"]);
    expect(WORKING_HOURS_TEXT.start).toBe("09:00");
    expect(WORKING_HOURS_TEXT.end).toBe("18:00");
  });

  it("leaves out a window too short for the duration asked for", () => {
    const busy = [
      span(THURSDAY, [9, 30], [10, 0]),
      span(THURSDAY, [11, 0], [12, 30]),
    ];

    const hour = freeSlots(busy, {
      from: dayAt(THURSDAY, 0, 0),
      days: 1,
      durationMinutes: 60,
      limit: 5,
    });
    const short = freeSlots(busy, {
      from: dayAt(THURSDAY, 0, 0),
      days: 1,
      durationMinutes: 15,
      limit: 5,
    });

    // 09:00-09:30 fits a quarter of an hour but not a whole one.
    expect(windows(hour)).toEqual(["10:00-11:00", "12:30-18:00"]);
    expect(windows(short)).toEqual([
      "09:00-09:30",
      "10:00-11:00",
      "12:30-18:00",
    ]);
  });

  it("never offers time before the moment it was asked from", () => {
    const slots = freeSlots([], {
      from: dayAt(THURSDAY, 0, 14, 30),
      days: 1,
      durationMinutes: 60,
      limit: 5,
    });

    expect(windows(slots)).toEqual(["14:30-18:00"]);
    // A day already over offers nothing, and the search moves on to the next one.
    expect(
      windows(
        freeSlots([], {
          from: dayAt(THURSDAY, 0, 19, 0),
          days: 1,
          durationMinutes: 60,
          limit: 5,
        }),
      ),
    ).toEqual([]);
  });

  it("skips the weekend and walks on into the next working week", () => {
    const friday = dayAt(THURSDAY, 1, 0);

    const slots = freeSlots([], {
      from: friday,
      days: 4,
      durationMinutes: 60,
      limit: 5,
    });

    expect(slots.map((slot) => slot.weekday)).toEqual(["Friday", "Monday"]);
    expect(slots.map((slot) => slot.start)).toEqual([
      "2026-08-28T09:00",
      "2026-08-31T09:00",
    ]);
  });

  it("merges the events that run into one another rather than answering the gap between them", () => {
    const busy = [
      span(THURSDAY, [9, 0], [12, 0]),
      span(THURSDAY, [10, 0], [14, 0]),
    ];

    const slots = freeSlots(busy, {
      from: dayAt(THURSDAY, 0, 0),
      days: 1,
      durationMinutes: 30,
      limit: 5,
    });

    expect(windows(slots)).toEqual(["14:00-18:00"]);
  });

  it("clips an event that runs past the end of the working day, and answers nothing for a day it fills", () => {
    const long = [span(THURSDAY, [8, 0], [20, 0])];

    expect(
      freeSlots(long, {
        from: dayAt(THURSDAY, 0, 0),
        days: 1,
        durationMinutes: 30,
        limit: 5,
      }),
    ).toEqual([]);
    const evening = [span(THURSDAY, [16, 0], [22, 0])];
    expect(
      windows(
        freeSlots(evening, {
          from: dayAt(THURSDAY, 0, 0),
          days: 1,
          durationMinutes: 30,
          limit: 5,
        }),
      ),
    ).toEqual(["09:00-16:00"]);
  });

  it("answers no more windows than the limit it was given", () => {
    const slots = freeSlots([], {
      from: MONDAY,
      days: DAYS_BOUNDS.max,
      durationMinutes: 30,
      limit: 2,
    });

    expect(slots).toHaveLength(2);
    expect(slots.map((slot) => slot.weekday)).toEqual(["Monday", "Tuesday"]);
    expect(LIMIT_BOUNDS).toEqual({ min: 1, max: 20, default: 5 });
    expect(DAYS_BOUNDS).toEqual({ min: 1, max: 14, default: 5 });
  });
});

describe("Requirement: The plan summarises itself for the room", () => {
  it("Scenario: Summary in the snapshot — the sample launch's three events, id, title and start", () => {
    const summary = summaryOf(samplePlan(THURSDAY).events);

    expect(summary.events).toEqual([
      { id: "e1", title: "Standup", start: "2026-08-24T09:30" },
      { id: "e2", title: "Roadmap planning", start: "2026-08-26T11:00" },
      { id: "e3", title: "Ship review", start: "2026-08-28T15:00" },
    ]);
  });

  it("holds the summary's events to the room's own bound", () => {
    const many = Array.from(
      { length: SNAPSHOT_BOUNDS.events + 20 },
      (_, index) =>
        makeEvent(
          `e${index + 1}`,
          `Slot ${index + 1}`,
          dayAt(MONDAY, index, 9, 0),
          dayAt(MONDAY, index, 10, 0),
        ),
    );

    const summary = summaryOf(many);

    expect(summary.events).toHaveLength(SNAPSHOT_BOUNDS.events);
    expect(summary.events[0]).toEqual({
      id: "e1",
      title: "Slot 1",
      start: "2026-08-24T09:00",
    });
  });
});
