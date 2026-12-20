"use client";

// The queue: one list in lane order (in progress, in review, blocked, inbox,
// approved, done), each lane's items by priority, the done lane folded behind
// its count while work is open. The head carries a chip per linked app that filters the queue to
// it, so a person can see how much of one app's work is still open. The human
// files new items from the head; the glow on a card is the latest call's
// ctx.touched.
import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { useTouched } from "react-model-context";
import { routeLabel } from "@/lib/routes";
import { nowMs, useNow } from "@/lib/use-now";
import { useTracker, useTrackerDispatch } from "@/tracker/lib/store";
import {
  HUMAN,
  isPriority,
  itemsByStatus,
  LANES,
  PRIORITIES,
  PRIORITY_LABEL,
  PRIORITY_TITLE,
  sortQueue,
  STATUS_LABEL,
  type Item,
  type Priority,
  type Status,
} from "@/tracker/lib/tracker";
import { ItemCard } from "./ItemCard";

const GLOW_MS = 2200;

interface Glow {
  key: string;
  ids: readonly string[];
}

/** The items the most recent call passed to ctx.touched(), for about two seconds after the call marked them. */
function useGlow(): Glow | null {
  const marker = useTouched();
  const now = useNow(250, marker !== null);
  return useMemo(() => {
    if (!marker || now === 0 || now - marker.at >= GLOW_MS) return null;
    return { key: `${marker.invocationId}:${marker.at}`, ids: marker.ids };
  }, [marker, now]);
}

/** What the lane's right edge says about the agent's reach there. */
const LANE_HINT: Partial<Record<Status, string>> = {
  review: "review.* live · approve asks you",
  blocked: "blocked.* live",
  approved: "closing stays human",
  done: "reopening stays human",
};

/** One linked app and how much of its work is open. */
interface AppCount {
  app: string;
  label: string;
  open: number;
  done: number;
}

/** The linked apps in queue order of their first item, with the open and done counts of each. */
function appCounts(items: readonly Item[]): AppCount[] {
  const counts = new Map<string, AppCount>();
  for (const item of sortQueue(items)) {
    if (item.app === null) continue;
    const entry = counts.get(item.app) ?? {
      app: item.app,
      label: routeLabel(item.app),
      open: 0,
      done: 0,
    };
    if (item.status === "done") entry.done += 1;
    else entry.open += 1;
    counts.set(item.app, entry);
  }
  return [...counts.values()];
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d={open ? "M18 15l-6-6-6 6" : "M6 9l6 6 6-6"} />
  </svg>
);

export function Queue() {
  const state = useTracker();
  const dispatch = useTrackerDispatch();
  const glow = useGlow();
  const glowIds = useMemo(() => new Set(glow?.ids ?? []), [glow]);
  const now = useNow(10_000, state.items.length > 0);
  const [appFilter, setAppFilter] = useState<string | null>(null);
  const apps = useMemo(() => appCounts(state.items), [state.items]);
  const shown = useMemo(
    () =>
      appFilter === null
        ? state.items
        : state.items.filter((item) => item.app === appFilter),
    [state.items, appFilter],
  );
  const lanes = useMemo(() => itemsByStatus(shown), [shown]);
  const [doneChoice, setDoneChoice] = useState<boolean | null>(null);
  const [filing, setFiling] = useState(false);
  const open = shown.length - lanes.done.length;
  // The person's click decides the fold; until then the done lane follows the open count, so a plan
  // whose work is all finished draws its cards instead of a count over an empty queue.
  const doneOpen = doneChoice ?? open === 0;

  return (
    <section className="tk-queue" aria-label="Queue">
      <div className="tk-queue-head">
        <h2>Queue</h2>
        <span className="tk-queue-sum num">
          {open} open · {lanes.done.length} done
          <span className="tk-queue-rev"> · rev {state.revision}</span>
        </span>
        <button
          type="button"
          className="tk-new-btn"
          onClick={() => setFiling((on) => !on)}
          aria-expanded={filing}
        >
          + New item
        </button>
      </div>
      {apps.length > 0 ? (
        <div className="tk-apps" aria-label="Progress by app">
          {apps.map((entry) => (
            <button
              key={entry.app}
              type="button"
              className={`tk-app-chip ${appFilter === entry.app ? "is-on" : ""}`}
              aria-pressed={appFilter === entry.app}
              onClick={() =>
                setAppFilter((current) =>
                  current === entry.app ? null : entry.app,
                )
              }
            >
              {entry.label}{" "}
              <span className="num">
                {entry.open} open · {entry.done} done
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {filing ? (
        <NewItemForm
          onFile={(title, priority) => {
            dispatch({
              type: "create",
              title,
              priority,
              by: HUMAN,
              now: nowMs(),
            });
            setFiling(false);
          }}
          onCancel={() => setFiling(false)}
        />
      ) : null}
      {LANES.map((status) => {
        const items = lanes[status];
        if (items.length === 0) return null;
        const done = status === "done";
        const hint = LANE_HINT[status];
        return (
          <section
            key={status}
            className={`tk-lane is-${status}`}
            aria-label={STATUS_LABEL[status]}
          >
            <div className="tk-lane-head">
              {done ? (
                <button
                  type="button"
                  className="tk-lane-title tk-lane-toggle"
                  aria-expanded={doneOpen}
                  onClick={() => setDoneChoice(!doneOpen)}
                >
                  {STATUS_LABEL[status]}
                  <span className="tk-lane-count num">{items.length}</span>
                  <Chevron open={doneOpen} />
                </button>
              ) : (
                <h3 className="tk-lane-title">
                  {STATUS_LABEL[status]}
                  <span className="tk-lane-count num">{items.length}</span>
                </h3>
              )}
              {hint ? <span className="tk-lane-hint">{hint}</span> : null}
              {done ? (
                <button
                  type="button"
                  className="tk-act quiet tk-lane-archive"
                  onClick={() =>
                    dispatch({ type: "archive-done", by: HUMAN, now: nowMs() })
                  }
                >
                  Archive {items.length === 1 ? "it" : "all"}
                </button>
              ) : null}
            </div>
            {!done || doneOpen ? (
              <div className="tk-items">
                {items.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    state={state}
                    now={now}
                    glowKey={glowIds.has(item.id) ? glow!.key : null}
                    dispatch={dispatch}
                  />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </section>
  );
}

/** The human's composer for a new item: a title and a priority, into the inbox. */
function NewItemForm({
  onFile,
  onCancel,
}: {
  onFile: (title: string, priority: Priority) => void;
  onCancel: () => void;
}) {
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const priority = Number(data.get("priority"));
    if (title === "") return;
    onFile(title, isPriority(priority) ? priority : 2);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  };
  return (
    <form className="tk-new" onSubmit={onSubmit} onKeyDown={onKeyDown}>
      <input
        name="title"
        type="text"
        autoFocus
        placeholder="What needs doing?"
        aria-label="Title"
        maxLength={140}
      />
      <select name="priority" defaultValue="2" aria-label="Priority">
        {PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {PRIORITY_LABEL[priority]} · {PRIORITY_TITLE[priority]}
          </option>
        ))}
      </select>
      <button type="submit" className="tk-act primary">
        Add to inbox
      </button>
      <button type="button" className="tk-act" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
