"use client";

// The launch room: one header, one pane per surface, one attribution footer and
// the agent panel at the edge. The room is the frame; every pane is a surface
// module that brings its own tools, its own editor and its own summary, and
// they all register in the one commit that mounts the room. The root layout's
// providers supply the registry and the agent layer.
import { useCallback, useState } from "react";
import { AgentPanel } from "react-model-context/panel";
import { PANEL_Z_INDEX, siteTheme } from "@/lib/panel-config";
import { useNarrow } from "@/lib/use-now";
import { isEmptyRoom, SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import { useRoomDispatch, useRoomSelector } from "@/kickoff/lib/store";
import { EmptyRoom } from "./EmptyRoom";
import { RoomFooter } from "./RoomFooter";
import { RoomHeader } from "./RoomHeader";
import { StartOverDialog } from "./StartOverDialog";

/** How long the panel's sheet stays up after the tool count changes below 1200px. */
const SHEET_PEEK_MS = 2500;

/** The panel hangs from the header's bottom edge and, on a sheet, rests on the footer. */
const HEADER_HEIGHT = 64;
const FOOTER_HEIGHT = 44;

const selectLaunchName = (state: RoomState): string | null => state.launch?.name ?? null;
const selectFocused = (state: RoomState): RoomState["focused"] => state.focused;
const selectEmpty = (state: RoomState): boolean => isEmptyRoom(state);
const selectHydrated = (state: RoomState): boolean => state.hydrated;

export function Room() {
  const narrow = useNarrow();
  const dispatch = useRoomDispatch();
  const launchName = useRoomSelector(selectLaunchName);
  const focused = useRoomSelector(selectFocused);
  const empty = useRoomSelector(selectEmpty);
  const hydrated = useRoomSelector(selectHydrated);
  const [startingOver, setStartingOver] = useState(false);
  // The panel's open state: the viewer's last toggle, or the panel's own default
  // until then (open from 1200px of viewport width, a closed sheet below).
  const [panelChoice, setPanelChoice] = useState<boolean | null>(null);
  const panelOpen = panelChoice ?? !narrow;

  /** The sample launch, filled from every registered surface's own sample. */
  const loadSample = useCallback(() => {
    dispatch({ type: "load-sample", samples: {}, now: Date.now() });
  }, [dispatch]);

  return (
    <div className={`app kk-app ${panelOpen ? "has-panel" : ""}`}>
      <RoomHeader
        launchName={launchName}
        focusedTitle={focused === null ? null : SURFACE_TITLE[focused]}
        policyBlocked={false}
      >
        {empty ? null : (
          <button type="button" className="btn ghost" onClick={() => setStartingOver(true)}>
            Start over
          </button>
        )}
      </RoomHeader>
      <main className="app-main kk-main" aria-label="Kickoff room">
        {/* The room waits for localStorage: the server's empty room would flash as the empty state. */}
        {!hydrated ? null : empty ? <EmptyRoom onLoadSample={loadSample} /> : <div className="kk-grid" />}
      </main>
      <RoomFooter />
      <AgentPanel
        open={panelOpen}
        onOpenChange={setPanelChoice}
        theme={siteTheme}
        layout={{ top: HEADER_HEIGHT, bottom: narrow ? FOOTER_HEIGHT : 0 }}
        peekOnChange={SHEET_PEEK_MS}
        zIndex={PANEL_Z_INDEX}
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
