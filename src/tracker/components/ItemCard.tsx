"use client";

// One item of the queue: the priority (a select while the item is open), the
// title, the status, who holds it, the link to the app where its work happens,
// the latest note with its author and age, the blocked banner, and the human's
// buttons, one per transition validate() allows from where the item is (a note
// goes on any open item, theirs or a worker's; release and request review only
// on theirs). Closing and reopening are here and nowhere else: they are not
// tools. Actions that need a text open the card's inline field; Enter sends it,
// Escape closes it.
import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { nowMs } from "@/lib/use-now";
import { routeLabel } from "@/lib/routes";
import { ago } from "@/tracker/lib/format";
import {
  actorLabel,
  HUMAN,
  isHuman,
  isPriority,
  lastNote,
  PRIORITIES,
  PRIORITY_LABEL,
  PRIORITY_TITLE,
  STATUS_LABEL,
  validate,
  type Actor,
  type Item,
  type NoteKind,
  type TrackerAction,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { ActorGlyph } from "./Workers";

/** The human's actions that take a text; each opens the card's inline field. */
type Composed =
  "progress" | "request-review" | "request-changes" | "block" | "unblock";

const COMPOSE: Record<
  Composed,
  { label: string; placeholder: string; submit: string }
> = {
  progress: { label: "Note", placeholder: "What moved?", submit: "Add note" },
  "request-review": {
    label: "Request review",
    placeholder: "What should the reviewer look at?",
    submit: "Send to review",
  },
  "request-changes": {
    label: "Changes",
    placeholder: "What needs to change?",
    submit: "Request changes",
  },
  block: {
    label: "Block",
    placeholder: "What is it waiting on?",
    submit: "Block",
  },
  unblock: {
    label: "Unblock",
    placeholder: "What cleared it?",
    submit: "Unblock",
  },
};

const NOTE_KIND: Record<NoteKind, string> = {
  progress: "progress",
  review: "review",
  block: "blocked",
  unblock: "unblocked",
  decision: "decision",
};

/** `by` and `now` for a validation pass; validate() ignores the time. */
const PROBE = { by: HUMAN, now: 0 } as const;

/** The action the inline field sends for `kind`, with the human's text. */
function composed(
  kind: Composed,
  id: string,
  text: string,
  now: number,
): TrackerAction {
  switch (kind) {
    case "progress":
      return { type: "progress", id, text, by: HUMAN, now };
    case "request-review":
      return { type: "request-review", id, summary: text, by: HUMAN, now };
    case "request-changes":
      return { type: "request-changes", id, text, by: HUMAN, now };
    case "block":
      return { type: "block", id, reason: text, by: HUMAN, now };
    case "unblock":
      return { type: "unblock", id, text, by: HUMAN, now };
  }
}

/** The assignee chip: avatar plus label, the machine one dark and mono. */
export function ActorChip({ actor }: { actor: Actor }) {
  return (
    <span className={`tk-actor is-${actor.kind}`}>
      <i className="tk-actor-avatar" aria-hidden="true">
        <ActorGlyph actor={actor} />
      </i>
      {actorLabel(actor)}
    </span>
  );
}

export interface ItemCardProps {
  item: Item;
  /** The whole tracker, for validate(). */
  state: TrackerState;
  /** The queue's clock for the note's age; 0 before the first tick. */
  now: number;
  /** Set while the latest call's ctx.touched names this item; changes restart the glow. */
  glowKey: string | null;
  dispatch: (action: TrackerAction) => void;
}

export function ItemCard({
  item,
  state,
  now,
  glowKey,
  dispatch,
}: ItemCardProps) {
  const [composing, setComposing] = useState<Composed | null>(null);
  const id = item.id;
  const yours = isHuman(item.assignee);
  const done = item.status === "done";
  const note = lastNote(item);
  /** The blocked banner shows the reason, so the block note under it keeps only its author and age. */
  const banner = item.status === "blocked" && item.blockedReason !== null;
  const can = (action: TrackerAction): boolean => validate(state, action).ok;

  const claim = can({ type: "claim", id, ...PROBE });
  const release = yours && can({ type: "release", id, ...PROBE });
  const progress = can({ type: "progress", id, text: "?", ...PROBE });
  const requestReview =
    yours && can({ type: "request-review", id, summary: "?", ...PROBE });
  const approve = can({ type: "approve", id, ...PROBE });
  const requestChanges = can({
    type: "request-changes",
    id,
    text: "?",
    ...PROBE,
  });
  const block = can({ type: "block", id, reason: "?", ...PROBE });
  const unblock = can({ type: "unblock", id, text: "?", ...PROBE });
  const close = can({ type: "close", id, ...PROBE });
  const reopen = can({ type: "reopen", id, ...PROBE });

  const onCompose = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!composing) return;
    const text = String(
      new FormData(event.currentTarget).get("text") ?? "",
    ).trim();
    if (text === "") return;
    dispatch(composed(composing, id, text, nowMs()));
    setComposing(null);
  };
  const onComposeKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setComposing(null);
    }
  };

  const composeButton = (kind: Composed, extra = "") => (
    <button
      key={kind}
      type="button"
      className={`tk-act ${extra} ${composing === kind ? "is-open" : ""}`}
      aria-expanded={composing === kind}
      onClick={() =>
        setComposing((current) => (current === kind ? null : kind))
      }
    >
      {COMPOSE[kind].label}
    </button>
  );

  return (
    <article
      className={`tk-item is-${item.status} ${yours ? "is-yours" : ""}`}
      aria-label={`${id} · ${item.title}`}
    >
      <div
        key={glowKey ?? "rest"}
        className="tk-item-inner"
        data-touched={glowKey ?? undefined}
      >
        <div className="tk-item-row">
          {done ? (
            <span
              className={`tk-prio p${item.priority}`}
              title={PRIORITY_TITLE[item.priority]}
            >
              {PRIORITY_LABEL[item.priority]}
            </span>
          ) : (
            <select
              className={`tk-prio p${item.priority}`}
              aria-label={`Priority of ${id}`}
              title={`${PRIORITY_TITLE[item.priority]} · change the priority`}
              value={item.priority}
              onChange={(event) => {
                const priority = Number(event.target.value);
                if (isPriority(priority))
                  dispatch({
                    type: "reprioritize",
                    id,
                    priority,
                    by: HUMAN,
                    now: nowMs(),
                  });
              }}
            >
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {PRIORITY_LABEL[priority]}
                </option>
              ))}
            </select>
          )}
          <h4 className="tk-item-title">{item.title}</h4>
          <span className={`tk-status is-${item.status}`}>
            {STATUS_LABEL[item.status]}
          </span>
          <code className="tk-id">{id}</code>
        </div>
        {item.detail ? <p className="tk-item-detail">{item.detail}</p> : null}
        {banner ? (
          <div className="tk-blocked" role="note">
            <b>Blocked</b>
            <span>{item.blockedReason}</span>
          </div>
        ) : null}
        <div className="tk-item-meta">
          {item.assignee ? (
            <ActorChip actor={item.assignee} />
          ) : (
            <span className="tk-unassigned">unassigned</span>
          )}
          {/* The label comes from the site's route map, never from the link's own text. */}
          {item.app ? (
            <Link className="tk-app-link" href={item.app}>
              {routeLabel(item.app)}
            </Link>
          ) : null}
          {note ? (
            <span
              className="tk-note"
              title={`${actorLabel(note.by)} · ${note.text}`}
            >
              <b>{actorLabel(note.by)}</b>
              <span className="tk-note-kind">{NOTE_KIND[note.kind]}</span>
              {banner && note.kind === "block" ? null : (
                <span className="tk-note-text">{note.text}</span>
              )}
              <time
                className="tk-note-at num"
                dateTime={new Date(note.at).toISOString()}
              >
                {now > 0 ? ago(note.at, now) : ""}
              </time>
            </span>
          ) : (
            <span className="tk-note is-none">
              filed by <b>{actorLabel(item.createdBy)}</b>
              <time
                className="tk-note-at num"
                dateTime={new Date(item.createdAt).toISOString()}
              >
                {now > 0 ? ago(item.createdAt, now) : ""}
              </time>
            </span>
          )}
        </div>
        <div className="tk-actions">
          {claim ? (
            <button
              type="button"
              className="tk-act"
              onClick={() =>
                dispatch({ type: "claim", id, by: HUMAN, now: nowMs() })
              }
            >
              {item.assignee ? "Take over" : "Claim"}
            </button>
          ) : null}
          {progress ? composeButton("progress") : null}
          {requestReview ? composeButton("request-review") : null}
          {approve ? (
            <button
              type="button"
              className="tk-act primary"
              onClick={() =>
                dispatch({ type: "approve", id, by: HUMAN, now: nowMs() })
              }
            >
              Approve
            </button>
          ) : null}
          {requestChanges ? composeButton("request-changes") : null}
          {unblock ? composeButton("unblock", "primary") : null}
          {block ? composeButton("block") : null}
          {release ? (
            <button
              type="button"
              className="tk-act"
              onClick={() =>
                dispatch({ type: "release", id, by: HUMAN, now: nowMs() })
              }
            >
              Release
            </button>
          ) : null}
          {close ? (
            <button
              type="button"
              className={`tk-act ${item.status === "approved" ? "primary" : "quiet"}`}
              onClick={() =>
                dispatch({ type: "close", id, by: HUMAN, now: nowMs() })
              }
            >
              Close
            </button>
          ) : null}
          {reopen ? (
            <button
              type="button"
              className="tk-act quiet"
              onClick={() =>
                dispatch({ type: "reopen", id, by: HUMAN, now: nowMs() })
              }
            >
              Reopen
            </button>
          ) : null}
        </div>
        {composing ? (
          <form className="tk-compose" onSubmit={onCompose}>
            <input
              name="text"
              type="text"
              autoFocus
              placeholder={COMPOSE[composing].placeholder}
              aria-label={COMPOSE[composing].label}
              onKeyDown={onComposeKey}
            />
            <button type="submit" className="tk-act primary">
              {COMPOSE[composing].submit}
            </button>
            <button
              type="button"
              className="tk-act"
              onClick={() => setComposing(null)}
            >
              Cancel
            </button>
          </form>
        ) : null}
      </div>
    </article>
  );
}
