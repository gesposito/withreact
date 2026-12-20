// A whiteboard with no Excalidraw behind it: the same adapter contract over a
// plain list of elements, so the pane's tools can be driven without a canvas.
// The fake does what the editor's converter does to a skeleton — a labelled
// shape gets its text bound inside it, an arrow gets its ends bound by id — and
// nothing more, because that is all the tools ever read back. It is also how a
// call before the canvas loaded is tested: nothing is installed until
// `setReady(true)`.
import { SURFACE_TITLE, type SurfaceId } from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import {
  isLive,
  summaryOf,
  type DiagramAdapter,
  type DiagramSlot,
  type ExcalidrawElement,
  type ScrollTarget,
} from "@/kickoff/surfaces/diagram/adapter";
import { DiagramTools } from "@/kickoff/surfaces/diagram/DiagramTools";

/** A skeleton as the fake reads it; the editor's own union hides the fields behind its element types. */
interface Skeleton {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  label?: { text: string };
  backgroundColor?: string;
  strokeColor?: string;
  customData?: { by?: string };
  start?: { id: string };
  end?: { id: string };
}

/** One element of the fake scene: the fields the adapter's readers look at. */
export interface FakeElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A text element's own words. */
  text?: string;
  /** The shape a text element is bound into. */
  containerId?: string;
  /** A linear element's own run of points, from its `x`/`y` outwards. */
  points?: number[][];
  isDeleted?: boolean;
  customData?: { by?: string };
  boundElements?: Array<{ id: string; type: string }>;
  startBinding?: { elementId: string; focus: number; gap: number } | null;
  endBinding?: { elementId: string; focus: number; gap: number } | null;
}

const element = (fields: FakeElement): ExcalidrawElement =>
  fields as unknown as ExcalidrawElement;

export interface FakeDiagram {
  /** The surface the harness mounts: the pane's real tools over this scene. */
  surface: Surface;
  handle: SurfaceHandle;
  adapter: DiagramAdapter;
  /** Mounts or unmounts the canvas, the way a lazily loaded View does. */
  setReady(ready: boolean): void;
  /** The scene as the fake holds it. */
  elements(): readonly ExcalidrawElement[];
  /** Opens the pane on a scene, the way the canvas opens on the room's stored slot. */
  load(elements: readonly ExcalidrawElement[]): void;
  /** The person dragging an element across the board. */
  move(id: string, dx: number, dy: number): void;
  /** The person deleting an element. */
  remove(id: string): void;
  /** What the last scroll was asked to bring into view. */
  scrolled(): ScrollTarget | null;
  /** The ids the last call marked. */
  highlighted(): readonly string[];
}

export interface FakeDiagramOptions {
  /** The scene the pane starts with. */
  elements?: readonly FakeElement[];
  /** The view's zoom, as `diagram.fit` reports it. */
  zoom?: number;
  /** What `surface.sample()` puts in the pane. */
  sample?: unknown;
}

/** The same elements as the room holds them in its stored slot. */
export const storedElements = (...held: FakeElement[]): ExcalidrawElement[] =>
  held.map(element);

/** A labelled box, the way a call draws one. */
export const box = (
  id: string,
  x: number,
  y: number,
  label?: string,
): FakeElement[] => {
  const shape: FakeElement = {
    id,
    type: "rectangle",
    x,
    y,
    width: 200,
    height: 90,
  };
  if (label === undefined) return [shape];
  return [
    { ...shape, boundElements: [{ id: `${id}-label`, type: "text" }] },
    {
      id: `${id}-label`,
      type: "text",
      x,
      y,
      width: 60,
      height: 20,
      text: label,
      containerId: id,
    },
  ];
};

