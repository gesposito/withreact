// The Plan's five tools, over an in-memory week: what each answers, what it
// refuses, and what it leaves in the room behind it. react-big-calendar is not
// loaded here — the adapter is the seam — so a call that arrives before the
// pane's chunk lands is proved as easily as one that lands after.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import { PLAN_WITHHELD_NAMES } from "@/kickoff/surfaces/plan/adapter";
import {
  WORKING_HOURS_TEXT,
  localTimezone,
} from "@/kickoff/surfaces/plan/schedule";
import {
  FRIDAY,
  MONDAY,
  NOW,
  THURSDAY,
  WEDNESDAY,
  event,
  fakePlan,
  when,
  type FakePlan,
  type FakePlanOptions,
} from "./plan-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let plan: FakePlan;

interface EventRow {
  id: string;
  title: string;
  start: string;
  end: string;
  weekday: string;
  durationMinutes: number;
  by?: string;
}

interface Read {
  revision: number;
  range: { start: string; end: string };
  workingHours: { start: string; end: string; days: string[] };
  timezone: string;
  events: EventRow[];
  withheld: string[];
}

interface Slots {
  ok: true;
  slots: Array<{
    start: string;
    end: string;
    weekday: string;
    minutes: number;
  }>;
  count: number;
}

/** The week the sample launch would open on, as the fixtures write it. */
const SAMPLE = [
  event("e1", "Standup", MONDAY, [9, 30], [10, 0]),
  event("e2", "Roadmap planning", WEDNESDAY, [11, 0], [12, 30]),
  event("e3", "Ship review", FRIDAY, [15, 0], [16, 0]),
];

async function open(options: FakePlanOptions = {}): Promise<void> {
  plan = fakePlan(options);
  harness = await mountSurfaces({
    surfaces: [{ surface: plan.surface, handle: plan.handle }],
  });
  await act(async () => {
    plan.setReady(true);
    await harness.fake.settle();
  });
}

const read = async (): Promise<Read> =>
  (await run(() => harness.call("plan.get", {}))) as Read;

const titles = (result: Read): string[] =>
  result.events.map((held) => held.title);

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: plan.get reads the week", () => {
  it("Scenario: Human drag visible to the next read — the review reads back on Friday at 11:00", async () => {
    await open({
      events: [event("e7", "Launch review", THURSDAY, [15, 0], [15, 45])],
      seq: 7,
    });
    const before = await read();

    act(() => {
      plan.drag("e7", FRIDAY, [11, 0], [11, 45]);
    });
    const after = await read();

    expect(before.events[0]).toMatchObject({
      start: when(THURSDAY, 15, 0),
      weekday: "Thursday",
    });
    expect(after.events[0]).toMatchObject({
      start: when(FRIDAY, 11, 0),
      weekday: "Friday",
      durationMinutes: 45,
    });
  });

  it("reports the range, the working hours, the zone, every event in order and what stays human", async () => {
    await open({ events: [...SAMPLE].reverse(), seq: 3 });

    const result = await read();

    expect(result.range).toEqual({
      start: when(MONDAY, 0, 0),
      end: when(MONDAY + 7, 0, 0),
    });
    expect(result.workingHours).toEqual(WORKING_HOURS_TEXT);
    expect(result.timezone).toBe(localTimezone());
    expect(titles(result)).toEqual([
      "Standup",
      "Roadmap planning",
      "Ship review",
    ]);
    expect(result.events[1]).toEqual({
      id: "e2",
      title: "Roadmap planning",
      start: when(WEDNESDAY, 11, 0),
      end: when(WEDNESDAY, 12, 30),
      weekday: "Wednesday",
      durationMinutes: 90,
    });
    expect(result.withheld).toEqual([...PLAN_WITHHELD_NAMES]);
    expect(result.revision).toBe(0);
  });

  it("names the agent on an event a caller added and leaves it off the person's own", async () => {
    await open({
      events: [
        event("e1", "Standup", MONDAY, [9, 30], [10, 0]),
        event("e2", "Sync", MONDAY, [14, 0], [15, 0], "Claude Code"),
      ],
      seq: 2,
    });

    const result = await read();

    expect(result.events[0].by).toBeUndefined();
    expect(result.events[1].by).toBe("Claude Code");
  });

  it("leaves out an event outside the week the person is looking at", async () => {
    await open({
      events: [
        event("e1", "Standup", MONDAY, [9, 30], [10, 0]),
        event("e2", "Next week", MONDAY + 7, [9, 30], [10, 0]),
      ],
      seq: 2,
    });

    expect(titles(await read())).toEqual(["Standup"]);
  });

  it("carries readOnlyHint and untrustedContentHint, and takes no arguments", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "plan.get")!;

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

