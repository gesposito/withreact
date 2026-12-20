// What the tracker's tools hand back and whom they speak for: the typed
// failure a tool returns instead of throwing, the one-item success with its
// readable line, and the actor a call is attributed to (the browser's agent,
// named after the registry's client, or the machine agent a call names).
// Nothing here knows about React; TrackerTools composes these.
import type { ClientKind } from "react-model-context";
import {
  describeItem,
  findItem,
  itemView,
  type Actor,
  type ItemView,
  type TrackerState,
  type Validation,
  type ValidationCode,
} from "./tracker";

/** The codes a tracker tool answers with; `DECLINED` comes from `declined()`, `SCOPE_INACTIVE` from the registry on a sticky client. */
export type TrackerErrorCode = ValidationCode | "DECLINED" | "SCOPE_INACTIVE";

export interface TrackerFailure {
  ok: false;
  error: { code: TrackerErrorCode; message: string };
}

export const failure = (
  code: TrackerErrorCode,
  message: string,
): TrackerFailure => ({ ok: false, error: { code, message } });

/** The failure for a `validate` verdict that said no. */
export const rejected = (
  verdict: Extract<Validation, { ok: false }>,
): TrackerFailure => failure(verdict.code, verdict.message);

/** What every single-item mutation returns: the item as data, its one-line description and the tracker's revision. */
export interface ItemResult {
  ok: true;
  item: ItemView;
  /** `t3 · P1 · Blocked · Add the events(ts) index migration · You` */
  summary: string;
  revision: number;
}

/** The result for the item `id` in `state`; the item must exist (call it after a valid dispatch). */
export function itemResult(state: TrackerState, id: string): ItemResult {
  const item = findItem(state, id);
  if (!item) throw new Error(`itemResult: no item ${id} in the tracker.`);
  return {
    ok: true,
    item: itemView(item),
    summary: describeItem(item),
    revision: state.revision,
  };
}

/** The browser's agent as the tools name it: ChatGPT on the shim, Chrome on the native client, Agent anywhere else. */
export const AGENT_NAME: Record<ClientKind | "unknown", string> = {
  "chatgpt-shim": "ChatGPT",
  "chrome-native": "Chrome",
  polyfill: "Agent",
  none: "Agent",
  unknown: "Agent",
};

export const agentActor = (client: ClientKind | "unknown"): Actor => ({
  kind: "agent",
  name: AGENT_NAME[client],
});

/** A machine agent reaching the open tab through DevTools, under the name it gives. */
export const machineActor = (name: string): Actor => ({
  kind: "machine",
  name: name.trim(),
});

/** Whom a call speaks for: the machine agent named by `as` when the call gives one, otherwise the browser's agent. */
export const callerActor = (agent: Actor, as: string | undefined): Actor =>
  as !== undefined && as.trim() !== "" ? machineActor(as) : agent;