export function fakeDiagram(options: FakeDiagramOptions = {}): FakeDiagram {
  const id: SurfaceId = "diagram";
  const scene: ExcalidrawElement[] = (options.elements ?? []).map(element);
  const zoom = options.zoom ?? 1;
  const listeners = new Set<() => void>();
  const markListeners = new Set<(ids: readonly string[]) => void>();
  let marks: readonly string[] = [];
  let scrolled: ScrollTarget | null = null;

  const changed = () => {
    for (const listener of [...listeners]) listener();
  };

  const live = (): readonly ExcalidrawElement[] => scene.filter(isLive);

  /** One skeleton as the converter would leave it: the element, and its label bound inside. */
  function convert(skeleton: Skeleton): ExcalidrawElement[] {
    const made: FakeElement[] = [];
    const base: FakeElement = {
      id: skeleton.id,
      type: skeleton.type,
      x: skeleton.x,
      y: skeleton.y,
      width:
        skeleton.width ??
        (skeleton.type === "text" ? (skeleton.text ?? "").length * 8 : 0),
      height: skeleton.height ?? (skeleton.type === "text" ? 20 : 0),
      customData: skeleton.customData,
    };
    if (skeleton.type === "text")
      made.push({ ...base, text: skeleton.text ?? "" });
    else if (skeleton.type === "arrow") {
      made.push({
        ...base,
        startBinding:
          skeleton.start === undefined
            ? null
            : { elementId: skeleton.start.id, focus: 0, gap: 1 },
        endBinding:
          skeleton.end === undefined
            ? null
            : { elementId: skeleton.end.id, focus: 0, gap: 1 },
      });
    } else made.push(base);

    if (skeleton.label !== undefined) {
      const label = `${skeleton.id}-label`;
      made[0] = { ...made[0], boundElements: [{ id: label, type: "text" }] };
      made.push({
        id: label,
        type: "text",
        x: skeleton.x,
        y: skeleton.y,
        width: skeleton.label.text.length * 8,
        height: 20,
        text: skeleton.label.text,
        containerId: skeleton.id,
        customData: skeleton.customData,
      });
    }
    return made.map(element);
  }

  const adapter: DiagramAdapter = {
    elements: live,
    // The scene keeps a deleted element, so its id is here too.
    takenIds: () => scene.map((element) => element.id),
    add(skeletons, carriedIds) {
      // Carrying an element through the converter leaves it where it was; the
      // fake proves the tools never lose it, so it only checks that it is here.
      for (const carried of carriedIds) {
        if (!scene.some((held) => held.id === carried))
          throw new Error(`carried ${carried} is not on the canvas`);
      }
      const converted = (skeletons as unknown as Skeleton[]).flatMap(convert);
      // As the editor does it: an element whose id the scene already holds —
      // a deleted one included — replaces that element where it stands, and
      // the call is answered with what was appended, not with that.
      const held = new Set(scene.map((element) => element.id));
      const rebuilt = new Map(
        converted.map((element) => [element.id, element]),
      );
      for (let index = 0; index < scene.length; index += 1)
        scene[index] = rebuilt.get(scene[index].id) ?? scene[index];
      const drawn = converted.filter((element) => !held.has(element.id));
      scene.push(...drawn);
      changed();
      return drawn;
    },
    // The real adapter waits out the editor's scroll animation here; the fake
    // has no canvas to animate, so it answers at once.
    async scrollTo(target) {
      scrolled = target;
    },
    clear() {
      scene.length = 0;
      changed();
    },
    zoom: () => zoom,
    onChange(callback) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    marked: () => marks,
    onMarks(callback) {
      markListeners.add(callback);
      return () => {
        markListeners.delete(callback);
      };
    },
    highlight(ids) {
      marks = ids;
      for (const listener of [...markListeners]) listener(marks);
    },
    select: () => {},
    dispose: () => {},
    getState: (): DiagramSlot => ({ elements: [...live()] }),
    summary: () => summaryOf(live()),
  };

  const handle = createSurfaceHandle(id);
  let uninstall: (() => void) | null = null;

  const surface: Surface = {
    id,
    title: SURFACE_TITLE[id],
    credit: { pane: SURFACE_TITLE[id], name: "Excalidraw", license: "MIT" },
    Tools: DiagramTools,
    View: () => null,
    catalog: { entries: [] },
    initial: () => ({ elements: [] }),
    sample: () => options.sample ?? { elements: [] },
  };

  return {
    surface,
    handle,
    adapter,
    setReady(ready) {
      if (ready) {
        uninstall ??= handle.ready(adapter);
        return;
      }
      uninstall?.();
      uninstall = null;
    },
    elements: live,
    load(held) {
      scene.length = 0;
      scene.push(...held);
      changed();
    },
    move(target, dx, dy) {
      const index = scene.findIndex((held) => held.id === target);
      if (index < 0) return;
      const held = scene[index];
      scene[index] = element({
        ...(held as unknown as FakeElement),
        x: held.x + dx,
        y: held.y + dy,
      });
      changed();
    },
    remove(target) {
      const index = scene.findIndex((held) => held.id === target);
      if (index < 0) return;
      scene[index] = element({
        ...(scene[index] as unknown as FakeElement),
        isDeleted: true,
      });
      changed();
    },
    scrolled: () => scrolled,
    highlighted: () => marks,
  };
}
