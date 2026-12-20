// The Plan's adapter: everything the pane's tools do to the week, said in event
// ids and local times rather than in the calendar. The tools hold the adapter
// through the room's surface handle and never import react-big-calendar, so a
// test can drive them over an in-memory week and the calendar can change
// underneath without touching a tool.
//
// The events are the pane's, not the calendar's: react-big-calendar draws the
// list it is handed, so the list lives in the store below, the calendar renders
// from it, and the room takes it through `getState()`. This module keeps the
// contract, the pure reads over a week and that store.
import type { PanelWithheld } from "react-model-context/panel";
import { SNAPSHOT_BOUNDS, type PlanSummary } from "@/kickoff/lib/snapshot";
import type { SurfaceAdapter } from "@/kickoff/lib/surface";
import {
  DEFAULT_DURATION_MINUTES,
  byStart,
  dayAt,
  localISO,
  minutesOf,
  parseWhen,
  weekStartOf,
  weekdayOf,
  type Span,
} from "./schedule";

export type { PlanSummary };

/** How many events the pane's summary carries; the visible week is in `plan.get`. */
export const MAX_SUMMARY_EVENTS = SNAPSHOT_BOUNDS.events;

/**
 * What the pane never registers, with the reason each stays the person's. The
 * tools name it in `plan.get` and the panel lists it, so an agent reads the
 * same two lines whether it looks at the page or at the read.
 */
export const PLAN_WITHHELD: readonly PanelWithheld[] = [
  { name: "plan.send_invites", why: "inviting people stays human" },
  { name: "plan.clear_week", why: "a whole week is never one call" },
];

/** The withheld names, as `plan.get` reports them. */
export const PLAN_WITHHELD_NAMES: readonly string[] = PLAN_WITHHELD.map(
  (entry) => entry.name,
);

/** One event as the week holds it: local ISO times, and the caller that put it there. */
export interface PlanEvent {
  id: string;
  title: string;
  /** Local ISO 8601 without offset, to the minute. */
  start: string;
  end: string;
  /** The caller that added it, when an agent did. */
  by?: string;
}

/** One event as a caller reads it. */
export interface PlanEventRow {
  id: string;
  title: string;
  start: string;
  end: string;
  weekday: string;
  durationMinutes: number;
  by?: string;
}

/** The pane's slot in the room: the week's events and the counter their ids are minted from. */
export interface PlanSlot {
  events: PlanEvent[];
  seq: number;
}

/** The week the pane draws: its Monday and the Monday after it. */
export interface PlanRange {
  start: string;
  end: string;
}

