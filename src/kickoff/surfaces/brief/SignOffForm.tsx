"use client";

// The one thing in the Brief that stays the person's. Chrome registers a
// `toolname` form as a tool from the DOM, so an agent can fill the note and
// hand it back — but the signature is the press of the button, and the agent's
// submit answers `{ ok: true, filled: true }` without one. A client with no
// declarative forms sees no tool here at all, and the button still signs.
import { useSyncExternalStore } from "react";
import { useAgentSubmit } from "react-model-context/jsx";
import { clock } from "@/lib/format";
import { PERSON_NAME } from "@/kickoff/lib/surface";
import type { SurfaceHandle } from "@/kickoff/lib/surface";
import { useRoomStore } from "@/kickoff/lib/store";
import type { SignOff, SignOffStore } from "./adapter";

/** The longest note a sign-off carries. */
export const MAX_NOTE_CHARS = 200;

/** The note the form holds right now, trimmed. */
export const noteOf = (form: HTMLFormElement): string =>
  String(new FormData(form).get("note") ?? "").trim();

export interface SignOffFormProps {
  handle: SurfaceHandle;
  /** The pane's sign-off: what the form writes and the tools read. */
  signOff: SignOffStore;
}

export function SignOffForm({ handle, signOff }: SignOffFormProps) {
  const store = useRoomStore();
  const signed = useSyncExternalStore(
    signOff.subscribe,
    signOff.get,
    () => null,
  );

  /** The person's signature: the pane keeps it, and the room records who left it. */
  const sign = (note: string) => {
    const at = Date.now();
    const stamp: SignOff = { at, note };
    signOff.set(stamp);
    store.dispatch({
      type: "edit",
      surface: "brief",
      record: {
        at,
        surface: "brief",
        by: PERSON_NAME,
        summary: note === "" ? "signed the brief off" : `signed off: ${note}`,
      },
      state: handle.state(),
    });
  };

  const onSubmit = useAgentSubmit(
    // An agent's submit fills the field and stops there; what is in the form is
    // a proposal until the person presses the button.
    async () => ({ ok: true, filled: true }),
    {
      onHumanSubmit: (event) => {
        event.preventDefault();
        sign(noteOf(event.currentTarget));
      },
    },
  );

  return (
    <div className="bf-signoff">
      {signed === null ? null : (
        <p className="bf-stamp" aria-live="polite">
          <b>Signed off</b>{" "}
          <time dateTime={new Date(signed.at).toISOString()}>
            {clock(signed.at)}
          </time>
          {signed.note === "" ? null : (
            <span className="bf-stamp-note">{signed.note}</span>
          )}
        </p>
      )}
      <form
        className="bf-signoff-form"
        toolname="brief.sign_off"
        tooltitle="Sign the brief off (form)"
        tooldescription="Fills the note on the brief's sign-off; the person presses Sign off. Chrome only."
        onSubmit={onSubmit}
      >
        <input
          className="bf-note"
          name="note"
          type="text"
          maxLength={MAX_NOTE_CHARS}
          aria-label="Sign-off note"
          placeholder="Anything the team should know"
          toolparamtitle="Note"
          toolparamdescription="One line to sign the brief off with, for example what was agreed"
        />
        <button type="submit" className="btn sm bf-sign">
          Sign off
        </button>
      </form>
    </div>
  );
}
