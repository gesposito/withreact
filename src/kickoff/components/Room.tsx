"use client";

// The launch room: one header, one pane per surface, one attribution footer and
// the agent panel at the edge. The room is the frame; every pane is a surface
// module that brings its own tools, its own editor and its own summary, and
// they all register in the one commit that mounts the room. The root layout's
// providers supply the registry and the agent layer.
//
// The same frame holds one editor on a page of its own: `single` drops the
// grid, the room's own tools and the controls that only mean something with
// several panes, so an agent pointed at that tab is offered that editor's
// vocabulary alone.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ConfirmationHost, DECLINED_BY_USER } from "react-model-context";
import { AgentPanel } from "react-model-context/panel";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PANEL_Z_INDEX, siteTheme } from "@/lib/panel-config";
import { useNarrow } from "@/lib/use-now";
import { kickoffCatalog, kickoffLayout } from "@/kickoff/lib/catalog";
import {
  isEmptyRoom,
  isSurfaceId,
  SURFACE_TITLE,
  type RoomLayout,
  type RoomState,
  type SurfaceId,
} from "@/kickoff/lib/room";
import { useRoomDispatch, useRoomSelector } from "@/kickoff/lib/store";
import { useSurfaceHandles, type Surface } from "@/kickoff/lib/surface";
import { SURFACES } from "@/kickoff/surfaces";
import { EmptyRoom } from "./EmptyRoom";
import { Pane } from "./Pane";
import { PANE_CREDITS, ROOM_CREDITS, RoomFooter } from "./RoomFooter";
import { RoomHeader } from "./RoomHeader";
import { RoomTools, SurfaceTools } from "./RoomTools";
import { StartOverDialog } from "./StartOverDialog";

// The grid — react-grid-layout and its stylesheets — is the room's alone: a page
// holding one editor lays its pane out by rule, so the grid arrives as its own
// chunk and stays out of the first load of the four editors' pages. The room
// waits for its stored room before it draws anything, so there is nothing for
// this to render on the server.
const RoomGrid = dynamic(
  () => import("./RoomGrid").then((module) => module.RoomGrid),
  { ssr: false },
);

/** How long the panel's sheet stays up after the tool count changes below 1200px. */
const SHEET_PEEK_MS = 2500;

const selectLaunchName = (state: RoomState): string | null =>
  state.launch?.name ?? null;
const selectFocused = (state: RoomState): RoomState["focused"] => state.focused;
const selectEmpty = (state: RoomState): boolean => isEmptyRoom(state);
const selectHydrated = (state: RoomState): boolean => state.hydrated;
const selectLayout = (state: RoomState): RoomLayout => state.layout;
const selectPulse = (state: RoomState): RoomState["pulse"] => state.pulse;

/** `/kickoff#page` from a tracker item lands on the Page pane. */
const fragmentSurface = (): SurfaceId | null => {
  const hash =
    typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "");
  return isSurfaceId(hash) ? hash : null;
};

export interface RoomProps {
  /** The panes to show; the build's own surfaces by default. */
  surfaces?: readonly Surface[];
  /** True on a page holding one editor: no grid, no room tools, no layout controls. */
  single?: boolean;
}

export function Room({ surfaces = SURFACES, single = false }: RoomProps = {}) {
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

  const enter = useCallback(
    (surface: SurfaceId) => dispatch({ type: "focus", surface }),
    [dispatch],
  );
  // A page holding one editor names no focused pane in its header and none in
  // its catalog: with one group there, "focused" would say nothing.
  const catalog = useMemo(
    () => kickoffCatalog(surfaces, single ? null : focused, { room: !single }),
    [surfaces, focused, single],
  );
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
    if (
      surface === null ||
      !surfaces.some((registered) => registered.id === surface)
    )
      return;
    dispatch({ type: "focus", surface, pulse: true });
  }, [dispatch, hydrated, surfaces]);

  // The sample launch, filled from every surface this build ships rather than
  // from the panes on this page: a launch loaded on one editor's page is a whole
  // launch, so the other editors' pages are not left empty.
  const loadSample = useCallback(() => {
    const samples: Partial<Record<SurfaceId, unknown>> = {};
    for (const surface of SURFACES) samples[surface.id] = surface.sample();
    dispatch({ type: "load-sample", samples, now: Date.now() });
  }, [dispatch]);

  const only = single ? surfaces[0] : undefined;
  if (single && only === undefined) {
    throw new Error(
      "A room holding one editor needs one: pass it in `surfaces`, as SurfaceRoom does.",
    );
  }

  const className = [
    "app",
    "kk-app",
    single ? "is-single" : null,
    panelOpen ? "has-panel" : null,
  ]
    .filter((part) => part !== null)
    .join(" ");

  return (
    <div className={className}>
      {single ? (
        <SurfaceTools surfaces={surfaces} handles={handles} />
      ) : (
        <RoomTools surfaces={surfaces} handles={handles} />
      )}
      <RoomHeader
        launchName={launchName}
        focusedTitle={
          single ? undefined : focused === null ? null : SURFACE_TITLE[focused]
        }
        policyBlocked={false}
      >
        {single || Object.keys(layout).length === 0 ? null : (
          <button
            type="button"
            className="btn ghost"
            onClick={() => dispatch({ type: "reset-layout" })}
          >
            Reset layout
          </button>
        )}
        {empty ? null : (
          <button
            type="button"
            className="btn ghost"
            onClick={() => setStartingOver(true)}
          >
            Start over
          </button>
        )}
      </RoomHeader>
      <main className="app-main kk-main" aria-label="Kickoff room">
        {/* The room waits for localStorage: the server's empty room would flash as the empty state. */}
        {!hydrated ? null : empty ? (
          <EmptyRoom onLoadSample={loadSample} pane={only?.title} />
        ) : only !== undefined ? (
          <div className="kk-pane-box">
            <Pane
              surface={only}
              handle={handles.get(only.id)!}
              focused={focused === only.id}
              pulse={pulse !== null && pulse.at === only.id ? pulse.n : 0}
              onEnter={enter}
            />
          </div>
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
      <RoomFooter
        credits={surfaces.map((surface) => surface.credit)}
        libraries={single ? PANE_CREDITS : ROOM_CREDITS}
      />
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
          <ConfirmDialog
            key={request.id}
            request={request}
            lookup={lookup}
            emptyReason={DECLINED_BY_USER}
          />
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