export interface PlanAdapter extends SurfaceAdapter {
  /** The week's events right now, earliest first. */
  events(): readonly PlanEvent[];
  /** The event under `id`, or null when the week holds none. */
  find(id: string): PlanEvent | null;
  /** Puts an event in the week. */
  add(event: PlanEvent): void;
  /** Puts `next` where the event under `id` was, and answers what stood there. */
  move(id: string, next: PlanEvent): PlanEvent | null;
  /** Takes the event under `id` out, and answers what it was. */
  remove(id: string): PlanEvent | null;
  /** The next event id, never one the week already holds; moves the counter the pane persists. */
  nextId(): string;
  /** The counter event ids are minted from. */
  seq(): number;
  /** The Monday the visible week starts on. */
  weekStart(): Date;
  /** Drops the mark timer; the View calls it when its calendar goes. */
  dispose(): void;
  getState(): PlanSlot;
  summary(): PlanSummary;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The span an event covers, or null when either of its times cannot be read. */
export function spanOf(event: PlanEvent): Span | null {
  const start = parseWhen(event.start);
  const end = parseWhen(event.end);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

/** The events that can be placed on a day, as spans, in the order they happen. */
export const spansOf = (events: readonly PlanEvent[]): Span[] =>
  events
    .map(spanOf)
    .filter((span): span is Span => span !== null)
    .sort(byStart);

/** Earliest first; two events starting together keep the order they were added in. */
export const sortEvents = (events: readonly PlanEvent[]): PlanEvent[] =>
  [...events].sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : 0,
  );

/** One event as a caller reads it: its times, the day it falls on and how long it lasts. */
export function describeEvent(event: PlanEvent): PlanEventRow {
  const span = spanOf(event);
  const row: PlanEventRow = {
    id: event.id,
    title: event.title,
    start: event.start,
    end: event.end,
    weekday: span === null ? "" : weekdayOf(span.start),
    durationMinutes: span === null ? 0 : minutesOf(span),
  };
  if (event.by !== undefined && event.by !== "") row.by = event.by;
  return row;
}

/** An event, whatever the stored value turned out to be. */
function eventOf(value: unknown): PlanEvent | null {
  if (!isRecord(value)) return null;
  const { id, title, start, end, by } = value;
  if (typeof id !== "string" || id === "") return null;
  if (
    typeof title !== "string" ||
    typeof start !== "string" ||
    typeof end !== "string"
  )
    return null;
  const event: PlanEvent = { id, title, start, end };
  if (typeof by === "string" && by !== "") event.by = by;
  // An event whose times cannot be read would sit on no day and move nowhere.
  return spanOf(event) === null ? null : event;
}

/** The tail a minted id carries: the number in `e${n}`. */
const ID_SUFFIX = /^e(\d+)$/;

/** The number an event id ends on, or 0 for an id this pane did not mint. */
function suffixOf(id: string): number {
  const match = ID_SUFFIX.exec(id);
  if (match === null) return 0;
  const number = Number(match[1]);
  return Number.isSafeInteger(number) ? number : 0;
}

/** The counter a week demands: never behind the highest number the ids in it carry. */
export function seqFor(events: readonly PlanEvent[], stored: number): number {
  const floor = Number.isFinite(stored) ? Math.max(0, Math.floor(stored)) : 0;
  return events.reduce(
    (highest, event) => Math.max(highest, suffixOf(event.id)),
    floor,
  );
}

/** The pane's slot as it was stored, whatever the stored value turned out to be. */
export function planSlotOf(value: unknown): PlanSlot {
  if (!isRecord(value)) return { events: [], seq: 0 };
  const kept = Array.isArray(value.events)
    ? value.events
        .map(eventOf)
        .filter((event): event is PlanEvent => event !== null)
    : [];
  // Two events under one id would answer every tool keyed by that id at once,
  // so the first one under a name is the one the week keeps.
  const seen = new Set<string>();
  const once: PlanEvent[] = [];
  for (const event of kept) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    once.push(event);
  }
  const events = sortEvents(once);
  const stored =
    typeof value.seq === "number" && Number.isFinite(value.seq)
      ? Math.max(0, Math.floor(value.seq))
      : 0;
  return { events, seq: seqFor(events, stored) };
}

/** What the pane reports to the room: the week's events, cut to the room's bound. */
export const summaryOf = (events: readonly PlanEvent[]): PlanSummary => ({
  events: sortEvents(events)
    .slice(0, MAX_SUMMARY_EVENTS)
    .map((event) => ({ id: event.id, title: event.title, start: event.start })),
});

/** The week the pane draws, as `plan.get` names it: its Monday and the Monday after. */
export const rangeOf = (weekStart: Date): PlanRange => ({
  start: localISO(weekStart),
  end: localISO(dayAt(weekStart, 7, 0)),
});

/** True while an event falls inside the week the pane draws. */
export function inWeek(event: PlanEvent, weekStart: Date): boolean {
  const span = spanOf(event);
  if (span === null) return false;
  const close = dayAt(weekStart, 7, 0);
  return span.start < close && span.end > weekStart;
}

