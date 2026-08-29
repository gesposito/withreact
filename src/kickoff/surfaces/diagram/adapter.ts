// The Diagram's adapter: everything the pane's tools do to the canvas, said in
// element ids and boxes rather than in Excalidraw. The tools hold the adapter
// through the room's surface handle and never import the editor, so a test can
// drive them over an in-memory scene and the editor can change underneath
// without touching a tool.
//
// The live adapter is built in DiagramView, beside the canvas it wraps: the
// editor's bundle may only be loaded in the browser, and nothing here may pull
// it in. This module keeps the contract and the pure reads over a scene.
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { DiagramSummary } from "@/kickoff/lib/snapshot";
import type { SurfaceAdapter } from "@/kickoff/lib/surface";

export type { DiagramSummary };
export type { ExcalidrawElement, ExcalidrawElementSkeleton };

/** How many labels the pane's summary carries; the whole scene is in `diagram.get`. */
export const MAX_SUMMARY_LABELS = 60;

/** The box every element on the canvas fits in, or null while it is empty. */
export interface DiagramBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One element as a caller reads it: a box, what it says, and who drew it. */
export interface DiagramElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The text bound inside a shape or along an arrow. */
  label?: string;
  /** A text element's own text. */
  text?: string;
  /** The shape a text element is bound into. */
  containerId?: string;
  /** An arrow's ends, as element ids. */
  from?: string;
  to?: string;
  /** The caller that drew it, when an agent did. */
  by?: string;
}

/** The pane's slot in the room: the scene, without the elements the person deleted. */
export interface DiagramSlot {
  elements: ExcalidrawElement[];
}

/** What a mutating tool asks the pane to scroll to: the elements it drew, or the whole drawing. */
export type ScrollTarget = readonly string[] | "all";

export interface DiagramAdapter extends SurfaceAdapter {
  /** The scene right now, without the elements the person deleted. */
  elements(): readonly ExcalidrawElement[];
  /**
   * Every id the scene has spoken for, the elements the person deleted
   * included: the editor keeps a deleted element in its scene, so its id stays
   * its own and a new element may never be given it.
   */
  takenIds(): readonly string[];
  /**
   * Draws `skeletons`, with the elements named in `carriedIds` passed through
   * the converter beside them so an arrow can bind to what is already on the
   * canvas. Answers the elements the call created.
   */
  add(skeletons: readonly ExcalidrawElementSkeleton[], carriedIds: readonly string[]): readonly ExcalidrawElement[];
  /** Scrolls and zooms the view; changes no element. */
  scrollTo(target: ScrollTarget): void;
  /** Removes every element; the person's undo still holds them. */
  clear(): void;
  /** The view's zoom right now. */
  zoom(): number;
  /** Calls back on every change to the scene, whoever made it; returns the detach. */
  onChange(callback: () => void): () => void;
  /** The ids the last call marked, while the mark is up. */
  marked(): readonly string[];
  /** Calls back when the marked ids change; returns the detach. */
  onMarks(callback: (ids: readonly string[]) => void): () => void;
  /** Drops the mark timer; the View calls it when its canvas goes. */
  dispose(): void;
  summary(): DiagramSummary;
}

/** The pane's slot as it was stored, whatever the stored value turned out to be. */
export function diagramSlotOf(value: unknown): DiagramSlot {
  if (value === null || typeof value !== "object") return { elements: [] };
  const slot = value as { elements?: unknown };
  if (!Array.isArray(slot.elements)) return { elements: [] };
  const kept = slot.elements.filter(
    (element): element is ExcalidrawElement =>
      element !== null && typeof element === "object" && typeof (element as ExcalidrawElement).id === "string",
  );
  return { elements: kept };
}

/** A canvas coordinate as a caller reads it: whole units, never a fraction of a pixel. */
const round = (value: unknown): number => Math.round(Number(value) || 0);

/** Whether the element is still on the canvas. */
export const isLive = (element: ExcalidrawElement): boolean => element.isDeleted !== true;

