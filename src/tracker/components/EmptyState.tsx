"use client";

// The empty queue: the build plan of this entry, the sample, or the how-to.
export interface EmptyStateProps {
  onLoadSeed: () => void;
  onLoadSample: () => void;
  onHelp: () => void;
}

export function EmptyState({
  onLoadSeed,
  onLoadSample,
  onHelp,
}: EmptyStateProps) {
  return (
    <div className="empty tk-empty" role="region" aria-label="Empty queue">
      <h2>
        An empty queue, and everything an agent can do here is already in the
        panel.
      </h2>
      <p>
        Load the build plan to see this entry’s own work as items — one per
        change of the site and of the library it is built on — or the sample to
        have items to claim, review and unblock. Your browser’s agent can file
        the first one itself with <code className="mono">item.create</code>.
        Closing stays yours either way.
      </p>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onLoadSeed}>
          Load the build plan
        </button>
        <button type="button" className="btn" onClick={onLoadSample}>
          Load sample
        </button>
        <button type="button" className="btn ghost" onClick={onHelp}>
          How to try this
        </button>
      </div>
    </div>
  );
}
