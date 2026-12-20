"use client";

// Starting over empties every pane and removes the room's key, so it asks
// first. No tool opens this dialog: `kickoff.reset` is never registered, and
// the panel lists it as withheld — starting over stays the person's.
import { useEffect, useRef } from "react";

export interface StartOverDialogProps {
  open: boolean;
  /** The launch about to go, for the question. */
  launchName: string | null;
  onCancel: () => void;
  onStartOver: () => void;
}

export function StartOverDialog({
  open,
  launchName,
  onCancel,
  onStartOver,
}: StartOverDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) {
      if (typeof element.showModal === "function") element.showModal();
      else element.open = true;
    } else if (!open && element.open) {
      if (typeof element.close === "function") element.close();
      else element.open = false;
    }
  }, [open]);

  return (
    <dialog
      className="howto kk-start-over"
      ref={ref}
      onClose={onCancel}
      aria-labelledby="kk-start-over-title"
    >
      <h2 id="kk-start-over-title">
        Start over{launchName === null ? "" : ` on ${launchName}`}? No undo
      </h2>
      <p>
        Every pane is emptied and the room&rsquo;s saved state is removed from
        this browser, including anything an agent wrote in this tab.
      </p>
      <div className="dlg-actions">
        <button type="button" className="btn btn-primary" onClick={onCancel}>
          Keep this launch
        </button>
        <button type="button" className="btn danger" onClick={onStartOver}>
          Empty the room
        </button>
      </div>
    </dialog>
  );
}
