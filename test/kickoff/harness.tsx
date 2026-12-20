// The room's tools mounted the way the page mounts them — the site's registry
// and agent layer, the room's store, every surface's Tools and View, and the
// confirmation host — over the library's testing fake, so a test can call a
// tool the way an agent would and read the room back.
import {
  act,
  render,
  waitFor,
  type RenderResult,
} from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
  type FakePreset,
} from "model-context/testing";
import {
  AgentProvider,
  ConfirmationHost,
  ModelContextProvider,
  useTouched,
  type TouchedMarker,
} from "react-model-context";
import { Suspense, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Room } from "@/kickoff/components/Room";
import {
  EMPTY_ROOM,
  isEmptyRoom,
  serialize,
  STORAGE_KEY,
  type RoomState,
  type SurfaceId,
} from "@/kickoff/lib/room";
import { RoomStoreProvider, useRoom } from "@/kickoff/lib/store";
import type { Surface, SurfaceHandle } from "@/kickoff/lib/surface";

/** What the harness needs of a pane: the surface module and the handle its tools hold. */
export interface MountedSurface {
  surface: Surface;
  handle: SurfaceHandle;
}

export interface KickoffHarness {
  fake: FakeModelContext;
  /** The room as the store holds it right now. */
  state(): RoomState;
  /** The tools registered through the registry, sorted. */
  toolNames(): string[];
  /** Calls a tool the way a page-side caller would; the promise stays pending while a confirmation is open. */
  call(name: string, args?: Record<string, unknown>): Promise<unknown>;
  /** What the host's tool listing shows right now; one observation against the shim's budget. */
  observe(): string[];
  /** Tool sets the page has shown since it mounted: one for a room that registers in a single commit. */
  changes(): number;
  /** The marker the last call left with `ctx.touched`. */
  touched(): TouchedMarker | null;
  /** Waits for the fake's acks and toolchange events, inside act(). */
  settle(): Promise<void>;
  rendered: RenderResult;
  dispose(): void;
}

export interface MountOptions {
  preset?: FakePreset;
  /** The room already in storage, so the store hydrates from it. */
  room?: RoomState;
  /** The surfaces to mount, in pane order. */
  surfaces?: readonly MountedSurface[];
  /** Mounts the room as a page holding one editor, which writes that editor's slot alone. */
  single?: boolean;
  /** Renders the Views too; a surface reports ready only once its View is mounted. */
  views?: boolean;
  children?: ReactNode;
}

/** The slot a page writes: the editor it holds on a page holding one, and every slot in the room. */
const pageSurface = (
  surfaces: readonly MountedSurface[],
  single: boolean,
): SurfaceId | undefined => (single ? surfaces[0]?.surface.id : undefined);

/** Distinct tool sets in a row: registrations that land in one commit collapse into one. */
function distinctSets(fake: FakeModelContext): number {
  let count = 0;
  let previous: string | null = null;
  for (const event of fake.calls.toolchange) {
    const key = event.tools.join(",");
    if (key !== previous) count += 1;
    previous = key;
  }
  return count;
}

/**
 * Mounts the room's tool layer: the store, every surface's Tools with its own
 * handle and, with `views`, the Views that install the editors' adapters.
 */
export async function mountSurfaces(
  options: MountOptions = {},
): Promise<KickoffHarness> {
  const {
    preset = "chrome152",
    room,
    surfaces = [],
    single = false,
    views = false,
    children,
  } = options;
  if (room) window.localStorage.setItem(STORAGE_KEY, serialize(room));
  const fake = createFakeModelContext({ preset });
  const uninstall = fake.install();

  let current: RoomState = EMPTY_ROOM;
  let marker: TouchedMarker | null = null;
  const Probe = () => {
    current = useRoom();
    marker = useTouched();
    return null;
  };

  let rendered!: RenderResult;
  await act(async () => {
    rendered = render(
      <ModelContextProvider>
        <AgentProvider>
          <RoomStoreProvider surface={pageSurface(surfaces, single)}>
            <Probe />
            {surfaces.map(({ surface, handle }) => (
              <surface.Tools key={surface.id} handle={handle} />
            ))}
            {views
              ? surfaces.map(({ surface, handle }) => (
                  <Suspense key={`${surface.id}-view`} fallback={null}>
                    <surface.View handle={handle} />
                  </Suspense>
                ))
              : null}
            {children}
            <ConfirmationHost
              render={(request) => (
                <ConfirmDialog key={request.id} request={request} />
              )}
            />
          </RoomStoreProvider>
        </AgentProvider>
      </ModelContextProvider>,
    );
    await fake.settle();
  });

  const settle = async () => {
    await act(async () => {
      await fake.settle();
    });
  };

  return {
    fake,
    state: () => current,
    toolNames: () =>
      fake
        .tools()
        .map((entry) => entry.name)
        .sort(),
    call: (name, args = {}) => fake.executeTool(name, args),
    observe: () =>
      fake
        .observeTools()
        .map((entry) => entry.name)
        .sort(),
    changes: () =>
      preset === "chatgpt" ? fake.budget.changes : distinctSets(fake),
    touched: () => marker,
    settle,
    rendered,
    dispose: uninstall,
  };
}

/**
 * Mounts the whole room — header, panes, footer and panel — over the same fake,
 * with stub surfaces in place of the editors.
 */
export async function mountRoom(
  options: MountOptions = {},
): Promise<KickoffHarness> {
  const { preset = "chrome152", room, surfaces = [], single = false } = options;
  if (room) window.localStorage.setItem(STORAGE_KEY, serialize(room));
  const fake = createFakeModelContext({ preset });
  const uninstall = fake.install();

  let current: RoomState = EMPTY_ROOM;
  let marker: TouchedMarker | null = null;
  const Probe = () => {
    current = useRoom();
    marker = useTouched();
    return null;
  };

  let rendered!: RenderResult;
  await act(async () => {
    rendered = render(
      <ModelContextProvider>
        <AgentProvider>
          <RoomStoreProvider surface={pageSurface(surfaces, single)}>
            <Probe />
            <Room
              surfaces={surfaces.map((stub) => stub.surface)}
              single={single}
            />
          </RoomStoreProvider>
        </AgentProvider>
      </ModelContextProvider>,
    );
    await fake.settle();
  });
  // The room draws its panes on a grid that arrives as a chunk of its own, so a
  // room with a launch in it waits for them here, the way the browser has them a
  // moment after the first paint.
  if (surfaces.length > 0 && room !== undefined && !isEmptyRoom(room)) {
    await waitFor(() => {
      const panes = rendered.container.querySelectorAll(".kk-pane").length;
      if (panes !== surfaces.length)
        throw new Error(
          `the room has drawn ${panes} of ${surfaces.length} panes`,
        );
    });
    await act(async () => {
      await fake.settle();
    });
  }

  const settle = async () => {
    await act(async () => {
      await fake.settle();
    });
  };

  return {
    fake,
    state: () => current,
    toolNames: () =>
      fake
        .tools()
        .map((entry) => entry.name)
        .sort(),
    call: (name, args = {}) => fake.executeTool(name, args),
    observe: () =>
      fake
        .observeTools()
        .map((entry) => entry.name)
        .sort(),
    changes: () =>
      preset === "chatgpt" ? fake.budget.changes : distinctSets(fake),
    touched: () => marker,
    settle,
    rendered,
    dispose: uninstall,
  };
}

/** Runs `work` inside act() so a tool's dispatch and commit land before the assertions. */
export async function run<T>(work: () => Promise<T>): Promise<T> {
  let value!: T;
  await act(async () => {
    value = await work();
  });
  return value;
}
