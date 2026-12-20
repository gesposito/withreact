"use client";

// The Plan pane's editor: a react-big-calendar week that exists only in the
// browser. The chunk lands after the room's first paint; when it does, the
// adapter goes on the pane's handle and the tools that have been registered
// since the room mounted start answering with the live week instead of
// NOT_READY.
//
// The calendar draws the list it is handed, so the week itself lives in the
// pane's own event store: the tools write it, a drag writes it, and the room
// takes it through the adapter's `getState`.
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  Calendar,
  dateFnsLocalizer,
  type Event as CalendarEvent,
} from "react-big-calendar";
import withDragAndDropDefault, {
  type EventInteractionArgs,
} from "react-big-calendar/lib/addons/dragAndDrop";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "react-big-calendar/lib/addons/dragAndDrop/styles.css";
import { SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import {
  useRoomSelector,
  useRoomStore,
  type RoomStore,
} from "@/kickoff/lib/store";
import {
  HIGHLIGHT_MS,
  useSurfaceAdapter,
  useSurfaceChanged,
  type SurfaceProps,
} from "@/kickoff/lib/surface";
import { PaneSkeleton } from "@/kickoff/components/Pane";
import {
  createPlanEventStore,
  createPlanMarkStore,
  makeEvent,
  planSlotOf,
  summaryOf,
  type PlanAdapter,
  type PlanEvent,
  type PlanEventStore,
  type PlanMarkStore,
  type PlanSlot,
} from "./adapter";
import { WORKING_HOURS, dayAt, weekStartOf } from "./schedule";
import { ScheduleForm } from "./ScheduleForm";

/**
 * The drag-and-drop addon is CommonJS, and a bundler that hands its module
 * namespace back leaves the component one level in. Reading the inner default
 * when it is there takes the component either way.
 */
const withDragAndDrop = ((
  withDragAndDropDefault as unknown as { default?: unknown }
).default ?? withDragAndDropDefault) as typeof withDragAndDropDefault;

/** How the calendar reads a local date; the week starts on Monday. */
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }),
  getDay,
  locales: { "en-US": enUS },
});

/** One event as the calendar draws it: the pane's own row, with real dates on it. */
interface PlanCalendarEvent extends CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  /** The caller that added it, when an agent did. */
  by?: string;
}

const DnDCalendar = withDragAndDrop<PlanCalendarEvent>(
  Calendar<PlanCalendarEvent>,
);

/** The pane's own id, as the room knows it. */
const PLAN = "plan" as const;

/** A local ISO string as a Date; the calendar wants dates, the week keeps strings. */
const toDate = (value: string): Date => {
  const [day, time = "00:00"] = value.split("T");
  const [year, month, date] = day.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(year, month - 1, date, hours, minutes, 0, 0);
};

/** Whatever the drag handed back — a date or a string — as a date. */
const asDate = (value: Date | string): Date =>
  value instanceof Date ? value : toDate(value);

/**
 * The event a drag or a resize leaves behind, at its new times, or null when
 * the gesture ended where it could not be read as a stretch of time. It keeps
 * its id, its title and the caller that put it there, so dragging an agent's
 * event never makes it the person's.
 */
export function droppedEvent(
  args: EventInteractionArgs<PlanCalendarEvent>,
): PlanEvent | null {
  const start = asDate(args.start);
  const end = asDate(args.end);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  )
    return null;
  return makeEvent(args.event.id, args.event.title, start, end, args.event.by);
}

export interface PlanAdapterOptions {
  /** How long the mark stays on the events a call changed. */
  markMs?: number;
}

/**
 * The adapter over a live calendar. Every method reads or writes the week at the
 * moment it is called, so an event the person dragged is in the next read
 * without a save step, and a tool's write lands on the week they are looking at.
 */
