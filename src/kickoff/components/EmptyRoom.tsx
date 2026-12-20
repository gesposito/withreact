"use client";

// The room before there is a launch in it. One control fills every pane at
// once, so a visitor — or the agent they point at the tab — has something to
// work on within a click; loading it is the person's, never a tool's. A page
// holding one editor offers the same control and fills all four, so the other
// editors' pages hold the same launch.

export interface EmptyRoomProps {
  onLoadSample: () => void;
  /** The editor this page holds, when it holds one; the room holds all four. */
  pane?: string;
}

export function EmptyRoom({ onLoadSample, pane }: EmptyRoomProps) {
  return (
    <section className="kk-empty" aria-label="Empty room">
      <h2>An empty launch room</h2>
      {pane === undefined ? (
        <p>
          Four panes, one tool set: a brief, a diagram, a page and a plan. Load
          the sample launch and point your agent at this tab — it can read the
          whole room in one call and write in every pane while you keep typing.
        </p>
      ) : (
        <p>
          This tab is the {pane} of the launch, with the {pane} tools on it and
          nothing else. Load the sample launch — it fills all four editors, each
          on a tab of its own — and point your agent at this tab: it writes here
          while you keep typing.
        </p>
      )}
      <button type="button" className="btn btn-primary" onClick={onLoadSample}>
        Load the sample launch
      </button>
    </section>
  );
}
