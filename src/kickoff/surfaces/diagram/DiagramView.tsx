"use client";

// The Diagram pane's editor: an Excalidraw canvas that exists only in the
// browser. The chunk lands after the room's first paint; when it does, the
// adapter goes on the pane's handle and the tools that have been registered
// since the room mounted start answering with the live scene instead of
// NOT_READY.
//
// The live adapter is built here rather than beside its contract in adapter.ts,
// because it needs the editor's own converter and capture actions, and that
// bundle may only be pulled into the browser.
import { useEffect, useMemo, useState } from "react";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
} from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  UIOptions,
} from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import { useRoomSelector, useRoomStore } from "@/kickoff/lib/store";
import {
  HIGHLIGHT_MS,
  useSurfaceChanged,
  type SurfaceProps,
} from "@/kickoff/lib/surface";
import { PaneSkeleton } from "@/kickoff/components/Pane";
import {
  describeScene,
  diagramSlotOf,
  summaryOf,
  type DiagramAdapter,
  type DiagramSlot,
  type ExcalidrawElementSkeleton,
  type ScrollTarget,
} from "./adapter";
import { ASSET_PATH } from "./assets";
import { loadLabelFont } from "./fonts";

declare global {
  interface Window {
    /** Where the editor resolves its fonts from; unset, it falls back to a public CDN. */
    EXCALIDRAW_ASSET_PATH?: string | readonly string[];
  }
}

// Set before the canvas mounts, so the first font the editor asks for is
// already looked up on this origin rather than on the package's fallback CDN.
if (typeof window !== "undefined") window.EXCALIDRAW_ASSET_PATH = ASSET_PATH;

/** The canvas paints on the site's own paper. */
const PANE_BACKGROUND = "#ffffff";

/** How long the view takes to travel to what a call just drew. */
const SCROLL_MS = 300;

/** How much of the pane a fit leaves the drawing covering. */
const FIT_FACTOR = 0.9;

/** How many names the mark strip carries before it stops counting them out. */
const MARK_NAMES = 6;

/**
 * What the person keeps: exporting and saving the drawing are theirs, through
 * the editor's own menu. The image tool is off here and the library's button is
 * hidden by a rule in globals.css — a pane of four has no room for either, and
 * no tool reaches them.
 */
const UI_OPTIONS: UIOptions = {
  canvasActions: {
    changeViewBackgroundColor: true,
    clearCanvas: true,
    export: { saveFileToDisk: true },
    saveAsImage: true,
    loadScene: false,
    saveToActiveFile: false,
    toggleTheme: false,
  },
  tools: { image: false },
};

const selectHydrated = (state: RoomState): boolean => state.hydrated;

/** Element ids as the editor's app state names a selection. */
const selectionOf = (ids: readonly string[]): Record<string, true> =>
  Object.fromEntries(ids.map((id) => [id, true as const]));

export interface DiagramAdapterOptions {
  /** How long the mark stays on the elements a call drew. */
  markMs?: number;
}

/**
 * The adapter over a live canvas. Every method reads or writes the scene at the
 * moment it is called, so an element the person dragged is in the next read
 * without a save step, and a tool's write lands on the board they are looking
 * at.
 */