/** An event that runs `durationMinutes` from `start`, or to `end` when a call named one. */
export function makeEvent(
  id: string,
  title: string,
  start: Date,
  end: Date,
  by?: string,
): PlanEvent {
  const event: PlanEvent = {
    id,
    title,
    start: localISO(start),
    end: localISO(end),
  };
  if (by !== undefined && by !== "") event.by = by;
  return event;
}

/** Where an event ends when the call named a duration rather than an end. */
export const endFrom = (
  start: Date,
  durationMinutes: number = DEFAULT_DURATION_MINUTES,
): Date => new Date(start.getTime() + durationMinutes * 60_000);

// ---- what the sample launch puts in the week ---------------------------------

/** The three events a launch week opens on, as day offsets from its Monday. */
const SAMPLE_EVENTS: ReadonlyArray<{
  title: string;
  day: number;
  from: [number, number];
  to: [number, number];
}> = [
  { title: "Standup", day: 0, from: [9, 30], to: [10, 0] },
  { title: "Roadmap planning", day: 2, from: [11, 0], to: [12, 30] },
  { title: "Ship review", day: 4, from: [15, 0], to: [16, 0] },
];

/**
 * The week the sample launch opens on, placed against the Monday of the week
 * the room was opened in, so the demo reads the same whichever week it is run.
 * Thursday is left clear: it is the day the headline beat schedules into.
 */
export function samplePlan(now: Date = new Date()): PlanSlot {
  const monday = weekStartOf(now);
  const events = SAMPLE_EVENTS.map((sample, index) =>
    makeEvent(
      `e${index + 1}`,
      sample.title,
      dayAt(monday, sample.day, sample.from[0], sample.from[1]),
      dayAt(monday, sample.day, sample.to[0], sample.to[1]),
    ),
  );
  return { events, seq: events.length };
}

/** The week a launch starts from when the room has none stored: nothing booked. */
export const emptyPlan = (): PlanSlot => ({ events: [], seq: 0 });

// ---- what the pane holds beside the calendar ---------------------------------

/**
 * The week's events and the counter their ids are minted from, held outside
 * React. The adapter reads them at the moment of a call rather than at the
 * render that installed it, and the calendar draws them through
 * `useSyncExternalStore`.
 */
export interface PlanEventStore {
  events(): readonly PlanEvent[];
  seq(): number;
  /** Moves the counter and answers an id the week does not already hold. */
  nextId(): string;
  add(event: PlanEvent): void;
  replace(id: string, next: PlanEvent): PlanEvent | null;
  remove(id: string): PlanEvent | null;
  subscribe(listener: () => void): () => void;
}

export function createPlanEventStore(
  slot: PlanSlot = emptyPlan(),
): PlanEventStore {
  let events = sortEvents(slot.events);
  let seq = seqFor(events, slot.seq);
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  const at = (id: string): number =>
    events.findIndex((event) => event.id === id);

  return {
    events: () => events,
    seq: () => seq,
    nextId() {
      const taken = new Set(events.map((event) => event.id));
      seq += 1;
      // The counter only ever climbs, so this leaves the taken ids behind for good.
      while (taken.has(`e${seq}`)) seq += 1;
      return `e${seq}`;
    },
    add(event) {
      events = sortEvents([...events, event]);
      notify();
    },
    replace(id, next) {
      const index = at(id);
      if (index < 0) return null;
      const previous = events[index];
      const kept = [...events];
      kept[index] = next;
      events = sortEvents(kept);
      notify();
      return previous;
    },
    remove(id) {
      const index = at(id);
      if (index < 0) return null;
      const previous = events[index];
      events = events.filter((event) => event.id !== id);
      notify();
      return previous;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The marks a call leaves on the events it changed, as the calendar reads them. */
export interface PlanMarkStore {
  marked(): readonly string[];
  set(ids: readonly string[]): void;
  subscribe(listener: () => void): () => void;
}

export function createPlanMarkStore(): PlanMarkStore {
  let marks: readonly string[] = [];
  const listeners = new Set<() => void>();
  return {
    marked: () => marks,
    set(ids) {
      marks = [...ids];
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
