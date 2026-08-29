// Small formatters for the queue: how long ago a note landed, and the
// sprint's countdown. Clock, duration and mmss come from the site's format.ts.
import { mmss } from "@/lib/format";
import { sprintRemainingMs, type RunningSprint } from "./tracker";

/** `just now`, `4 min ago`, `2 h ago`, `3 d ago` */
export function ago(epochMs: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - epochMs) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** `12:05` while the sprint runs, `over` once the clock ran out. */
export function sprintCountdown(sprint: RunningSprint, now: number): string {
  const remaining = sprintRemainingMs(sprint, now) ?? 0;
  return remaining > 0 ? mmss(remaining) : "over";
}
