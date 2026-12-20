// A week with no calendar behind it: the same adapter contract over the pane's
// own event store, so the Plan's tools can be driven without react-big-calendar.
// The fake keeps the parts the tools read back — the events in order, the
// counter their ids come from and the marks — and nothing more. It is also how
// a call before the calendar loaded is tested: nothing is installed until
// `setReady(true)`.
import { SURFACE_TITLE, type SurfaceId } from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import { PlanTools } from "@/kickoff/surfaces/plan/PlanTools";
import {
  createPlanEventStore,
  createPlanMarkStore,
  emptyPlan,
  makeEvent,
  summaryOf,
  type PlanAdapter,
  type PlanEvent,
  type PlanSlot,
} from "@/kickoff/surfaces/plan/adapter";
import { dayAt, weekStartOf } from "@/kickoff/surfaces/plan/schedule";

/** Thursday 27 August 2026, 10:15: the day the fixtures are written against. */
export const NOW = new Date(2026, 7, 27, 10, 15);

/** The Monday that week starts on. */
export const WEEK_START = weekStartOf(NOW);

/** An event on a day of the visible week, at local times, the way the pane writes one. */
export const event = (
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
    dayAt(WEEK_START, day, from[0], from[1]),
    dayAt(WEEK_START, day, to[0], to[1]),
    by,
  );

/** A local time on a day of the visible week, as a caller writes one. */
export const when = (day: number, hours: number, minutes = 0): string => {
  const at = dayAt(WEEK_START, day, hours, minutes);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

/** Days of the visible week by name, for the fixtures that name one. */
export const MONDAY = 0;
export const WEDNESDAY = 2;
export const THURSDAY = 3;
export const FRIDAY = 4;

export interface FakePlan {
  /** The surface the harness mounts: the pane's real tools over this week. */
  surface: Surface;
  handle: SurfaceHandle;
  adapter: PlanAdapter;
  /** Mounts or unmounts the calendar, the way a lazily loaded View does. */
  setReady(ready: boolean): void;
  events(): readonly PlanEvent[];
  /** The person dragging an event to another time. */
  drag(
    id: string,
    day: number,
    from: [number, number],
    to: [number, number],
  ): void;
  /** The person taking an event off the calendar themselves. */
  remove(id: string): void;
  /** The ids the last call marked. */
  highlighted(): readonly string[];
  /** The slot the pane would put in the room. */
  slot(): PlanSlot;
}

export interface FakePlanOptions {
  /** The events the week starts with. */
  events?: readonly PlanEvent[];
  /** The counter the pane's ids carry on from. */
  seq?: number;
  /** The Monday the visible week starts on; the fixtures' own week by default. */
  weekStart?: Date;
  /** What `surface.sample()` puts in the pane. */
  sample?: unknown;
}

export function fakePlan(options: FakePlanOptions = {}): FakePlan {
  const id: SurfaceId = "plan";
  const weekStart = options.weekStart ?? WEEK_START;
  const store = createPlanEventStore({
    events: [...(options.events ?? [])],
    seq: options.seq ?? 0,
  });
  const marks = createPlanMarkStore();

  const adapter: PlanAdapter = {
    events: () => store.events(),
    find: (target) => store.events().find((held) => held.id === target) ?? null,
    add: (held) => store.add(held),
    move: (target, next) => store.replace(target, next),
    remove: (target) => store.remove(target),
    nextId: () => store.nextId(),
    seq: () => store.seq(),
    weekStart: () => weekStart,
    highlight: (ids) => marks.set(ids),
    dispose: () => {},
    getState: (): PlanSlot => ({
      events: [...store.events()],
      seq: store.seq(),
    }),
    summary: () => summaryOf(store.events()),
  };

  const handle = createSurfaceHandle(id);
  let uninstall: (() => void) | null = null;

  const surface: Surface = {
    id,
    title: SURFACE_TITLE[id],
    credit: {
      pane: SURFACE_TITLE[id],
      name: "react-big-calendar",
      license: "MIT",
    },
    Tools: PlanTools,
    View: () => null,
    catalog: { entries: [] },
    initial: emptyPlan,
    sample: () => options.sample ?? emptyPlan(),
  };

  return {
    surface,
    handle,
    adapter,
    setReady(ready) {
      if (ready) {
        uninstall ??= handle.ready(adapter);
        return;
      }
      uninstall?.();
      uninstall = null;
    },
    events: () => store.events(),
    drag(target, day, from, to) {
      const held = store.events().find((row) => row.id === target);
      if (held === undefined) return;
      store.replace(
        target,
        makeEvent(
          target,
          held.title,
          dayAt(weekStart, day, from[0], from[1]),
          dayAt(weekStart, day, to[0], to[1]),
          held.by,
        ),
      );
    },
    remove(target) {
      store.remove(target);
    },
    highlighted: () => marks.marked(),
    slot: () => adapter.getState(),
  };
}
