"use client";

// The workers strip under the header: one chip per caller of the tracker's
// tools, with the open items each holds. The human and the browser's agent
// are always there (the agent's dot pulses while a call runs); any other
// actor appears once the state has seen it create, claim or note something,
// a machine agent with the dark mono chip.
import { useAgentPresence } from "react-model-context";
import { MACHINE_HINT, SHARED_HINT } from "@/tracker/lib/catalog";
import { useTracker } from "@/tracker/lib/store";
import {
  actorKey,
  actorLabel,
  HUMAN,
  itemsHeldBy,
  seenActors,
  type Actor,
} from "@/tracker/lib/tracker";

/** The agent's mark, a sparkle. */
export const Sparkle = ({ size = 14 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9Z" />
    <path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9Z" />
  </svg>
);

/** The machine's prompt, `>_`, drawn as two strokes so it reads at avatar size. */
const Prompt = ({ size = 10 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 5l8 7-8 7" />
    <path d="M14 20h7" />
  </svg>
);

/** The avatar's glyph: the human's initial, the agent's sparkle, the machine's prompt. */
export function ActorGlyph({ actor }: { actor: Actor }) {
  if (actor.kind === "agent") return <Sparkle size={11} />;
  if (actor.kind === "machine") return <Prompt />;
  return <>Y</>;
}

export interface WorkersProps {
  /** The browser's agent, as the registry's client names it. */
  agentName: string;
}

export function Workers({ agentName }: WorkersProps) {
  const state = useTracker();
  const presence = useAgentPresence();
  const browserAgent: Actor = { kind: "agent", name: agentName };
  const browserKey = actorKey(browserAgent);
  const others = seenActors(state).filter(
    (actor) => actor.kind !== "human" && actorKey(actor) !== browserKey,
  );
  const workers = [HUMAN, browserAgent, ...others];
  const working = presence.status === "working";

  return (
    <section className="tk-workers" aria-label="Workers">
      <span className="tk-workers-label">Workers</span>
      {workers.map((actor) => {
        const key = actorKey(actor);
        const count = itemsHeldBy(state, actor).length;
        const live = key === browserKey && working;
        const title =
          actor.kind === "machine"
            ? `${actorLabel(actor)} · ${MACHINE_HINT} · holds ${count}`
            : live
              ? `${actorLabel(actor)} · running ${presence.tool} · holds ${count}`
              : `${actorLabel(actor)} · holds ${count}`;
        return (
          <span
            key={key}
            className={`tk-worker is-${actor.kind} ${live ? "is-live" : ""}`}
            title={title}
          >
            <i className="tk-worker-avatar" aria-hidden="true">
              <ActorGlyph actor={actor} />
            </i>
            <span className="tk-worker-name">{actorLabel(actor)}</span>
            <span className="tk-worker-count num">{count}</span>
            {key === browserKey ? (
              <i className="tk-worker-dot" aria-hidden="true" />
            ) : null}
          </span>
        );
      })}
      <span className="tk-workers-hint">{SHARED_HINT}</span>
    </section>
  );
}