/** The text an element carries of its own, for a text element. */
const textOf = (element: ExcalidrawElement): string | undefined =>
  element.type === "text" ? String((element as ExcalidrawElement & { text?: unknown }).text ?? "") : undefined;

/** The container a text element is bound into, when it is a label rather than free text. */
const containerOf = (element: ExcalidrawElement): string | undefined => {
  const container = (element as ExcalidrawElement & { containerId?: unknown }).containerId;
  return typeof container === "string" ? container : undefined;
};

/** An arrow's end, as the id of the element it is bound to. */
const bindingOf = (element: ExcalidrawElement, end: "startBinding" | "endBinding"): string | undefined => {
  const binding = (element as ExcalidrawElement & Record<string, unknown>)[end];
  if (binding === null || typeof binding !== "object") return undefined;
  const id = (binding as { elementId?: unknown }).elementId;
  return typeof id === "string" ? id : undefined;
};

/** The caller stamped into an element's custom data when an agent drew it. */
export const authorOf = (element: ExcalidrawElement): string | undefined => {
  const custom = element.customData;
  if (custom === null || custom === undefined || typeof custom !== "object") return undefined;
  const by = (custom as { by?: unknown }).by;
  return typeof by === "string" && by !== "" ? by : undefined;
};

/** Each container's label, from the text elements bound into them. */
function labelsByContainer(elements: readonly ExcalidrawElement[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const element of elements) {
    const container = containerOf(element);
    const text = textOf(element);
    if (container !== undefined && text !== undefined) found.set(container, text);
  }
  return found;
}

/**
 * The scene as a caller reads it: one row per element on the canvas, in the
 * order they were drawn, with the label a shape or an arrow carries, the ends
 * an arrow is bound to and the agent that drew it.
 */
export function describeScene(elements: readonly ExcalidrawElement[]): DiagramElement[] {
  const live = elements.filter(isLive);
  const labels = labelsByContainer(live);
  return live.map((element) => {
    const row: DiagramElement = {
      id: element.id,
      type: element.type,
      x: round(element.x),
      y: round(element.y),
      width: round(element.width),
      height: round(element.height),
    };
    const label = labels.get(element.id);
    if (label !== undefined) row.label = label;
    const text = textOf(element);
    if (text !== undefined) row.text = text;
    const container = containerOf(element);
    if (container !== undefined) row.containerId = container;
    if (element.type === "arrow") {
      const from = bindingOf(element, "startBinding");
      const to = bindingOf(element, "endBinding");
      if (from !== undefined) row.from = from;
      if (to !== undefined) row.to = to;
    }
    const by = authorOf(element);
    if (by !== undefined) row.by = by;
    return row;
  });
}

/** The box the whole drawing fits in, or null while nothing is on the canvas. */
export function boundsOf(elements: readonly ExcalidrawElement[]): DiagramBounds | null {
  const live = elements.filter(isLive);
  if (live.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const element of live) {
    const x = Number(element.x) || 0;
    const y = Number(element.y) || 0;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + (Number(element.width) || 0));
    maxY = Math.max(maxY, y + (Number(element.height) || 0));
  }
  return { x: Math.round(minX), y: Math.round(minY), width: Math.round(maxX - minX), height: Math.round(maxY - minY) };
}

/** The labels on the drawing, shapes and arrows alike, in the order they were drawn. */
export function labelsOf(elements: readonly ExcalidrawElement[], limit: number = MAX_SUMMARY_LABELS): string[] {
  const live = elements.filter(isLive);
  const labels = labelsByContainer(live);
  const found: string[] = [];
  for (const element of live) {
    const label = labels.get(element.id);
    if (label !== undefined && label !== "") found.push(label);
    if (found.length === limit) break;
  }
  return found;
}

/** What the pane reports to the room: how much is on the canvas, where it sits and what it says. */
export const summaryOf = (elements: readonly ExcalidrawElement[]): DiagramSummary => ({
  count: elements.filter(isLive).length,
  bounds: boundsOf(elements),
  labels: labelsOf(elements),
});
