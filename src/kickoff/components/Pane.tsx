"use client";

// One pane: a header the person drags the pane by, the latest edit a caller
// made in it, and the editor below. The editor is a lazily loaded chunk, so
// until it arrives the pane holds its place with a skeleton under the same
// title — the layout never jumps as four editors land.
//
// An editor reads its slot when it mounts and holds the document from there on,
// so a page that re-read its key hands it over by mounting it again: the View is
// keyed on the room's generation, which moves on a re-hydration and on nothing
// else. The pane's tools are not remounted — they hold the handle the new View
// installs its adapter on.
import { Suspense, useCallback, useEffect, useRef } from "react";
import {
  lastEdit,
  type EditRecord,
  type RoomState,
  type SurfaceId,
} from "@/kickoff/lib/room";
import { useRoomSelector } from "@/kickoff/lib/store";
import type { Surface, SurfaceHandle } from "@/kickoff/lib/surface";

export interface PaneSkeletonProps {
  title: string;
}

/** The pane's placeholder while its editor's chunk is on the way. */
export function PaneSkeleton({ title }: PaneSkeletonProps) {
  return (
    <div className="kk-skeleton" role="status" aria-live="polite">
      <span className="kk-skeleton-title">{title}</span>
      <span className="kk-skeleton-note">loading the editor…</span>
    </div>
  );
}

/** How long a pane an agent pointed at keeps its pulse. */
export const PULSE_MS = 1200;

export interface PaneProps {
  surface: Surface;
  handle: SurfaceHandle;
  /** True while this is the pane the person is in. */
  focused: boolean;
  /** Moves when an agent points at this pane; 0 while it is not the one pointed at. */
  pulse: number;
  /** The person put their pointer or the keyboard focus in this pane. */
  onEnter: (surface: SurfaceId) => void;
}

const selectGeneration = (state: RoomState): number => state.generation;

export function Pane({ surface, handle, focused, pulse, onEnter }: PaneProps) {
  const selectEdit = useCallback(
    (state: RoomState): EditRecord | null => lastEdit(state, surface.id),
    [surface.id],
  );
  const edit = useRoomSelector(selectEdit);
  const generation = useRoomSelector(selectGeneration);
  const pane = useRef<HTMLElement>(null);
  const enter = () => onEnter(surface.id);

  // An agent pointed at this pane: bring it into view and mark it for a moment.
  // The mark is put on the element rather than into the room's state, because
  // it says nothing about the launch and nothing else needs to read it. It comes
  // off with the timer or with the pane, whichever is first, so a pane an agent
  // has left keeps no mark.
  useEffect(() => {
    const element = pane.current;
    if (pulse === 0 || element === null) return;
    element.scrollIntoView?.({ block: "nearest" });
    element.classList.add("is-pulsing");
    const timer = setTimeout(
      () => element.classList.remove("is-pulsing"),
      PULSE_MS,
    );
    return () => {
      clearTimeout(timer);
      element.classList.remove("is-pulsing");
    };
  }, [pulse]);

  return (
    <section
      ref={pane}
      className={`kk-pane ${focused ? "is-focused" : ""}`}
      aria-label={surface.title}
      data-surface={surface.id}
      onPointerDownCapture={enter}
      onFocusCapture={enter}
    >
      {/* The only place a drag starts: a gesture in the editor below is the
          editor's. A plain element rather than a <header>: the room's header is
          the page's one banner, and this is a title bar inside it. */}
      <div className="pane-header">
        <h2 className="kk-pane-title">{surface.title}</h2>
        {edit === null ? null : (
          <span className="kk-pane-edit" title={`${edit.by} · ${edit.summary}`}>
            <b>{edit.by}</b> · {edit.summary}
          </span>
        )}
      </div>
      <div className="kk-pane-body">
        <Suspense fallback={<PaneSkeleton title={surface.title} />}>
          <surface.View key={generation} handle={handle} />
        </Suspense>
      </div>
    </section>
  );
}