export function createPlanAdapter(
  events: PlanEventStore,
  marks: PlanMarkStore,
  weekStart: Date,
  options: PlanAdapterOptions = {},
): PlanAdapter {
  const { markMs = HIGHLIGHT_MS } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    events: () => events.events(),
    find: (id) => events.events().find((event) => event.id === id) ?? null,
    add: (event) => events.add(event),
    move: (id, next) => events.replace(id, next),
    remove: (id) => events.remove(id),
    nextId: () => events.nextId(),
    seq: () => events.seq(),
    weekStart: () => weekStart,
    // The mark is on the pane, not in the week: it comes off with the timer and
    // the stored slot carries no trace of it.
    highlight(ids) {
      if (ids.length === 0) return;
      marks.set(ids);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        marks.set([]);
      }, markMs);
    },
    dispose() {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
    },
    getState: (): PlanSlot => ({
      events: [...events.events()],
      seq: events.seq(),
    }),
    summary: () => summaryOf(events.events()),
  };
}

const selectHydrated = (state: RoomState): boolean => state.hydrated;

/** The pane's slot as the room stored it. */
const storedSlot = (store: RoomStore): PlanSlot =>
  planSlotOf(store.getState().surfaces.plan);

/**
 * The calendar itself. It opens on the slot the room stored — the pane's event
 * store holds the week from there on, so the slot is read once — and carries on
 * the counter its ids are minted from, so an event added after a reload never
 * takes an id the week already has.
 */
function PlanCalendar({ handle }: SurfaceProps) {
  const store = useRoomStore();
  const changed = useSurfaceChanged(handle);
  const [marks] = useState(createPlanMarkStore);
  // The week, its counter and the Monday it is anchored on live beside React
  // rather than in a render, so a tool reads what the person left.
  const [events] = useState(() => createPlanEventStore(storedSlot(store)));
  const [weekStart] = useState(() => weekStartOf(new Date()));
  const adapter = useMemo(
    () => createPlanAdapter(events, marks, weekStart),
    [events, marks, weekStart],
  );
  useSurfaceAdapter(handle, adapter);

  const held = useSyncExternalStore(
    events.subscribe,
    events.events,
    events.events,
  );
  const marked = useSyncExternalStore(
    marks.subscribe,
    marks.marked,
    marks.marked,
  );

  const drawn = useMemo<PlanCalendarEvent[]>(
    () =>
      held.map((event) => ({
        id: event.id,
        title: event.title,
        start: toDate(event.start),
        end: toDate(event.end),
        by: event.by,
      })),
    [held],
  );

  /** The person dragging or resizing an event: the week takes the new times, and the room hears about it. */
  const moved = useCallback(
    (args: EventInteractionArgs<PlanCalendarEvent>) => {
      const next = droppedEvent(args);
      if (next === null) return;
      events.replace(next.id, next);
      changed();
    },
    [changed, events],
  );

  // An event an agent put on the calendar carries its name; one a call just
  // changed glows for a moment. Both are classes on the event, not fields in
  // the week, so what is stored is the same either way.
  const styleOf = useCallback(
    (event: PlanCalendarEvent) => ({
      className:
        `pl-event ${event.by === undefined ? "" : "is-agents"} ${marked.includes(event.id) ? "is-touched" : ""}`.trim(),
    }),
    [marked],
  );

  return (
    <div className="pl">
      <div className="pl-calendar">
        <DnDCalendar
          localizer={localizer}
          events={drawn}
          defaultView="week"
          views={["week"]}
          date={weekStart}
          // The pane is one launch week; the toolbar would navigate out of it.
          toolbar={false}
          onNavigate={() => {}}
          min={dayAt(weekStart, 0, WORKING_HOURS.start - 1)}
          max={dayAt(weekStart, 0, WORKING_HOURS.end + 1)}
          scrollToTime={dayAt(weekStart, 0, WORKING_HOURS.start)}
          step={30}
          timeslots={2}
          draggableAccessor={() => true}
          resizable
          onEventDrop={moved}
          onEventResize={moved}
          eventPropGetter={styleOf}
        />
      </div>
      <ScheduleForm handle={handle} />
    </div>
  );
}

export default function PlanView({ handle }: SurfaceProps) {
  const hydrated = useRoomSelector(selectHydrated);
  // The room reads its key after mount; the calendar opens on what it found, so
  // it waits for that read rather than opening on an empty week and replacing it.
  if (!hydrated) return <PaneSkeleton title={SURFACE_TITLE[PLAN]} />;
  return <PlanCalendar handle={handle} />;
}

export type { PlanCalendarEvent, PlanEvent };