describe("Requirement: plan.find_free_slot lists open windows", () => {
  it("Scenario: Thursday afternoon — the windows are 09:00-11:00 and 12:30-18:00", async () => {
    await open({
      events: [event("e1", "Roadmap planning", THURSDAY, [11, 0], [12, 30])],
      seq: 1,
    });

    const result = (await run(() =>
      harness.call("plan.find_free_slot", {
        durationMinutes: 60,
        from: when(THURSDAY, 0, 0),
        days: 1,
      }),
    )) as Slots;

    expect(result.ok).toBe(true);
    expect(result.count).toBe(2);
    expect(result.slots.map((slot) => [slot.start, slot.end])).toEqual([
      [when(THURSDAY, 9, 0), when(THURSDAY, 11, 0)],
      [when(THURSDAY, 12, 30), when(THURSDAY, 18, 0)],
    ]);
    expect(result.slots.map((slot) => slot.weekday)).toEqual([
      "Thursday",
      "Thursday",
    ]);
    expect(result.slots.map((slot) => slot.minutes)).toEqual([120, 330]);
  });

  it("looks five working days on from now when the call names no day", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    try {
      await open({ events: SAMPLE, seq: 3 });

      const result = (await run(() =>
        harness.call("plan.find_free_slot", { durationMinutes: 60 }),
      )) as Slots;

      // Thursday is clear from where the clock stands, and Friday is free before the review.
      expect(result.slots[0]).toMatchObject({
        start: when(THURSDAY, 10, 15),
        weekday: "Thursday",
      });
      // Friday is open before the ship review and again after it.
      expect(result.slots.map((slot) => slot.weekday)).toEqual([
        "Thursday",
        "Friday",
        "Friday",
        "Monday",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers no more windows than the limit, and none shorter than the duration", async () => {
    await open({
      events: [event("e1", "Roadmap planning", THURSDAY, [9, 30], [10, 0])],
      seq: 1,
    });

    const limited = (await run(() =>
      harness.call("plan.find_free_slot", {
        from: when(THURSDAY, 0, 0),
        days: 5,
        durationMinutes: 15,
        limit: 1,
      }),
    )) as Slots;
    const hour = (await run(() =>
      harness.call("plan.find_free_slot", {
        from: when(THURSDAY, 0, 0),
        days: 1,
        durationMinutes: 60,
      }),
    )) as Slots;

    expect(limited.slots).toHaveLength(1);
    expect(limited.count).toBe(1);
    // 09:00-09:30 fits the quarter of an hour but not the whole one.
    expect(hour.slots.map((slot) => slot.start)).toEqual([
      when(THURSDAY, 10, 0),
    ]);
  });

  it("answers INVALID_INPUT for a time it cannot read, and carries readOnlyHint", async () => {
    await open();

    const result = await run(() =>
      harness.call("plan.find_free_slot", { from: "next Thursday" }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect((result as { error: { message: string } }).error.message).toContain(
      "next Thursday",
    );
    expect(
      harness.fake.tools().find((tool) => tool.name === "plan.find_free_slot")
        ?.annotations,
    ).toMatchObject({
      readOnlyHint: true,
    });
  });
});

describe("Requirement: plan.add_event adds without overlapping", () => {
  it("Scenario: Add the launch review — Thursday 15:00 to 15:45, the agent's, and it glows", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = (await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(THURSDAY, 15, 0),
        durationMinutes: 45,
      }),
    )) as {
      ok: true;
      event: EventRow;
      overlapping: EventRow[];
      revision: number;
    };
    await harness.settle();

    expect(result.ok).toBe(true);
    expect(result.event).toEqual({
      id: "e4",
      title: "Launch review",
      start: when(THURSDAY, 15, 0),
      end: when(THURSDAY, 15, 45),
      weekday: "Thursday",
      durationMinutes: 45,
      by: "Chrome",
    });
    expect(result.overlapping).toEqual([]);
    expect(result.revision).toBe(1);
    expect(plan.highlighted()).toEqual(["e4"]);
    expect(harness.touched()?.ids).toEqual(["e4"]);
    expect(harness.touched()?.tool).toBe("plan.add_event");
    expect(lastEdit(harness.state(), "plan")).toMatchObject({
      by: "Chrome",
      summary: "added Launch review on Thursday",
    });
  });

  it("Scenario: Conflict refused — nothing is added and the result lists Roadmap planning", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = (await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(WEDNESDAY, 12, 0),
        durationMinutes: 60,
      }),
    )) as {
      ok: false;
      error: { code: string; message: string };
      conflicts: EventRow[];
    };

    expect(result.error.code).toBe("CONFLICT");
    expect(result.conflicts.map((held) => held.id)).toEqual(["e2"]);
    expect(result.conflicts[0]).toMatchObject({
      title: "Roadmap planning",
      weekday: "Wednesday",
    });
    expect(result.error.message).toContain("Roadmap planning");
    expect(plan.events()).toHaveLength(3);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("books on top of another event when the call sent allowOverlap, and says what it landed on", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = (await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(WEDNESDAY, 12, 0),
        durationMinutes: 60,
        allowOverlap: true,
        as: "Puppeteer",
      }),
    )) as { ok: true; event: EventRow; overlapping: EventRow[] };
    await harness.settle();

    expect(result.ok).toBe(true);
    expect(result.event.by).toBe("Puppeteer");
    expect(result.overlapping.map((held) => held.title)).toEqual([
      "Roadmap planning",
    ]);
    expect(plan.events()).toHaveLength(4);
    expect(workersOf(harness.state())).toEqual(["Puppeteer"]);
  });

  it("lets an event start where another ends, because touching is not overlapping", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = (await run(() =>
      harness.call("plan.add_event", {
        title: "Follow-up",
        start: when(WEDNESDAY, 12, 30),
        durationMinutes: 30,
      }),
    )) as { ok: true; event: EventRow };

    expect(result.ok).toBe(true);
    expect(result.event.start).toBe(when(WEDNESDAY, 12, 30));
  });

  it("runs an hour on from a start that named no end, and honours an end that was named", async () => {
    await open();

    const hour = (await run(() =>
      harness.call("plan.add_event", {
        title: "Kickoff",
        start: when(THURSDAY, 9, 0),
      }),
    )) as {
      event: EventRow;
    };
    const named = (await run(() =>
      harness.call("plan.add_event", {
        title: "Retro",
        start: when(THURSDAY, 14, 0),
        end: when(THURSDAY, 14, 30),
      }),
    )) as { event: EventRow };

    expect(hour.event).toMatchObject({
      end: when(THURSDAY, 10, 0),
      durationMinutes: 60,
    });
    expect(named.event).toMatchObject({
      end: when(THURSDAY, 14, 30),
      durationMinutes: 30,
    });
  });

  it("answers INVALID_INPUT for an end at or before the start, and for a time it cannot read", async () => {
    await open();

    const backwards = await run(() =>
      harness.call("plan.add_event", {
        title: "Retro",
        start: when(THURSDAY, 15, 0),
        end: when(THURSDAY, 14, 0),
      }),
    );
    const same = await run(() =>
      harness.call("plan.add_event", {
        title: "Retro",
        start: when(THURSDAY, 15, 0),
        end: when(THURSDAY, 15, 0),
      }),
    );
    const offset = await run(() =>
      harness.call("plan.add_event", {
        title: "Retro",
        start: "2026-08-27T15:00Z",
      }),
    );

    expect(backwards).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(same).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect(offset).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(plan.events()).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("carries readOnlyHint false: adding time writes the week", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "plan.add_event")!;

    expect(entry.annotations).toMatchObject({ readOnlyHint: false });
  });
});

