"use client";

// The panes on a grid the person owns: they drag a pane by its header and
// resize it from its corner, and where they leave it is where it is after a
// reload. The drag layer never sees a gesture inside an editor — the handle is
// the pane header alone — so selecting text, drawing and dragging a block are
// the editor's, not the room's.
import { useCallback } from "react";
import {
  getBreakpointFromWidth,
  Responsive,
  useContainerWidth,
  type Layout,
  type ResponsiveLayouts,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import {
  defaultLayout,
  ROOM_COLS,
  type BreakpointKey,
  type PaneBox,
  type Pulse,
  type RoomLayout,
  type SurfaceId,
} from "@/kickoff/lib/room";
import { useRoomDispatch } from "@/kickoff/lib/store";
import type { Surface, SurfaceHandles } from "@/kickoff/lib/surface";
import { Pane } from "./Pane";

/** The pane header is the only handle; everything below it belongs to the editor. */
export const DRAG_HANDLE = ".pane-header";

/** Twelve columns from 1200px, one stacked below. */
const BREAKPOINTS: Record<BreakpointKey, number> = { lg: 1200, sm: 0 };

const ROW_HEIGHT = 30;
const MARGIN: [number, number] = [12, 12];

/** The grid's own box for a pane, without the fields the grid adds while it drags. */
const toBox = (item: Layout[number]): PaneBox => ({
  i: item.i,
  x: item.x,
  y: item.y,
  w: item.w,
  h: item.h,
});

export interface RoomGridProps {
  surfaces: readonly Surface[];
  handles: SurfaceHandles;
  /** The layout the person left behind; a breakpoint it does not name falls back to the default. */
  layout: RoomLayout;
  /** The pane the person is in. */
  focused: SurfaceId | null;
  /** The pane an agent pointed at, and how many times; null while no agent has. */
  pulse: Pulse | null;
  onEnter: (surface: SurfaceId) => void;
}

export function RoomGrid({
  surfaces,
  handles,
  layout,
  focused,
  pulse,
  onEnter,
}: RoomGridProps) {
  const dispatch = useRoomDispatch();
  const { width, containerRef } = useContainerWidth();
  const ids = surfaces.map((surface) => surface.id as SurfaceId);
  const breakpoint = getBreakpointFromWidth(BREAKPOINTS, width);

  const layouts: ResponsiveLayouts<BreakpointKey> = {
    lg: layout.lg ?? defaultLayout(ids, "lg"),
    sm: layout.sm ?? defaultLayout(ids, "sm"),
  };

  // The room remembers a layout the person settled on — the end of a drag or a
  // resize — and nothing else. The grid also reports the layout it computed at
  // mount and on every width change; remembering that would store a layout on a
  // plain visit and offer a "Reset layout" that resets nothing. The width the
  // person is at is the one that is written; the other keeps what it had.
  const settled = useCallback(
    (current: Layout) => {
      dispatch({ type: "layout", breakpoint, boxes: current.map(toBox) });
    },
    [dispatch, breakpoint],
  );

  return (
    <div className="kk-grid" ref={containerRef}>
      <Responsive
        layouts={layouts}
        breakpoints={BREAKPOINTS}
        cols={ROOM_COLS}
        width={width}
        rowHeight={ROW_HEIGHT}
        margin={MARGIN}
        containerPadding={[0, 0]}
        dragConfig={{ handle: DRAG_HANDLE }}
        resizeConfig={{ handles: ["se"] }}
        onDragStop={settled}
        onResizeStop={settled}
      >
        {surfaces.map((surface) => (
          <div key={surface.id} className="kk-pane-box">
            <Pane
              surface={surface}
              handle={handles.get(surface.id)!}
              focused={focused === surface.id}
              pulse={pulse !== null && pulse.at === surface.id ? pulse.n : 0}
              onEnter={onEnter}
            />
          </div>
        ))}
      </Responsive>
    </div>
  );
}