export function createDiagramAdapter(
  api: ExcalidrawImperativeAPI,
  options: DiagramAdapterOptions = {},
): DiagramAdapter {
  const { markMs = HIGHLIGHT_MS } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let marks: readonly string[] = [];
  const markListeners = new Set<(ids: readonly string[]) => void>();

  const putMarks = (ids: readonly string[]) => {
    marks = ids;
    for (const listener of [...markListeners]) listener(marks);
  };

  /** Puts the editor's own selection on these elements, or takes it off at none. */
  const putSelection = (ids: readonly string[]) => {
    api.updateScene({
      appState: { selectedElementIds: selectionOf(ids) },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };

  const elements = (): readonly ExcalidrawElement[] => api.getSceneElements();

  return {
    elements,
    // A deleted element stays in the scene under its own id, so the ids a call
    // may not reuse are read from the whole scene rather than from the board.
    takenIds: () =>
      api.getSceneElementsIncludingDeleted().map((element) => element.id),
    add(skeletons, carriedIds) {
      const scene = api.getSceneElementsIncludingDeleted();
      // The elements an arrow binds to have to travel through the converter
      // with it, or the binding has nothing to resolve against. The converter
      // rebuilds them from what they already are, so they keep their box, their
      // label and their author.
      const carried = scene.filter((element) =>
        carriedIds.includes(element.id),
      );
      const converted = convertToExcalidrawElements(
        [
          ...(carried as unknown as ExcalidrawElementSkeleton[]),
          ...skeletons,
        ] as ExcalidrawElementSkeleton[],
        { regenerateIds: false },
      );
      const rebuilt = new Map(
        converted.map((element) => [element.id, element]),
      );
      // The scene holds every id a new element may not be given, the deleted
      // ones included, so what the converter answers beyond those ids is
      // exactly what this call drew; the carried elements come back under ids
      // the scene already has, and are put back where they stand.
      const held = new Set(scene.map((element) => element.id));
      const drawn = converted.filter((element) => !held.has(element.id));
      api.updateScene({
        // The scene keeps its order, with the carried elements as the converter
        // left them, and what the call drew after it.
        elements: [
          ...scene.map((element) => rebuilt.get(element.id) ?? element),
          ...drawn,
        ],
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      return drawn;
    },
    async scrollTo(target: ScrollTarget) {
      const scene = elements();
      if (scene.length === 0) return;
      if (target === "all") {
        api.scrollToContent(scene, {
          fitToViewport: true,
          viewportZoomFactor: FIT_FACTOR,
          animate: true,
          duration: SCROLL_MS,
        });
      } else {
        const wanted = scene.filter((element) => target.includes(element.id));
        api.scrollToContent(wanted.length === 0 ? scene : wanted, {
          fitToContent: true,
          animate: true,
          duration: SCROLL_MS,
        });
      }
      // The editor animates the travel and calls nothing back at the end of it,
      // so the wait is the animation's own length: the scroll and the zoom the
      // view ends on are only there once it has run.
      await new Promise((resolve) => setTimeout(resolve, SCROLL_MS));
    },
    clear() {
      // An empty scene rather than a reset: the person's undo still holds the drawing.
      api.updateScene({
        elements: [],
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    zoom: () => api.getAppState().zoom.value,
    onChange: (callback) => api.onChange(() => callback()),
    marked: () => marks,
    onMarks(callback) {
      markListeners.add(callback);
      return () => {
        markListeners.delete(callback);
      };
    },
    // The elements a call drew are selected for a moment and named in the
    // pane's strip; nothing on them is mutated, so the drawing itself carries
    // no trace of the mark once it has gone.
    highlight(ids) {
      if (ids.length === 0) return;
      putSelection(ids);
      putMarks(ids);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        putSelection([]);
        putMarks([]);
      }, markMs);
    },
    select: (ids) => putSelection(ids),
    dispose() {
      markListeners.clear();
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
    },
    getState: (): DiagramSlot => ({ elements: [...elements()] }),
    summary: () => summaryOf(elements()),
  };
}

export default function DiagramView({ handle }: SurfaceProps) {
  const store = useRoomStore();
  const hydrated = useRoomSelector(selectHydrated);
  const changed = useSurfaceChanged(handle);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [marks, setMarks] = useState<readonly string[]>([]);

  // What the room stored for this pane, read once it has read its key: the
  // canvas opens on it, so the drawing is never briefly empty on a reload.
  const initialData = useMemo((): ExcalidrawInitialDataState | null => {
    if (!hydrated) return null;
    return {
      elements: diagramSlotOf(store.getState().surfaces.diagram).elements,
      appState: { viewBackgroundColor: PANE_BACKGROUND },
      scrollToContent: true,
    };
  }, [hydrated, store]);

  const adapter = useMemo(
    () => (api === null ? null : createDiagramAdapter(api)),
    [api],
  );

  // The face the editor measures a label with, asked for as soon as the editor
  // has registered its own fonts. A board with no text on it never asks for it,
  // so without this the first call is measured in a fallback; the tools await
  // the same load, and by then it is usually already here.
  useEffect(() => {
    if (api === null) return;
    void loadLabelFont();
  }, [api]);

  // The pane reports itself ready only once the canvas can take calls, so a
  // call that lands before it is refused rather than answered from a blank board.
  useEffect(() => {
    if (adapter === null) return;
    const detachChange = adapter.onChange(changed);
    const detachMarks = adapter.onMarks(setMarks);
    const uninstall = handle.ready(adapter);
    return () => {
      uninstall();
      detachMarks();
      detachChange();
      adapter.dispose();
    };
  }, [adapter, changed, handle]);

  /** What the last call drew, as the person reads it in the strip. */
  const names = useMemo(() => {
    if (adapter === null || marks.length === 0) return [];
    const wanted = new Set(marks);
    return describeScene(adapter.elements())
      .filter(
        (element) =>
          wanted.has(element.id) && element.containerId === undefined,
      )
      .map((element) => element.label ?? element.text ?? element.type)
      .slice(0, MARK_NAMES);
  }, [adapter, marks]);

  if (initialData === null)
    return <PaneSkeleton title={SURFACE_TITLE.diagram} />;

  return (
    <div className="dg">
      <div className="dg-canvas">
        <Excalidraw
          excalidrawAPI={setApi}
          initialData={initialData}
          UIOptions={UI_OPTIONS}
          zenModeEnabled={false}
          name={SURFACE_TITLE.diagram}
        />
      </div>
      {names.length === 0 ? null : (
        <p className="dg-marks" role="status" aria-live="polite">
          <b>just drawn</b> {names.join(" · ")}
        </p>
      )}
    </div>
  );
}
