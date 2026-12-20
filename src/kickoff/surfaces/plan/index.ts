"use client";

// The Plan as the room mounts it: tools that register with the room, a calendar
// that arrives as its own chunk once the browser has painted, the rows the
// panel draws for the pane, and the week a launch starts from.
import dynamic from "next/dynamic";
import { SURFACE_TITLE } from "@/kickoff/lib/room";
import type { Surface } from "@/kickoff/lib/surface";
import { PLAN_WITHHELD, emptyPlan, samplePlan } from "./adapter";
import { PlanTools } from "./PlanTools";
import { REVIEW_DEFAULTS } from "./ScheduleForm";
import { dayAt, localISO, weekStartOf } from "./schedule";

// The react-big-calendar bundle is never part of the room's first load and never
// renders on the server; the pane holds its place with the room's skeleton until
// it lands.
const PlanView = dynamic(() => import("./PlanView"), { ssr: false });

/**
 * The Monday the panel's samples are written against. This module is the
 * browser's, so it is read when the page loads and the console's first call
 * lands in the week the person is looking at rather than in a week the build
 * was made in.
 */
const WEEK = weekStartOf(new Date());

/** A local time on a day of that week, for a sample argument. */
const sampleTime = (day: number, hours: number, minutes = 0): string =>
  localISO(dayAt(WEEK, day, hours, minutes));

/** Thursday and Friday of the launch week, the days the headline beat runs on. */
const THURSDAY = 3;
const FRIDAY = 4;

export const planSurface: Surface = {
  id: "plan",
  title: SURFACE_TITLE.plan,
  credit: {
    pane: SURFACE_TITLE.plan,
    name: "react-big-calendar",
    license: "MIT",
    href: "https://github.com/bigcalendar/react-big-calendar",
  },
  Tools: PlanTools,
  View: PlanView,
  catalog: {
    entries: [
      { name: "plan.get", badges: ["read-only"], sample: {} },
      {
        name: "plan.find_free_slot",
        badges: ["read-only"],
        sample: { durationMinutes: 45, from: sampleTime(THURSDAY, 9), days: 1 },
      },
      {
        name: "plan.add_event",
        badges: [],
        sample: {
          title: "Launch review",
          start: sampleTime(THURSDAY, 15),
          durationMinutes: 45,
        },
      },
      {
        name: "plan.move_event",
        badges: [],
        sample: { id: "e2", start: sampleTime(FRIDAY, 11) },
      },
      {
        name: "plan.delete_event",
        badges: ["asks-you", "destructive"],
        sample: { id: "e1" },
      },
      {
        name: "plan.schedule_review",
        badges: ["form"],
        sample: { ...REVIEW_DEFAULTS },
      },
    ],
    withheld: [...PLAN_WITHHELD],
  },
  initial: emptyPlan,
  // The sample launch's week is placed against the Monday of the week the person
  // loads it in, so the demo reads the same whichever week it is run.
  sample: () => samplePlan(new Date()),
};
