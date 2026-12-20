"use client";

// Handoff's frame on the site's grid: the tools, the header, the workers strip
// and the queue in the scrolling middle, the activity drawer below, the agent
// panel at the edge, and the three dialogs — the tool confirmation, the how-to
// and the one that guards replacing the queue with the build plan. The root
// layout's providers supply the registry and the agent layer; the page wraps
// this in the tracker's own store.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmationHost, type ToolsRegistration } from "react-model-context";
import { AgentPanel } from "react-model-context/panel";
import { ActivityDrawer } from "@/components/ActivityDrawer";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PANEL_Z_INDEX, siteLayout, siteTheme } from "@/lib/panel-config";
import { nowMs, useNarrow } from "@/lib/use-now";
import {
  catalogEntry,
  CONFIRM_LABELS,
  describeTrackerResult,
  trackerCatalog,
} from "@/tracker/lib/catalog";
import {
  fetchSeed,
  seedReplacing,
  useTrackerDispatch,
  useTrackerSelector,
  useTrackerStore,
} from "@/tracker/lib/store";
import {
  countBlocked,
  countInReview,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { ACTIVITY_EMPTY, describeTrackerArgs } from "./activity";
import { EmptyState } from "./EmptyState";
import { HowTo } from "./HowTo";
import { Queue } from "./Queue";
import { TrackerHeader } from "./TrackerHeader";
import { TrackerTools, useAgentActor } from "./TrackerTools";
import { Workers } from "./Workers";

/** How long the panel's sheet stays up after the tool count changes below 1200px. */
const SHEET_PEEK_MS = 2500;

const selectHydrated = (state: TrackerState): boolean => state.hydrated;
const selectCount = (state: TrackerState): number => state.items.length;

export function TrackerApp() {
  const store = useTrackerStore();
  const dispatch = useTrackerDispatch();
  const narrow = useNarrow();
  const agent = useAgentActor();
  // The panel's open state: the viewer's last toggle, or the panel's own default until then (open from 1200px of
  // viewport width, a closed sheet below). While it is open at 1200px and up the grid keeps a column under it.
  const [panelChoice, setPanelChoice] = useState<boolean | null>(null);
  const panelOpen = panelChoice ?? !narrow;
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [help, setHelp] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [registration, setRegistration] = useState<ToolsRegistration | null>(
    null,
  );

  const onRegistration = useCallback(
    (next: ToolsRegistration) => setRegistration(next),
    [],
  );
  const policyBlocked =
    registration !== null &&
    Object.values(registration.errors).some(
      (error) => error instanceof Error && error.name === "NotAllowedError",
    );
  const inReview = useTrackerSelector(countInReview);
  const blocked = useTrackerSelector(countBlocked);
  const hydrated = useTrackerSelector(selectHydrated);
  const count = useTrackerSelector(selectCount);
  const catalog = useMemo(
    () => trackerCatalog(inReview, blocked),
    [inReview, blocked],
  );
  const openHelp = () => setHelp(true);

  /** Puts the build plan in place of what is on the tracker; the person has already agreed. */
  const loadSeed = useCallback(async () => {
    const seed = await fetchSeed();
    if (seed === null) return;
    dispatch({ type: "hydrate", state: seedReplacing(store.getState(), seed) });
  }, [dispatch, store]);

  /** The person asked for the build plan: straight in on an empty queue, behind the dialog otherwise. */
  const askForSeed = useCallback(() => {
    if (store.getState().items.length === 0) void loadSeed();
    else setReplacing(true);
  }, [loadSeed, store]);

  return (
    <div className={`app tk-app ${panelOpen ? "has-panel" : ""}`}>
      <TrackerTools onRegistration={onRegistration} />
      <TrackerHeader
        policyBlocked={policyBlocked}
        onHelp={openHelp}
        onLoadSeed={askForSeed}
      />
      <main className="app-main tk-main" aria-label="Tracker">
        <Workers agentName={agent.name} />
        {/* The queue waits for localStorage: the server's empty tracker would flash as "0 open" or as the empty state. */}
        {!hydrated ? null : count === 0 ? (
          <EmptyState
            onLoadSeed={askForSeed}
            onLoadSample={() =>
              dispatch({
                type: "load-sample",
                now: nowMs(),
                agentName: agent.name,
              })
            }
            onHelp={openHelp}
          />
        ) : (
          <Queue />
        )}
      </main>
      <ActivityDrawer
        narrow={narrow}
        expanded={drawerExpanded}
        onToggle={() => {
          setDrawerExpanded((open) => !open);
          // The expanded strip and the sheet would overlap.
          if (narrow) setPanelChoice(false);
        }}
        emptyText={ACTIVITY_EMPTY}
        describeArgs={describeTrackerArgs}
      />
      {/* The activity section stays off: the drawer below the queue is where the tracker shows the calls. */}
      <AgentPanel
        open={panelOpen}
        onOpenChange={setPanelChoice}
        catalog={catalog}
        theme={siteTheme}
        layout={siteLayout(narrow, drawerExpanded)}
        peekOnChange={drawerExpanded ? 0 : SHEET_PEEK_MS}
        showActivity={false}
        zIndex={PANEL_Z_INDEX}
        describeResult={describeTrackerResult}
      />
      <ConfirmationHost
        render={(request) => (
          <ConfirmDialog
            key={request.id}
            request={request}
            lookup={catalogEntry}
            confirmLabels={CONFIRM_LABELS}
          />
        )}
      />
      <HowTo open={help} onClose={() => setHelp(false)} />
      <ReplaceWithSeed
        open={replacing}
        count={count}
        onCancel={() => setReplacing(false)}
        onReplace={() => {
          setReplacing(false);
          void loadSeed();
        }}
      />
    </div>
  );
}

/** Loading the build plan over a queue that has items: destructive, and the person's alone, so it asks first. */
function ReplaceWithSeed({
  open,
  count,
  onCancel,
  onReplace,
}: {
  open: boolean;
  count: number;
  onCancel: () => void;
  onReplace: () => void;
}) {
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
      className="howto tk-replace"
      ref={ref}
      onClose={onCancel}
      aria-labelledby="tk-replace-title"
    >
      <h2 id="tk-replace-title">
        Replace {count} item{count === 1 ? "" : "s"} with the build plan? No
        undo
      </h2>
      <p>
        The build plan is one item per OpenSpec change of this site and of the
        library it is built on. Loading it drops what is on the tracker now,
        including anything an agent filed in this tab.
      </p>
      <div className="dlg-actions">
        <button type="button" className="btn btn-primary" onClick={onCancel}>
          Keep what is here
        </button>
        <button type="button" className="btn danger" onClick={onReplace}>
          Load the build plan
        </button>
      </div>
    </dialog>
  );
}
