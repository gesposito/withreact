"use client";

// Every call the registry recorded, newest first: what was called, who called
// it, a readable line for the arguments, how it ended and the ids it touched.
// Five states: ok, declined (a person said no), invalid (the registry or the
// tool refused), waiting on you (a confirmation dialog is open) and running.
// The product supplies the empty line and the argument formatter; the drawer
// knows nothing else about it.
import { useEffect, useRef, type ReactNode } from "react";
import {
  useAgentActivity,
  useConfirmationRequest,
  type AgentActivityEntry,
} from "react-model-context";
import { clock, duration, ellipsis, splitToolName } from "@/lib/format";
import { useNow } from "@/lib/use-now";

export interface ActivityDrawerProps {
  /** The line shown before the first call. */
  emptyText: string;
  /** The arguments column for a call. */
  describeArgs: (entry: AgentActivityEntry) => ReactNode;
  /** Below the panel's breakpoint the drawer is a strip that folds; the product owns that state. */
  narrow?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
}

const DECLINE_PREFIX = "The human declined this action: ";

type Kind = "ok" | "declined" | "invalid" | "wait" | "running";

function kindOf(entry: AgentActivityEntry): Kind {
  if (entry.status === "running")
    return entry.confirmation === "pending" ? "wait" : "running";
  if (entry.status === "ok") return "ok";
  return entry.code === "DECLINED" ? "declined" : "invalid";
}

/** The `as` identity a mutation carried, so a machine actor is named in its own row; the agent otherwise. */
export function callerOf(entry: AgentActivityEntry): string {
  try {
    const parsed: unknown = JSON.parse(entry.args);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const as = (parsed as Record<string, unknown>).as;
      if (typeof as === "string" && as.trim() !== "")
        return ellipsis(as.trim(), 24);
    }
  } catch {
    // A cut argument summary is not JSON; the caller is simply unnamed.
  }
  return "agent";
}

function describeOutcome(entry: AgentActivityEntry, kind: Kind): ReactNode {
  switch (kind) {
    case "declined": {
      const message = entry.message ?? "";
      if (message.startsWith(DECLINE_PREFIX))
        return `you said: “${message.slice(DECLINE_PREFIX.length)}”`;
      if (entry.confirmation === "timed_out")
        return "no answer in time · awaiting_user_confirmation";
      if (entry.confirmation === "unhosted")
        return "nothing to show the dialog · awaiting_user_confirmation";
      return message || "declined";
    }
    case "invalid":
      return entry.message ?? entry.code ?? "error";
    case "wait":
      return "asks first · dialog open";
    default:
      return null;
  }
}

export function ActivityDrawer({
  emptyText,
  describeArgs,
  narrow = false,
  expanded = false,
  onToggle,
}: ActivityDrawerProps) {
  const activity = useAgentActivity();
  const pending = useConfirmationRequest();
  const anyRunning = activity.some((entry) => entry.status === "running");
  const now = useNow(100, anyRunning);
  const list = useRef<HTMLDivElement>(null);
  // The feed hands entries oldest first; the drawer reads newest first.
  const rows = [...activity].reverse();

  // The newest row stays in view: it is the first one, so the list is pinned to
  // its top as rows arrive and as the strip changes size through its transition.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const pin = () => {
      element.scrollTop = 0;
    };
    const observer = new ResizeObserver(pin);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = list.current;
    if (element) element.scrollTop = 0;
  }, [activity.length]);

  return (
    <section
      className={`drawer ${expanded ? "is-expanded" : ""}`}
      aria-label="Activity"
    >
      <div className="drawer-head">
        <h3>
          Activity{" "}
          <span className="drawer-count num" aria-live="polite">
            {activity.length} call{activity.length === 1 ? "" : "s"}
          </span>
        </h3>
        <div className="legend" aria-hidden="true">
          <span>
            <i className="dot-ok" />
            ok
          </span>
          <span>
            <i className="dot-declined" />
            declined
          </span>
          <span>
            <i className="dot-invalid" />
            invalid
          </span>
          <span>
            <i className="dot-wait" />
            waiting on you
          </span>
        </div>
        {narrow && onToggle ? (
          <button
            type="button"
            className="drawer-toggle"
            onClick={onToggle}
            aria-expanded={expanded}
          >
            {expanded ? "Hide" : "Show all"}
          </button>
        ) : null}
      </div>
      <div className="calls" ref={list}>
        {rows.length === 0 ? <p className="calls-empty">{emptyText}</p> : null}
        {rows.map((entry, index) => {
          const kind = kindOf(entry);
          const isPendingRequest =
            kind === "wait" && pending !== null && pending.tool === entry.tool;
          const left =
            isPendingRequest && now > 0
              ? Math.max(0, Math.ceil((pending.expiresAt - now) / 1000))
              : null;
          const outcome = describeOutcome(entry, kind);
          const durationText =
            entry.durationMs !== null
              ? duration(entry.durationMs)
              : left !== null
                ? `${left} s left`
                : now > 0
                  ? duration(now - entry.startedAt)
                  : "…";
          const { namespace, method } = splitToolName(entry.tool);
          return (
            <div
              key={entry.id}
              className={`call ${kind}`}
              aria-live={index === 0 ? "polite" : undefined}
            >
              <span className="call-t num">{clock(entry.startedAt)}</span>
              <span className={`call-s ${kind}`}>
                <i className={`dot-${kind}`} />
                {kind === "ok" ? "ok" : null}
                {kind === "declined" ? "declined" : null}
                {kind === "invalid" ? (
                  entry.code === "INVALID_INPUT" ? (
                    "invalid input"
                  ) : (
                    <code>{entry.code ?? "error"}</code>
                  )
                ) : null}
                {kind === "wait" ? "waiting on you" : null}
                {kind === "running" ? "running" : null}
              </span>
              <span className="call-n">
                <em>{namespace}</em>
                {method}
              </span>
              <span className="call-w">{callerOf(entry)}</span>
              <span className="call-a" title={entry.message ?? entry.args}>
                {describeArgs(entry)}
                {entry.touched.length > 0 ? (
                  <> · touched {entry.touched.join(", ")}</>
                ) : null}
                {outcome ? <> · {outcome}</> : null}
              </span>
              <span className="call-d num">{durationText}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
