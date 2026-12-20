"use client";

// The Diagram as the room mounts it: tools that register with the room, a
// canvas that arrives as its own chunk once the browser has painted, the rows
// the panel draws for the pane, and the empty board every launch starts from.
import dynamic from "next/dynamic";
import { SURFACE_TITLE } from "@/kickoff/lib/room";
import type { Surface } from "@/kickoff/lib/surface";
import type { DiagramSlot } from "./adapter";
import { DiagramTools } from "./DiagramTools";

// The Excalidraw bundle is never part of the room's first load and never
// renders on the server; the pane holds its place with the room's skeleton
// until it lands, and it is registered after the Brief so the pane a launch
// opens on is the one that arrives first.
const DiagramView = dynamic(() => import("./DiagramView"), { ssr: false });

/**
 * What the panel's console offers as a first call: a chain of three boxes with
 * no coordinates at all, which is how the tool's description asks a caller to
 * draw — the pane opens a column per link of the chain.
 */
const ADD_SAMPLE = {
  shapes: [
    { id: "browser", type: "rectangle", label: "Browser" },
    { id: "agent", type: "rectangle", label: "Agent" },
    { id: "page", type: "rectangle", label: "Page" },
  ],
  arrows: [
    { from: "browser", to: "agent", label: "asks" },
    { from: "agent", to: "page", label: "writes" },
  ],
};

/** The board a launch starts from: the drawing is the person's and their agent's to make. */
const emptyBoard = (): DiagramSlot => ({ elements: [] });

export const diagramSurface: Surface = {
  id: "diagram",
  title: SURFACE_TITLE.diagram,
  credit: {
    pane: SURFACE_TITLE.diagram,
    name: "Excalidraw",
    license: "MIT",
    href: "https://github.com/excalidraw/excalidraw",
  },
  Tools: DiagramTools,
  View: DiagramView,
  catalog: {
    entries: [
      { name: "diagram.get", badges: ["read-only"], sample: {} },
      { name: "diagram.add", badges: [], sample: ADD_SAMPLE },
      { name: "diagram.fit", badges: [], sample: {} },
      {
        name: "diagram.clear",
        badges: ["asks-you", "destructive"],
        sample: {},
      },
    ],
    withheld: [
      { name: "diagram.export", why: "sharing a drawing stays human" },
    ],
  },
  initial: emptyBoard,
  // A kickoff sketches its own architecture; the sample launch leaves the board
  // empty so the first thing on it is what the person and their agent drew.
  sample: emptyBoard,
};
