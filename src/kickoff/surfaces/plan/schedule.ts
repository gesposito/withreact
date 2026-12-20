// The scheduling the Plan pane does, as pure functions over local times: which
// Monday a week starts on, what a caller's time string means, when two spans
// collide, and which windows of a working day are still open. Nothing here
// knows about the calendar, the room or React, so the free-slot arithmetic and
// the refusals a tool answers with are proved without either.
//
// Every time is local: the plan is the launch week in the person's own day, and
// a string carries no offset in or out. Dates are built through the local
// constructor rather than by adding milliseconds, so a week that crosses a
// daylight-saving change still has nine-hour working days.

/** The days the plan schedules inside, as `Date#getDay` numbers: Monday to Friday. */
export const WORKING_DAYS: readonly number[] = [1, 2, 3, 4, 5];

/** The hours a working day is open, in local time. */
export const WORKING_HOURS = { start: 9, end: 18 } as const;

/** Working hours as a caller reads them, and the days they fall on. */
export const WORKING_HOURS_TEXT = {
  start: "09:00",
  end: "18:00",
  days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
} as const;

/** Weekday names by `Date#getDay`, as every result spells them. */
export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** How long an event lasts when the call named neither an end nor a duration. */
export const DEFAULT_DURATION_MINUTES = 60;

/** The shortest and longest an event or a window may be, in minutes. */
export const DURATION_BOUNDS = { min: 5, max: 480 } as const;

/** How many days ahead `plan.find_free_slot` may look, and how many days it looks by default. */
export const DAYS_BOUNDS = { min: 1, max: 14, default: 5 } as const;

/** How many windows `plan.find_free_slot` may answer with, and how many it answers by default. */
export const LIMIT_BOUNDS = { min: 1, max: 20, default: 5 } as const;

const MINUTE_MS = 60_000;

/** The day of the week a time falls on, spelled out. */
export const weekdayOf = (date: Date): string => WEEKDAYS[date.getDay()];

/** True while a time falls on a day the plan schedules inside. */
export const isWorkingDay = (date: Date): boolean =>
  WORKING_DAYS.includes(date.getDay());

/** The Monday 00:00 of the week `now` falls in; Sunday belongs to the week it ends. */
export function weekStartOf(now: Date): Date {
  // getDay() is 0 on Sunday, so Monday is 0 days back and Sunday is 6.
  const back = (now.getDay() + 6) % 7;
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - back,
    0,
    0,
    0,
    0,
  );
}

/** A local time `days` days on from `from`'s own midnight, at `hours`:`minutes`. */
export const dayAt = (
  from: Date,
  days: number,
  hours: number,
  minutes = 0,
): Date =>
  new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate() + days,
    hours,
    minutes,
    0,
    0,
  );

/** The local midnight of the day a time falls on. */
export const startOfDay = (date: Date): Date => dayAt(date, 0, 0);

const pad = (value: number): string => String(value).padStart(2, "0");

/** A local time as every result spells it: ISO 8601 to the minute, with no offset. */
export const localISO = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** The zone the browser is in, as `plan.get` reports it. */
export function localTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    // A browser with no zone database still schedules; it just cannot name the zone.
    return "";
  }
}

/** A day on its own, or a day and a time: what a caller may write, and nothing else. */
const WHEN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * The local time a caller's string names, or null when it names none. Only
 * local ISO 8601 without an offset is read: a string carrying `Z` or `+02:00`
 * would put an event an hour from where the person reads it, so it is refused
 * rather than guessed at. A day with no time is that day's midnight.
 */
export function parseWhen(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = WHEN.exec(value.trim());
  if (match === null) return null;
  const [, year, month, day, hours = "0", minutes = "0", seconds = "0"] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours),
    Number(minutes),
    Number(seconds),
    0,
  );
  // A day the calendar does not have — the 31st of a 30-day month, the 29th of
  // February in a common year — rolls into the next month rather than failing,
  // so the roll is what says the caller named a day that does not exist.
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  )
    return null;
  if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59)
    return null;
  return date;
}

/** A stretch of time: where it starts and where it ends. */
export interface Span {
  start: Date;
  end: Date;
}

/** How many minutes a span lasts, rounded to the minute. */
export const minutesOf = (span: Span): number =>
  Math.round((span.end.getTime() - span.start.getTime()) / MINUTE_MS);

/**
 * True while two spans share any time at all. Spans that only touch — one ends
 * where the next starts — do not overlap, so back-to-back events sit together
 * on the calendar without either refusing the other.
 */
export const overlaps = (a: Span, b: Span): boolean =>
  a.start < b.end && b.start < a.end;

/** Earliest first, so a day's busy spans are walked in the order they happen. */
export const byStart = (a: Span, b: Span): number =>
  a.start.getTime() - b.start.getTime();

/** One window of a working day nothing is booked in. */
export interface FreeSlot {
  start: string;
  end: string;
  weekday: string;
  minutes: number;
}

export interface FreeSlotOptions {
  /** Nothing before this is offered; the working day is clipped to it. */
  from: Date;
  /** How many days on from `from` are looked at, weekends included but never open. */
  days: number;
  /** The shortest window worth answering with. */
  durationMinutes: number;
  /** How many windows to answer with. */
  limit: number;
}

/**
 * The windows of the working days from `from` that fit `durationMinutes` and
 * hold none of `busy`, chronologically. A day the plan does not schedule inside
 * is open for nothing; a day already under way starts at `from` rather than at
 * nine, so no window is offered in the past.
 */
export function freeSlots(
  busy: readonly Span[],
  options: FreeSlotOptions,
): FreeSlot[] {
  const { from, days, durationMinutes, limit } = options;
  const found: FreeSlot[] = [];

  const keep = (start: Date, end: Date): void => {
    if (found.length >= limit) return;
    const minutes = minutesOf({ start, end });
    if (minutes < durationMinutes) return;
    found.push({
      start: localISO(start),
      end: localISO(end),
      weekday: weekdayOf(start),
      minutes,
    });
  };

  for (let day = 0; day < days && found.length < limit; day += 1) {
    const open = dayAt(from, day, WORKING_HOURS.start);
    if (!isWorkingDay(open)) continue;
    const close = dayAt(from, day, WORKING_HOURS.end);
    let cursor = open < from ? from : open;
    if (cursor >= close) continue;

    for (const span of busy
      .filter((held) => held.start < close && held.end > cursor)
      .sort(byStart)) {
      if (found.length >= limit) break;
      if (span.start > cursor)
        keep(cursor, span.start < close ? span.start : close);
      if (span.end > cursor) cursor = span.end;
      if (cursor >= close) break;
    }
    if (cursor < close) keep(cursor, close);
  }

  return found;
}
