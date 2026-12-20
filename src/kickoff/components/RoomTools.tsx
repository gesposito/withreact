"use client";

// Every tool the room offers its callers, and the surfaces' tools beside them.
// One set, registered in the commit that mounts the room — before any editor's
// chunk has landed — so a caller sees the whole room's vocabulary at once and
// the ChatGPT shim is charged one tool-set change for the lot.
//
// Two components, because a page holding one editor registers the panes' tools
// without the room's own: `SurfaceTools` is the panes, `RoomTools` is the room's
// two tools and then the panes.
import { useMemo } from "react";
import {
  defineSchema,
  useSnapshotTool,
  useWebMCPTools,
  type WebMCPToolDefinition,
} from "react-model-context";
import { SURFACE_IDS, type SurfaceId } from "@/kickoff/lib/room";
import { useRoomStore, type RoomStore } from "@/kickoff/lib/store";
import { snapshotOf } from "@/kickoff/lib/snapshot";
import {
  defineTool,
  type Surface,
  type SurfaceHandles,
} from "@/kickoff/lib/surface";

const focusSchema = defineSchema<{ surface: SurfaceId }>({
  type: "object",
  properties: {
    surface: {
      type: "string",
      enum: [...SURFACE_IDS],
      description:
        "Which pane to point at; kickoff.snapshot lists the panes this room has.",
    },
  },
  required: ["surface"],
  additionalProperties: false,
});

/** The panes this room has, for a tool description; a room can be built with fewer. */
const paneList = (surfaces: readonly Surface[]): string =>
  surfaces.length === 0
    ? "none yet"
    : surfaces.map((surface) => surface.id).join(", ");

function focusPaneTool(
  store: RoomStore,
  surfaces: readonly Surface[],
): WebMCPToolDefinition {
  return defineTool({
    name: "kickoff.focus_pane",
    title: "Point at a pane",
    description: `Scrolls one pane into view and pulses it, so the person watching sees where you are about to work. Changes nothing in any pane. The panes in this room are: ${paneList(surfaces)}.`,
    inputSchema: focusSchema,
    annotations: { readOnlyHint: false },
    execute: async ({ surface }, ctx) => {
      if (!surfaces.some((registered) => registered.id === surface)) {
        return {
          ok: false,
          error: {
            code: "NOT_FOUND",
            message: `This room has no ${surface} pane; it has: ${paneList(surfaces)}.`,
          },
        };
      }
      store.dispatch({ type: "focus", surface, pulse: true });
      await ctx.commit();
      return { ok: true, surface };
    },
  });
}

export interface RoomToolsProps {
  surfaces: readonly Surface[];
  handles: SurfaceHandles;
}

/**
 * The panes' tools alone. A page holding one editor mounts this: the room's own
 * two tools speak for a room of several panes, so a page with one pane offers
 * that pane's vocabulary and nothing else.
 */
export function SurfaceTools({ surfaces, handles }: RoomToolsProps) {
  return (
    <>
      {surfaces.map((surface) => (
        <surface.Tools key={surface.id} handle={handles.get(surface.id)!} />
      ))}
    </>
  );
}

export function RoomTools({ surfaces, handles }: RoomToolsProps) {
  const store = useRoomStore();

  useSnapshotTool(
    "kickoff.snapshot",
    () => snapshotOf(store.getState(), surfaces, handles),
    {
      title: "Room snapshot",
      // Under the 500 characters the client warns above; budget.test.ts holds
      // every tool in the room to it.
      description:
        "The whole launch room right now: the launch, the pane the person is working in, a summary of every pane read from its editor at the moment of the call, everyone who has written in it, a revision that moves on every change, and what this page never registers. Call this first: it says which panes exist and what is in them. A pane whose editor is still loading answers { ready: false }, and every summary is bounded, so open a pane's own read tool for the whole document.",
      owner: "RoomTools",
    },
  );

  const defs = useMemo(
    () => [focusPaneTool(store, surfaces)],
    [store, surfaces],
  );
  useWebMCPTools(defs, { owner: "RoomTools" });

  return <SurfaceTools surfaces={surfaces} handles={handles} />;
}
