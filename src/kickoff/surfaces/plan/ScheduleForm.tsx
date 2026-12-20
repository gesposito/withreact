"use client";

// The one thing in the Plan that stays the person's press. Chrome registers a
// `toolname` form as a tool from the DOM, so an agent can fill in what the
// review is called, which day it falls on and when it starts, and hand it back
// — but the booking is the press of the button, and the agent's submit answers
// `{ ok: true, filled: true }` without one. A client with no declarative forms
// sees no tool here at all, and the button still schedules.
import { useAgentSubmit } from "react-model-context/jsx";
import {
  PERSON_NAME,
  adapterOf,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import { useRoomStore } from "@/kickoff/lib/store";
import { endFrom, makeEvent, type PlanAdapter } from "./adapter";
import { DEFAULT_DURATION_MINUTES, dayAt } from "./schedule";
import { MAX_TITLE_CHARS } from "./PlanTools";

/** The days the form offers, in the order they fall from the week's Monday. */
export const SCHEDULE_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
] as const;

export type ScheduleDay = (typeof SCHEDULE_DAYS)[number];

/** What the form opens on: the headline beat, ready for the person's press. */
export const REVIEW_DEFAULTS = {
  title: "Launch review",
  day: "Thursday",
  time: "15:00",
} as const;

/** A time as the field writes it, hours and minutes; a browser adding seconds is read the same. */
const TIME = /^(\d{1,2}):(\d{2})/;

/** The local start a day of the week and a time on it name, or null when the field holds neither. */
export function scheduleStart(
  weekStart: Date,
  day: string,
  time: string,
): Date | null {
  const offset = SCHEDULE_DAYS.indexOf(day as ScheduleDay);
  const match = TIME.exec(time.trim());
  if (offset < 0 || match === null) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return dayAt(weekStart, offset, hours, minutes);
}

/** What the form holds right now, trimmed. */
export const reviewOf = (
  form: HTMLFormElement,
): { title: string; day: string; time: string } => {
  const data = new FormData(form);
  const title = String(data.get("title") ?? "").trim();
  return {
    title:
      title === "" ? REVIEW_DEFAULTS.title : title.slice(0, MAX_TITLE_CHARS),
    day: String(data.get("day") ?? REVIEW_DEFAULTS.day),
    time: String(data.get("time") ?? REVIEW_DEFAULTS.time),
  };
};

export interface ScheduleFormProps {
  handle: SurfaceHandle;
}

export function ScheduleForm({ handle }: ScheduleFormProps) {
  const store = useRoomStore();

  /** The person's booking: the event goes on the week, and the room records who put it there. */
  const schedule = (title: string, day: string, time: string) => {
    const plan = adapterOf<PlanAdapter>(handle);
    if (plan === null) return;
    const start = scheduleStart(plan.weekStart(), day, time);
    if (start === null) return;
    const event = makeEvent(
      plan.nextId(),
      title,
      start,
      endFrom(start, DEFAULT_DURATION_MINUTES),
    );
    plan.add(event);
    plan.highlight([event.id]);
    store.dispatch({
      type: "edit",
      surface: "plan",
      record: {
        at: Date.now(),
        surface: "plan",
        by: PERSON_NAME,
        summary: `scheduled ${title} on ${day}`,
      },
      state: handle.state(),
    });
  };

  const onSubmit = useAgentSubmit(
    // An agent's submit fills the fields and stops there; what is in the form is
    // a proposal until the person presses the button.
    async () => ({ ok: true, filled: true }),
    {
      onHumanSubmit: (event) => {
        event.preventDefault();
        const review = reviewOf(event.currentTarget);
        schedule(review.title, review.day, review.time);
      },
    },
  );

  return (
    <form
      className="pl-schedule"
      toolname="plan.schedule_review"
      tooltitle="Schedule the review (form)"
      tooldescription="Fills the review's name, day and time on the plan; the person presses Schedule. Chrome only."
      onSubmit={onSubmit}
    >
      <input
        className="pl-title"
        name="title"
        type="text"
        defaultValue={REVIEW_DEFAULTS.title}
        maxLength={MAX_TITLE_CHARS}
        aria-label="Review title"
        toolparamtitle="Title"
        toolparamdescription="What the review is called on the calendar"
      />
      <select
        className="pl-day"
        name="day"
        defaultValue={REVIEW_DEFAULTS.day}
        aria-label="Review day"
        toolparamtitle="Day"
        toolparamdescription="Which day of the week it falls on, Monday to Friday"
      >
        {SCHEDULE_DAYS.map((day) => (
          <option key={day} value={day}>
            {day}
          </option>
        ))}
      </select>
      <input
        className="pl-time"
        name="time"
        type="time"
        defaultValue={REVIEW_DEFAULTS.time}
        aria-label="Review time"
        toolparamtitle="Time"
        toolparamdescription="When it starts, as a local time such as 15:00; it runs for an hour"
      />
      <button type="submit" className="btn sm pl-book">
        Schedule
      </button>
    </form>
  );
}
