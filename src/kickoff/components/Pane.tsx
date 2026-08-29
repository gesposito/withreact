"use client";

// One pane: a header the person drags the pane by, the latest edit a caller
// made in it, and the editor below. The editor is a lazily loaded chunk, so
// until it arrives the pane holds its place with a skeleton under the same
// title — the layout never jumps as four editors land.
import { Suspense, useCallback } from "react";
import { lastEdit, type EditRecord, type RoomState } from "@/kickoff/lib/room";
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

export interface PaneProps {
  surface: Surface;
  handle: SurfaceHandle;
}

export function Pane({ surface, handle }: PaneProps) {
  const selectEdit = useCallback((state: RoomState): EditRecord | null => lastEdit(state, surface.id), [surface.id]);
  const edit = useRoomSelector(selectEdit);

  return (
    <section className="kk-pane" aria-label={surface.title} data-surface={surface.id}>
      {/* The only place a drag starts: a gesture in the editor below is the editor's. */}
      <header className="pane-header">
        <h2 className="kk-pane-title">{surface.title}</h2>
        {edit === null ? null : (
          <span className="kk-pane-edit" title={`${edit.by} · ${edit.summary}`}>
            <b>{edit.by}</b> · {edit.summary}
          </span>
        )}
      </header>
      <div className="kk-pane-body">
        <Suspense fallback={<PaneSkeleton title={surface.title} />}>
          <surface.View handle={handle} />
        </Suspense>
      </div>
    </section>
  );
}
