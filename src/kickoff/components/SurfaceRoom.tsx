"use client";

// One editor's own page: the room's frame around a single pane, over the same
// store and the same `kickoff:v1` the room reads, so the launch is one launch
// however many tabs are open on it. The editor is named rather than handed
// over, which keeps each route a server component that says only which pane it
// holds, and the store is told the same name: this page holds one slot of the
// stored room and writes that one alone.
import { useMemo } from "react";
import type { SurfaceId } from "@/kickoff/lib/room";
import { RoomStoreProvider } from "@/kickoff/lib/store";
import { SURFACES } from "@/kickoff/surfaces";
import { Room } from "./Room";

export interface SurfaceRoomProps {
  /** The pane this page holds. */
  surface: SurfaceId;
}

export function SurfaceRoom({ surface }: SurfaceRoomProps) {
  // One list for the life of the page: the panel's catalog is composed from it.
  const only = useMemo(
    () => SURFACES.filter((registered) => registered.id === surface),
    [surface],
  );
  return (
    <RoomStoreProvider surface={surface}>
      <Room surfaces={only} single />
    </RoomStoreProvider>
  );
}
