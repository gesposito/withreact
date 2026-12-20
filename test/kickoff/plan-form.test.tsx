// Scheduling the review: the pane's one declarative form, over the week the
// tools read. An agent may fill in what the review is called, which day it
// falls on and when it starts, and hand it back; the booking is the person's
// press, and only that press puts the event on the calendar.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import {
  REVIEW_DEFAULTS,
  ScheduleForm,
  scheduleStart,
} from "@/kickoff/surfaces/plan/ScheduleForm";
import { localISO } from "@/kickoff/surfaces/plan/schedule";
import {
  MONDAY,
  THURSDAY,
  WEEK_START,
  event,
  fakePlan,
  when,
  type FakePlan,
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

/** Mounts the pane's tools beside the form itself, over a week with a calendar behind it. */
async function open(events: ReturnType<typeof event>[] = []): Promise<void> {
  plan = fakePlan({ events, seq: events.length });
  harness = await mountSurfaces({
    surfaces: [{ surface: plan.surface, handle: plan.handle }],
    children: <ScheduleForm handle={plan.handle} />,
  });
  await act(async () => {
    plan.setReady(true);
    await harness.fake.settle();
  });
}

/** What Chrome dispatches for a `toolname` form an agent filled. */
async function agentSubmit(): Promise<unknown> {
  const form = document.querySelector(
    "form[toolname='plan.schedule_review']",
  ) as HTMLFormElement;
  let answered: Promise<unknown> | undefined;
  await act(async () => {
    const submit = new Event("submit", { bubbles: true, cancelable: true });
    Object.assign(submit, {
      agentInvoked: true,
      respondWith: (result: Promise<unknown>) => {
        answered = result;
      },
    });
    form.dispatchEvent(submit);
  });
  return await act(async () => await answered);
}

/** The agent filling the three fields, the way Chrome fills them before it submits. */
const fill = (review: {
  title?: string;
  day?: string;
  time?: string;
}): void => {
  if (review.title !== undefined)
    fireEvent.change(screen.getByLabelText("Review title"), {
      target: { value: review.title },
    });
  if (review.day !== undefined)
    fireEvent.change(screen.getByLabelText("Review day"), {
      target: { value: review.day },
    });
  if (review.time !== undefined)
    fireEvent.change(screen.getByLabelText("Review time"), {
      target: { value: review.time },
    });
};

const press = async (): Promise<void> => {
  await run(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Schedule" }));
  });
};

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

describe("Requirement: Scheduling the review is a form the person submits", () => {
  it("Scenario: Agent fills, person schedules — the fields show the values before the press and plan.get lists it as the person's after", async () => {
    await open();
    fill({ title: "Launch review", day: "Thursday", time: "15:00" });

    const filled = await agentSubmit();

    expect(filled).toEqual({ ok: true, filled: true });
    expect(
      (screen.getByLabelText("Review title") as HTMLInputElement).value,
    ).toBe("Launch review");
    expect(
      (screen.getByLabelText("Review day") as HTMLSelectElement).value,
    ).toBe("Thursday");
    expect(
      (screen.getByLabelText("Review time") as HTMLInputElement).value,
    ).toBe("15:00");
    // The agent's submit is a proposal: nothing is on the calendar until the press.
    expect(await events()).toEqual([]);

    await press();

    const scheduled = await events();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]).toMatchObject({
      title: "Launch review",
      start: when(THURSDAY, 15, 0),
      end: when(THURSDAY, 16, 0),
      weekday: "Thursday",
      durationMinutes: 60,
    });
    // The person's own booking carries no agent's name.
    expect(scheduled[0].by).toBeUndefined();
  });

  it("records the booking as the person's and marks it in the pane", async () => {
    await open();

    await press();
    await harness.settle();

    expect(lastEdit(harness.state(), "plan")).toMatchObject({
      by: "You",
      summary: "scheduled Launch review on Thursday",
    });
    expect(workersOf(harness.state())).toEqual(["You"]);
    expect(plan.highlighted()).toEqual(["e1"]);
  });

  it("opens on the headline beat, so the button alone schedules it", async () => {
    await open();

    expect(
      (screen.getByLabelText("Review title") as HTMLInputElement).value,
    ).toBe(REVIEW_DEFAULTS.title);
    expect(
      (screen.getByLabelText("Review day") as HTMLSelectElement).value,
    ).toBe(REVIEW_DEFAULTS.day);
    expect(
      (screen.getByLabelText("Review time") as HTMLInputElement).value,
    ).toBe(REVIEW_DEFAULTS.time);
    expect(
      screen.getByLabelText("Review day").querySelectorAll("option"),
    ).toHaveLength(5);
  });

  it("books the day and time the person left in the fields", async () => {
    await open();
    fill({ title: "Kickoff", day: "Monday", time: "09:00" });

    await press();

    expect(await events()).toEqual([
      expect.objectContaining({
        title: "Kickoff",
        start: when(MONDAY, 9, 0),
        end: when(MONDAY, 10, 0),
        weekday: "Monday",
      }),
    ]);
  });

  it("books beside an event that is already there rather than refusing it: the person is the one asking", async () => {
    await open([event("e1", "Roadmap planning", THURSDAY, [15, 0], [16, 0])]);

    await press();

    const booked = await events();
    expect(booked.map((held) => held.title)).toEqual([
      "Roadmap planning",
      "Launch review",
    ]);
    expect(booked[1].id).toBe("e2");
  });

  it("falls back to the review's own name when the person emptied the field", async () => {
    await open();
    fill({ title: "   " });

    await press();

    expect((await events())[0].title).toBe(REVIEW_DEFAULTS.title);
  });

  it("registers no tool of its own: the form is the client's to read from the DOM", async () => {
    await open();

    expect(harness.toolNames()).not.toContain("plan.schedule_review");
    expect(
      document.querySelector("form[toolname='plan.schedule_review']"),
    ).toBeTruthy();
  });

  it("reads a day of the week and a time on it as one local start", () => {
    expect(localISO(scheduleStart(WEEK_START, "Thursday", "15:00")!)).toBe(
      when(THURSDAY, 15, 0),
    );
    // Some browsers write a seconds field into a time input; the minutes are what count.
    expect(localISO(scheduleStart(WEEK_START, "Monday", "09:30:00")!)).toBe(
      when(MONDAY, 9, 30),
    );
    expect(scheduleStart(WEEK_START, "Saturday", "15:00")).toBeNull();
    expect(scheduleStart(WEEK_START, "Thursday", "")).toBeNull();
    expect(scheduleStart(WEEK_START, "Thursday", "25:00")).toBeNull();
  });
});