describe("Requirement: plan.move_event keeps duration", () => {
  it("Scenario: Move to Friday — it ends at 11:45 and previous carries the Thursday times", async () => {
    await open({
      events: [event("e7", "Launch review", THURSDAY, [15, 0], [15, 45])],
      seq: 7,
    });

    const result = (await run(() =>
      harness.call("plan.move_event", { id: "e7", start: when(FRIDAY, 11, 0) }),
    )) as {
      ok: true;
      event: EventRow;
      previous: EventRow;
    };
    await harness.settle();

    expect(result.event).toMatchObject({
      id: "e7",
      start: when(FRIDAY, 11, 0),
      end: when(FRIDAY, 11, 45),
      weekday: "Friday",
      durationMinutes: 45,
    });
    expect(result.previous).toMatchObject({
      start: when(THURSDAY, 15, 0),
      end: when(THURSDAY, 15, 45),
      weekday: "Thursday",
    });
    expect(plan.highlighted()).toEqual(["e7"]);
    expect(lastEdit(harness.state(), "plan")?.summary).toBe(
      "moved Launch review to Friday 11:00",
    );
  });

  it("takes a new end when the call names one, and keeps the author the event already had", async () => {
    await open({
      events: [
        event("e7", "Launch review", THURSDAY, [15, 0], [15, 45], "Chrome"),
      ],
      seq: 7,
    });

    const result = (await run(() =>
      harness.call("plan.move_event", {
        id: "e7",
        start: when(FRIDAY, 11, 0),
        end: when(FRIDAY, 12, 30),
        as: "Claude Code",
      }),
    )) as { event: EventRow };

    expect(result.event).toMatchObject({
      end: when(FRIDAY, 12, 30),
      durationMinutes: 90,
      by: "Chrome",
    });
    expect(lastEdit(harness.state(), "plan")?.by).toBe("Claude Code");
  });

  it("refuses a move onto another event with what it collided with, unless the call allowed it", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const refused = (await run(() =>
      harness.call("plan.move_event", {
        id: "e1",
        start: when(WEDNESDAY, 11, 30),
      }),
    )) as {
      error: { code: string };
      conflicts: EventRow[];
    };
    const allowed = (await run(() =>
      harness.call("plan.move_event", {
        id: "e1",
        start: when(WEDNESDAY, 11, 30),
        allowOverlap: true,
      }),
    )) as { ok: true; event: EventRow };

    expect(refused.error.code).toBe("CONFLICT");
    expect(refused.conflicts.map((held) => held.title)).toEqual([
      "Roadmap planning",
    ]);
    expect(allowed.ok).toBe(true);
    expect(allowed.event.start).toBe(when(WEDNESDAY, 11, 30));
  });

  it("never collides with itself: a move that overlaps only where it already stood goes through", async () => {
    await open({
      events: [event("e1", "Standup", MONDAY, [9, 30], [10, 30])],
      seq: 1,
    });

    const result = (await run(() =>
      harness.call("plan.move_event", { id: "e1", start: when(MONDAY, 10, 0) }),
    )) as {
      ok: true;
      event: EventRow;
    };

    expect(result.ok).toBe(true);
    expect(result.event.start).toBe(when(MONDAY, 10, 0));
  });

  it("answers NOT_FOUND for an id the week does not hold, and changes nothing", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = await run(() =>
      harness.call("plan.move_event", { id: "e9", start: when(FRIDAY, 11, 0) }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect((result as { error: { message: string } }).error.message).toContain(
      "e1, e2, e3",
    );
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
    expect(
      harness.fake.tools().find((tool) => tool.name === "plan.move_event")
        ?.annotations,
    ).toMatchObject({
      readOnlyHint: false,
    });
  });
});

