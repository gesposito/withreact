"use client";

// The room before there is a launch in it. One control fills every pane at
// once, so a visitor — or the agent they point at the tab — has something to
// work on within a click; loading it is the person's, never a tool's.

export interface EmptyRoomProps {
  onLoadSample: () => void;
}

export function EmptyRoom({ onLoadSample }: EmptyRoomProps) {
  return (
    <section className="kk-empty" aria-label="Empty room">
      <h2>An empty launch room</h2>
      <p>
        Four panes, one tool set: a brief, a diagram, a page and a plan. Load the sample launch and point your agent at
        this tab — it can read the whole room in one call and write in every pane while you keep typing.
      </p>
      <button type="button" className="btn btn-primary" onClick={onLoadSample}>
        Load the sample launch
      </button>
    </section>
  );
}
