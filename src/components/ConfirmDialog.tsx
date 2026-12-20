"use client";

// The in-page confirmation: the agent is asking. A native <dialog> opened with
// showModal() (no user activation needed), the tool's detail lines, a draining
// budget bar, and a reason field whose text goes back to the agent as the tool
// result. Declining is the safe answer, so it is the filled primary control,
// listed first, and what Enter in the reason field does. Confirming is a
// secondary button after it (red for a destructive tool) that only a click
// activates, and only once the dialog has been open for ARM_DELAY_MS, so a
// click already in flight when the dialog appears lands on nothing. There is no
// <form> here: no control is an implicit submit.
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AWAITING_USER_CONFIRMATION,
  type ConfirmationRequest,
} from "react-model-context";
import { splitToolName } from "@/lib/format";

/** How long the confirm button stays disabled after the dialog opens; clicks before that are ignored. */
export const ARM_DELAY_MS = 400;

/** What the dialog needs of a product's catalog entry: the badges that describe the asking tool. */
export interface ConfirmDialogEntry {
  badges: readonly string[];
}

export interface ConfirmDialogProps {
  request: ConfirmationRequest;
  /** The asking tool's catalog entry; a `destructive` badge draws the red confirm. */
  lookup?: (tool: string) => ConfirmDialogEntry | undefined;
  /** The confirm button's label per tool; "Confirm" for any other. */
  confirmLabels?: Record<string, string>;
  /** What the agent is told when the person declines without typing a reason. */
  emptyReason?: string;
}

/** One line of the request's detail: a removal, a kept line, an addition, or `before → after`. */
function DetailLine({ line }: { line: string }) {
  const trimmed = line.trim();
  if (trimmed === "") return null;
  if (trimmed.startsWith("−") || trimmed.startsWith("-"))
    return <span className="rm">{trimmed}</span>;
  if (trimmed.startsWith("=")) return <span className="keep">{trimmed}</span>;
  if (trimmed.startsWith("+")) return <span className="add">{trimmed}</span>;
  const arrow = trimmed.indexOf(" → ");
  if (arrow > 0) {
    const before = trimmed.slice(0, arrow);
    const rest = trimmed.slice(arrow + 3);
    const lastSpace = before.lastIndexOf(" ");
    const label = lastSpace >= 0 ? before.slice(0, lastSpace + 1) : "";
    const oldValue = lastSpace >= 0 ? before.slice(lastSpace + 1) : before;
    return (
      <span>
        {label}
        <s>{oldValue}</s> → {rest}
      </span>
    );
  }
  return <span>{trimmed}</span>;
}

export function ConfirmDialog({
  request,
  lookup,
  confirmLabels,
  emptyReason = "No reason given",
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [reason, setReason] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(
    Math.ceil(request.timeoutMs / 1000),
  );
  const [armed, setArmed] = useState(false);
  const expired = secondsLeft <= 0;

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.open = true;
    textarea.current?.focus();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), ARM_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  // The budget bar drains from the request's creation over its timeout, on animation frames.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const remaining = Math.max(0, request.expiresAt - Date.now());
      if (bar.current)
        bar.current.style.transform = `scaleX(${remaining / request.timeoutMs})`;
      setSecondsLeft((current) => {
        const next = Math.ceil(remaining / 1000);
        return next === current ? current : next;
      });
      if (remaining > 0) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [request]);

  const decline = () =>
    request.decline(reason.trim() === "" ? emptyReason : reason.trim());

  const confirm = () => {
    if (!armed) return;
    request.confirm();
  };

  // Enter, with or without modifiers, declines; nothing on the keyboard confirms.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    decline();
  };

  const destructive =
    lookup?.(request.tool)?.badges.includes("destructive") ?? false;
  const { namespace, method } = splitToolName(request.tool);
  const lines = (request.detail ?? "").split("\n");

  return (
    <dialog
      ref={dialog}
      className="confirm"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        decline();
      }}
    >
      <div className="dlg-eyebrow">
        <span>The agent is asking</span>
        <code className="chip">
          <em>{namespace}</em>
          {method}
        </code>
        {destructive ? <span className="chip danger">destructive</span> : null}
      </div>
      <h2 id="confirm-title">{request.title}</h2>
      {lines.some((line) => line.trim() !== "") ? (
        <div className="diff">
          {lines.map((line, i) => (
            <DetailLine key={i} line={line} />
          ))}
        </div>
      ) : null}
      <div className="clock">
        <div className="clock-row">
          <span>
            {expired
              ? "The agent has moved on"
              : "Answer before the agent moves on"}
          </span>
          <b className="num">{secondsLeft} s</b>
        </div>
        <div className="bar">
          <i ref={bar} />
        </div>
      </div>
      <div className="reason">
        <label htmlFor="confirm-reason">
          Tell the agent why{" "}
          <span>— your words go back as the tool result</span>
        </label>
        <textarea
          id="confirm-reason"
          ref={textarea}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          onKeyDown={onKeyDown}
          autoFocus
          placeholder="Not yet — we haven’t decided."
        />
      </div>
      <div className="dlg-actions">
        <button type="button" className="btn btn-primary" onClick={decline}>
          Decline with reason
        </button>
        <button
          type="button"
          className={destructive ? "btn danger" : "btn ghost"}
          disabled={!armed}
          onClick={confirm}
        >
          {confirmLabels?.[request.tool] ?? "Confirm"}
        </button>
      </div>
      <Contract expired={expired} timeoutMs={request.timeoutMs} />
    </dialog>
  );
}

function Contract({
  expired,
  timeoutMs,
}: {
  expired: boolean;
  timeoutMs: number;
}): ReactNode {
  if (expired) {
    return (
      <p className="contract">
        The agent has moved on; your answer will be relayed on its next call.
      </p>
    );
  }
  return (
    <p className="contract">
      Decline answers the call with{" "}
      <code>{'{ code: "DECLINED", reason }'}</code>. Leave it{" "}
      {Math.round(timeoutMs / 1000)} s and the agent gets{" "}
      <code>{AWAITING_USER_CONFIRMATION}</code>.
    </p>
  );
}