describe("Requirement: plan.delete_event asks first", () => {
  /** Calls the destructive tool and waits for its dialog, leaving the call pending. */
  async function ask(id: string): Promise<{ settled: Promise<unknown> }> {
    const settled = harness.call("plan.delete_event", { id });
    await harness.settle();
    await screen.findByText(/Take ".*" off the week\?/);
    return { settled };
  }

  it('Scenario: Declined — the standup stays and the result carries "we still need the standup"', async () => {
    await open({ events: SAMPLE, seq: 3 });
    const pending = await ask("e1");

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "we still need the standup" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "we still need the standup" },
    });
    expect(plan.events()).toHaveLength(3);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("shows the event and when it runs, and takes it off the week on a confirmation", async () => {
    await open({ events: SAMPLE, seq: 3 });
    const pending = await ask("e2");

    expect(screen.getByText("− Roadmap planning")).toBeTruthy();
    expect(screen.getByText("− Wednesday 11:00–12:30 (90 min)")).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = (await act(async () => await pending.settled)) as {
      ok: true;
      removed: EventRow;
    };
    await harness.settle();

    expect(result.removed).toMatchObject({
      id: "e2",
      title: "Roadmap planning",
      weekday: "Wednesday",
    });
    expect(plan.events().map((held) => held.id)).toEqual(["e1", "e3"]);
    expect(lastEdit(harness.state(), "plan")?.summary).toBe(
      "took Roadmap planning off the week",
    );
  });

  it("answers an id the week does not hold without asking, and changes nothing", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = await run(() =>
      harness.call("plan.delete_event", { id: "e9" }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(screen.queryByText(/off the week\?/)).toBeNull();
    expect(plan.events()).toHaveLength(3);
  });

  it("answers NOT_FOUND when the person took the event off themselves while the question was up", async () => {
    await open({ events: SAMPLE, seq: 3 });
    const pending = await ask("e1");

    act(() => {
      plan.remove("e1");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(harness.state().edits).toHaveLength(0);
  });

  it("is the pane's one consequential tool on a client that carries the hint", async () => {
    plan = fakePlan();
    harness = await mountSurfaces({
      preset: "chrome153",
      surfaces: [{ surface: plan.surface, handle: plan.handle }],
    });
    const annotations = (name: string) =>
      harness.fake.tools().find((tool) => tool.name === name)?.annotations;

    expect(annotations("plan.delete_event")).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    for (const name of [
      "plan.get",
      "plan.find_free_slot",
      "plan.add_event",
      "plan.move_event",
    ]) {
      expect(annotations(name), name).toMatchObject({
        consequentialHint: false,
      });
    }
  });
});

describe("Requirement: The calendar loads lazily in the browser only", () => {
  it("Scenario: Before ready — plan.add_event answers NOT_READY and nothing is changed", async () => {
    plan = fakePlan({ events: SAMPLE, seq: 3 });
    harness = await mountSurfaces({
      surfaces: [{ surface: plan.surface, handle: plan.handle }],
    });

    const added = await run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(THURSDAY, 15, 0),
      }),
    );
    const moved = await run(() =>
      harness.call("plan.move_event", {
        id: "e1",
        start: when(THURSDAY, 15, 0),
      }),
    );
    const deleted = await run(() =>
      harness.call("plan.delete_event", { id: "e1" }),
    );

    for (const result of [added, moved, deleted]) {
      expect(result).toMatchObject({ ok: false, error: { code: "NOT_READY" } });
    }
    expect(plan.events()).toHaveLength(3);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("answers the reads as the room's contract asks while the pane has no calendar", async () => {
    plan = fakePlan();
    harness = await mountSurfaces({
      surfaces: [{ surface: plan.surface, handle: plan.handle }],
    });

    expect(await run(() => harness.call("plan.get", {}))).toEqual({
      ready: false,
    });
    expect(await run(() => harness.call("plan.find_free_slot", {}))).toEqual({
      ready: false,
    });
  });

  it("registers all five tools in one tool set, whether the calendar has landed or not", async () => {
    await open();

    expect(harness.toolNames()).toEqual([
      "plan.add_event",
      "plan.delete_event",
      "plan.find_free_slot",
      "plan.get",
      "plan.move_event",
    ]);
    expect(harness.changes()).toBe(1);
  });
});

describe("Requirement: Invitations and clearing stay human", () => {
  it("Scenario: Withheld listed — neither name is in getTools(), and plan.get says so", async () => {
    await open({ events: SAMPLE, seq: 3 });

    const result = await read();

    expect(harness.toolNames()).not.toContain("plan.send_invites");
    expect(harness.toolNames()).not.toContain("plan.clear_week");
    expect(result.withheld).toEqual(["plan.send_invites", "plan.clear_week"]);
  });
});
