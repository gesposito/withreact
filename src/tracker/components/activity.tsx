"use client";

// The activity drawer's arguments column for the tracker's tools: item ids,
// machine names and app links as mono chips, titles and notes quoted,
// priorities and sprint minutes as they are. The drawer itself is the site's,
// and so are the parts around this one — the ids the call touched and how it
// ended — which is why neither appears here.
import type { ReactNode } from "react";
import type { AgentActivityEntry } from "react-model-context";
import { ellipsis } from "@/lib/format";

export const ACTIVITY_EMPTY =
  "No calls yet. Ask the agent to look at the tracker, or run a tool from the panel.";

const parseArgs = (raw: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

const QUOTED = ["text", "summary", "reason"] as const;

export function describeTrackerArgs(entry: AgentActivityEntry): ReactNode {
  const args = parseArgs(entry.args) ?? {};
  const parts: ReactNode[] = [];
  const push = (node: ReactNode) =>
    parts.push(
      <span key={parts.length}>
        {parts.length > 0 ? " · " : ""}
        {node}
      </span>,
    );
  if (entry.tool === "tracker.snapshot") push("snapshot");
  if (entry.tool === "blocked.list") push("list");
  if (typeof args.id === "string") push(<code>{args.id}</code>);
  if (typeof args.title === "string") push(`“${ellipsis(args.title, 36)}”`);
  if (typeof args.app === "string")
    push(
      args.app === "" ? "link removed" : <code>{ellipsis(args.app, 32)}</code>,
    );
  if (typeof args.priority === "number" || typeof args.priority === "string")
    push(`P${args.priority}`);
  if (typeof args.as === "string")
    push(
      <>
        as <code>{args.as}</code>
      </>,
    );
  for (const key of QUOTED) {
    const value = args[key];
    if (typeof value === "string") push(`“${ellipsis(value, 40)}”`);
  }
  if (typeof args.name === "string") push(`“${ellipsis(args.name, 24)}”`);
  if (typeof args.minutes === "number" || typeof args.minutes === "string")
    push(`${args.minutes} min`);
  if (parts.length === 0 && entry.args && entry.args !== "{}")
    push(<code>{ellipsis(entry.args, 60)}</code>);
  return parts;
}
