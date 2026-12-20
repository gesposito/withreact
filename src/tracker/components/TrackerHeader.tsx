"use client";

// The tracker's header on the site's frame: the Handoff mark, the nav between
// the products, the sprint (the declarative form the agent can fill while the
// person presses Start; a ring, a countdown and an End control while one
// runs), the WebMCP status pill, the how-to button, and the menu holding the
// one thing that stays the person's here — loading the build plan.
import { useState } from "react";
import { SiteNav } from "@/components/SiteNav";
import { StatusPill } from "@/components/StatusPill";
import { useNow } from "@/lib/use-now";
import { sprintCountdown } from "@/tracker/lib/format";
import { useTrackerDispatch, useTrackerSelector } from "@/tracker/lib/store";
import { sprintEndsAt, type TrackerState } from "@/tracker/lib/tracker";
import { SprintForm } from "./SprintForm";

const RING = 2 * Math.PI * 8;

const selectSprint = (state: TrackerState) => state.sprint;

const HandoffMark = () => (
  <svg
    className="brand-mark"
    viewBox="0 0 34 34"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="1"
      width="32"
      height="32"
      rx="8"
      fill="var(--paper)"
      stroke="var(--line)"
    />
    <path
      d="M8 12.5h14l-4-4"
      stroke="var(--human)"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M26 21.5H12l4 4"
      stroke="var(--agent)"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export interface TrackerHeaderProps {
  /** True when a registration was refused by Permissions-Policy. */
  policyBlocked: boolean;
  onHelp: () => void;
  /** Replaces the queue with the build plan; asks first when items are there. */
  onLoadSeed: () => void;
}

export function TrackerHeader({
  policyBlocked,
  onHelp,
  onLoadSeed,
}: TrackerHeaderProps) {
  return (
    <header className="top tk-top">
      <div className="brand">
        <HandoffMark />
        <span className="brand-name">withreact</span>
        <span className="eyebrow">Handoff</span>
      </div>
      <SiteNav />
      <div className="top-right">
        <SprintPill />
        <StatusPill policyBlocked={policyBlocked} />
        <button
          type="button"
          className="help-btn"
          onClick={onHelp}
          aria-label="How to try this"
        >
          ?
        </button>
        <TrackerMenu onLoadSeed={onLoadSeed} />
      </div>
    </header>
  );
}

/** The header's menu: what the person can do to the whole tracker and no tool can. */
function TrackerMenu({ onLoadSeed }: { onLoadSeed: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="tk-menu-wrap">
      <button
        type="button"
        className="help-btn tk-menu-btn"
        aria-expanded={open}
        aria-label="Tracker menu"
        onClick={() => setOpen((was) => !was)}
      >
        ⋯
      </button>
      {open ? (
        <div className="tk-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="tk-menu-item"
            onClick={() => {
              setOpen(false);
              onLoadSeed();
            }}
          >
            Load the build plan
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The sprint clock while one runs, the declarative form between sprints. */
function SprintPill() {
  const sprint = useTrackerSelector(selectSprint);
  const dispatch = useTrackerDispatch();
  const now = useNow(1000, sprint !== null);

  if (sprint === null) {
    return (
      <div className="tk-sprint" title="Sprint">
        <SprintForm />
      </div>
    );
  }

  const total = sprint.minutes * 60_000;
  const remaining = now === 0 ? total : Math.max(0, sprintEndsAt(sprint) - now);
  const fraction = remaining / total;
  return (
    <div
      className="tk-sprint is-running"
      title={`${sprint.name} · ${sprint.minutes} min`}
    >
      <svg className="timer-ring" viewBox="0 0 20 20" aria-hidden="true">
        <circle
          cx="10"
          cy="10"
          r="8"
          fill="none"
          stroke="var(--bench-2)"
          strokeWidth="3"
        />
        <circle
          cx="10"
          cy="10"
          r="8"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - fraction)}
          strokeLinecap="round"
          transform="rotate(-90 10 10)"
        />
      </svg>
      <span className="tk-sprint-label">{sprint.name}</span>
      <span className="timer-digits num" aria-live="off">
        {now === 0 ? "--:--" : sprintCountdown(sprint, now)}
      </span>
      <button
        type="button"
        className="timer-stop"
        aria-label="End the sprint"
        onClick={() => dispatch({ type: "end-sprint" })}
      >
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
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
