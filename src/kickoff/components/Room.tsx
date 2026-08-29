"use client";

// The launch room: one header, one pane per surface, one attribution footer and
// the agent panel at the edge. The room is the frame; every pane is a surface
// module that brings its own tools, its own editor and its own summary, and
// they all register in the one commit that mounts the room. The root layout's
// providers supply the registry and the agent layer.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmationHost, DECLINED_BY_USER } from "react-model-context";
import { AgentPanel } from "react-model-context/panel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PANEL_Z_INDEX, siteTheme } from "@/lib/panel-config";
import { useNarrow } from "@/lib/use-now";
import { kickoffCatalog, kickoffLayout } from "@/kickoff/lib/catalog";
import { isEmptyRoom, isSurfaceId, SURFACE_TITLE, type RoomLayout, type RoomState, type SurfaceId } from "@/kickoff/lib/room";
import { useRoomDispatch, useRoomSelector } from "@/kickoff/lib/store";
import { useSurfaceHandles, type Surface } from "@/kickoff/lib/surface";
import { SURFACES } from "@/kickoff/surfaces";
import { EmptyRoom } from "./EmptyRoom";
import { RoomFooter } from "./RoomFooter";
import { RoomGrid } from "./RoomGrid";
import { RoomHeader } from "./RoomHeader";
import { RoomTools } from "./RoomTools";
import { StartOverDialog } from "./StartOverDialog";

/** How long the panel's sheet stays up after the tool count changes below 1200px. */
const SHEET_PEEK_MS = 2500;

const selectLaunchName = (state: RoomState): string | null => state.launch?.name ?? null;
const selectFocused = (state: RoomState): RoomState["focused"] => state.focused;
const selectEmpty = (state: RoomState): boolean => isEmptyRoom(state);
const selectHydrated = (state: RoomState): boolean => state.hydrated;
const selectLayout = (state: RoomState): RoomLayout => state.layout;
const selectPulse = (state: RoomState): RoomState["pulse"] => state.pulse;

/** `/kickoff#page` from a tracker item lands on the Page pane. */
const fragmentSurface = (): SurfaceId | null => {
  const hash = typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "");
  return isSurfaceId(hash) ? hash : null;
};

export interface RoomProps {
  /** The panes to show; the build's own surfaces by default. */
  surfaces?: readonly Surface[];
}

export function Room({ surfaces = SURFACES }: RoomProps = {}) {
  const narrow = useNarrow();
  const dispatch = useRoomDispatch();
  const handles = useSurfaceHandles(surfaces);
  const launchName = useRoomSelector(selectLaunchName);
  const focused = useRoomSelector(selectFocused);
  const empty = useRoomSelector(selectEmpty);
  const hydrated = useRoomSelector(selectHydrated);
  const layout = useRoomSelector(selectLayout);
  const pulse = useRoomSelector(selectPulse);
  const [startingOver, setStartingOver] = useState(false);
  // The panel's open state: the viewer's last toggle, or the panel's own default
  // until then (open from 1200px of viewport width, a closed sheet below).
  const [panelChoice, setPanelChoice] = useState<boolean | null>(null);
  const panelOpen = panelChoice ?? !narrow;

  const enter = useCallback((surface: SurfaceId) => dispatch({ type: "focus", surface }), [dispatch]);
  const catalog = useMemo(() => kickoffCatalog(surfaces, focused), [surfaces, focused]);
  // The dialog draws the destructive badge from the same rows the panel lists.
  const lookup = useCallback(
    (name: string) => {
      const entry = catalog.entries?.find((row) => row.name === name);
      return entry === undefined ? undefined : { badges: entry.badges ?? [] };
    },
    [catalog],
  );

  // A link into the room can name a pane: `/kickoff#page` focuses the Page and
  // scrolls it into view once the room has read what it had stored, so the
  // stored focus does not land on top of the one the link asked for. A fragment
  // that names no pane in this room is ignored.
  const linked = useRef(false);
  useEffect(() => {
    if (!hydrated || linked.current) return;
    linked.current = true;
    const surface = fragmentSurface();
    if (surface === null || !surfaces.some((registered) => registered.id === surface)) return;
    dispatch({ type: "focus", surface, pulse: true });
  }, [dispatch, hydrated, surfaces]);

  /** The sample launch, filled from every registered surface's own sample. */
  const loadSample = useCallback(() => {
    const samples: Partial<Record<SurfaceId, unknown>> = {};
    for (const surface of surfaces) samples[surface.id] = surface.sample();
    dispatch({ type: "load-sample", samples, now: Date.now() });
  }, [dispatch, surfaces]);

  return (
    <div className={`app kk-app ${panelOpen ? "has-panel" : ""}`}>
      <RoomTools surfaces={surfaces} handles={handles} />
      <RoomHeader
        launchName={launchName}
        focusedTitle={focused === null ? null : SURFACE_TITLE[focused]}
        policyBlocked={false}
      >
        {Object.keys(layout).length === 0 ? null : (
          <button type="button" className="btn ghost" onClick={() => dispatch({ type: "reset-layout" })}>
            Reset layout
          </button>
        )}
        {empty ? null : (
          <button type="button" className="btn ghost" onClick={() => setStartingOver(true)}>
            Start over
          </button>
        )}
      </RoomHeader>
      <main className="app-main kk-main" aria-label="Kickoff room">
        {/* The room waits for localStorage: the server's empty room would flash as the empty state. */}
        {!hydrated ? null : empty ? (
          <EmptyRoom onLoadSample={loadSample} />
        ) : (
          <RoomGrid
            surfaces={surfaces}
            handles={handles}
            layout={layout}
            focused={focused}
            pulse={pulse}
            onEnter={enter}
          />
        )}
      </main>
      <RoomFooter credits={surfaces.map((surface) => surface.credit)} />
      <AgentPanel
        open={panelOpen}
        onOpenChange={setPanelChoice}
        catalog={catalog}
        theme={siteTheme}
        layout={kickoffLayout(narrow)}
        peekOnChange={SHEET_PEEK_MS}
        zIndex={PANEL_Z_INDEX}
      />
      <ConfirmationHost
        render={(request) => (
          <ConfirmDialog key={request.id} request={request} lookup={lookup} emptyReason={DECLINED_BY_USER} />
        )}
      />
      <StartOverDialog
        open={startingOver}
        launchName={launchName}
        onCancel={() => setStartingOver(false)}
        onStartOver={() => {
          setStartingOver(false);
          dispatch({ type: "reset" });
        }}
      />
    </div>
  );
}
