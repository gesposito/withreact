"use client";

// What a surface is to the room. A surface is a pane's whole module: the tools
// it registers, the editor it renders, the summary the room reads, its rows in
// the panel, and the state it keeps in the room's store.
//
// The tools mount with the room, before the editor's chunk has loaded, so the
// whole tool set registers in one tool-set change. They talk to the editor
// through an adapter the View installs on a handle once it can take calls;
// until then a mutation answers NOT_READY and a read answers { ready: false }.
// The adapter is also the seam the room's tests fake: no editor is needed to
// prove what a surface's tools do.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";
import {
  ToolScope,
  useModelContextSupport,
  type ClientKind,
  type JsonSchema,
  type ToolExecuteContext,
  type WebMCPToolDefinition,
} from "react-model-context";
import type { PanelBadge, PanelWithheld } from "react-model-context/panel";
import type { Credit } from "@/kickoff/components/RoomFooter";
import type { EditRecord, SurfaceId } from "./room";
import { SURFACE_TITLE } from "./room";
import { useRoomStore, type RoomStore } from "./store";

export type { SurfaceId } from "./room";

/** How long a pane keeps the mark on the elements a call changed. */
export const HIGHLIGHT_MS = 1500;

/** A pane's read for the room's snapshot; each surface names its own fields. */
export type SurfaceSummary = Record<string, unknown>;

/** What the snapshot reports for a pane whose editor has not loaded. */
export interface NotReadySummary {
  ready: false;
}

export const NOT_READY_SUMMARY: NotReadySummary = { ready: false };

// ---- results ---------------------------------------------------------------

/** The codes a surface's tools answer with, beside the DECLINED a confirmation returns. */
export type SurfaceErrorCode =
  "NOT_READY" | "NO_SELECTION" | "NOT_FOUND" | "INVALID_INPUT";

export interface SurfaceFailure {
  ok: false;
  error: { code: SurfaceErrorCode; message: string };
}

export const failure = (
  code: SurfaceErrorCode,
  message: string,
): SurfaceFailure => ({ ok: false, error: { code, message } });

/** The answer while the pane's editor has not loaded; nothing was changed. */
export const notReady = (surface: SurfaceId): SurfaceFailure =>
  failure(
    "NOT_READY",
    `The ${SURFACE_TITLE[surface]} pane is still loading in the page; nothing was changed. Call kickoff.snapshot and try again.`,
  );

/** The answer for a tool that works on what the person has selected while they have selected nothing. */
export const noSelection = (surface: SurfaceId): SurfaceFailure =>
  failure(
    "NO_SELECTION",
    `Nothing is selected in the ${SURFACE_TITLE[surface]} pane; this tool works on the person's selection, so ask them to select something first.`,
  );

/**
 * A tool definition in a list of tools: the definition keeps its own argument
 * type where it is written, while the list itself is heterogeneous.
 */
export const defineTool = <S extends JsonSchema | undefined>(
  def: WebMCPToolDefinition<S>,
): WebMCPToolDefinition => def as WebMCPToolDefinition;

/** The optional signature a machine agent adds so the room attributes the call to it rather than to the browser's agent. */
export const asSchema = {
  type: "string",
  minLength: 1,
  maxLength: 60,
  description:
    'Your name when you are a machine agent reaching this tab through DevTools, for example "Claude Code"; omit it when you are the browser\'s agent.',
} as const;

/** The browser's agent as the room names it: ChatGPT on the shim, Chrome on the native client, Agent anywhere else. */
export const AGENT_NAME: Record<ClientKind | "unknown", string> = {
  "chatgpt-shim": "ChatGPT",
  "chrome-native": "Chrome",
  polyfill: "Agent",
  none: "Agent",
  unknown: "Agent",
};

/** The person at the keyboard, as the room's records name them. */
export const PERSON_NAME = "You";

/** Whom a call speaks for: the machine agent named by `as`, otherwise the browser's agent. */
export const callerName = (agent: string, as: string | undefined): string =>
  as !== undefined && as.trim() !== "" ? as.trim() : agent;

/** The browser's agent as the tools name it, from the registry's client. */
export function useAgentName(): string {
  const { client } = useModelContextSupport();
  return AGENT_NAME[client];
}

// ---- the adapter and its handle --------------------------------------------

/**
 * What a surface's View installs once its editor can take calls. A surface
 * extends this with the editing methods its own tools need; the room only ever
 * asks for these four.
 */
export interface SurfaceAdapter {
  /** The pane's slot as the room stores it, read from the live editor. */
  getState(): unknown;
  /** The pane's read for the room's snapshot, computed at call time. */
  summary(): SurfaceSummary;
  /** Marks the elements a call changed, for at least HIGHLIGHT_MS. */
  highlight(ids: readonly string[]): void;
  /** Puts the person's selection on these elements, where the editor has one. */
  select?(ids: readonly string[]): void;
}

/**
 * The seam between a pane's tools and its editor: the tools hold it from mount,
 * the View fills it. The room only ever asks for the base contract; a surface
 * reads its own adapter type back with `adapterOf`.
 */
export interface SurfaceHandle {
  readonly id: SurfaceId;
  /** Installed by the View once its editor can take calls; returns the uninstall. */
  ready(adapter: SurfaceAdapter): () => void;
  /** The installed adapter, or null while the View has not loaded. */
  adapter(): SurfaceAdapter | null;
  isReady(): boolean;
  subscribe(listener: () => void): () => void;
  /** Runs `work` on the adapter, or answers NOT_READY without touching anything. */
  withAdapter<T>(work: (adapter: SurfaceAdapter) => T): T | SurfaceFailure;
  /** The pane's summary, or `{ ready: false }` while its View has not loaded. */
  summary(): SurfaceSummary | NotReadySummary;
  /** The slot the editor holds now, or undefined while the View has not loaded. */
  state(): unknown;
}

export function createSurfaceHandle(id: SurfaceId): SurfaceHandle {
  let installed: SurfaceAdapter | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  return {
    id,
    ready(adapter) {
      installed = adapter;
      notify();
      return () => {
        if (installed !== adapter) return;
        installed = null;
        notify();
      };
    },
    adapter: () => installed,
    isReady: () => installed !== null,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    withAdapter(work) {
      return installed === null ? notReady(id) : work(installed);
    },
    summary: () =>
      installed === null ? NOT_READY_SUMMARY : installed.summary(),
    state: () => installed?.getState(),
  };
}

/**
 * The pane's adapter under the surface's own type. The room installs and reads
 * the base contract; a surface knows what its View put there, and names it at
 * this one seam rather than at every call.
 */
export const adapterOf = <A extends SurfaceAdapter>(
  handle: SurfaceHandle,
): A | null => handle.adapter() as A | null;

/**
 * A read tool's answer: what the editor holds now, or `{ ready: false }` in
 * place of content while the pane's View has not loaded.
 */
export function surfaceRead<A extends SurfaceAdapter, T>(
  handle: SurfaceHandle,
  work: (adapter: A) => T,
): T | NotReadySummary {
  const adapter = adapterOf<A>(handle);
  return adapter === null ? NOT_READY_SUMMARY : work(adapter);
}

/** Whether the pane's editor has reported ready; re-renders the pane when it does. */
export function useSurfaceReady(handle: SurfaceHandle): boolean {
  const isReady = useCallback(() => handle.isReady(), [handle]);
  return useSyncExternalStore(handle.subscribe, isReady, () => false);
}

/** How long a surface waits after an editor change before it puts the pane's slot in the room. */
export const SERIALISE_DELAY_MS = 300;

/**
 * The report a surface's View makes when the person changed something in its
 * editor: the pane's slot goes into the room, debounced, which moves the room's
 * revision so an agent can tell that the room moved under it. A slot that comes
 * back the same — the tool that just wrote it already put it there — is not a
 * change and moves nothing.
 */
export function useSurfaceChanged(
  handle: SurfaceHandle,
  delayMs: number = SERIALISE_DELAY_MS,
): () => void {
  const store = useRoomStore();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  return useCallback(() => {
    if (timer.current !== null) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      store.dispatch({
        type: "touch",
        surface: handle.id,
        state: handle.state(),
      });
    }, delayMs);
  }, [store, handle, delayMs]);
}

/** Installs `adapter` on the handle for as long as the View is mounted. */
export function useSurfaceAdapter(
  handle: SurfaceHandle,
  adapter: SurfaceAdapter,
): void {
  useEffect(() => handle.ready(adapter), [handle, adapter]);
}

// ---- edits -----------------------------------------------------------------

export interface EditInput {
  /** The caller the edit is attributed to: `as` when the call gave one, else the browser's agent. */
  by: string;
  /** One line for the pane header and the room's records. */
  summary: string;
  /** The elements the call changed; they are marked in the editor and reported to the panel. */
  ids?: readonly string[];
}

/**
 * Closes a mutating tool: marks the elements it changed in the editor, appends
 * the edit record with the slot the editor now holds — which moves the room's
 * revision — waits for the commit that shows both, and reports the touched ids
 * to the caller and the panel.
 */
export async function recordEdit(
  store: RoomStore,
  ctx: ToolExecuteContext,
  handle: SurfaceHandle,
  edit: EditInput,
): Promise<EditRecord> {
  const ids = edit.ids ?? [];
  if (ids.length > 0) handle.adapter()?.highlight(ids);
  const record: EditRecord = {
    at: Date.now(),
    surface: handle.id,
    by: edit.by,
    summary: edit.summary,
  };
  store.dispatch({
    type: "edit",
    surface: handle.id,
    record,
    state: handle.state(),
  });
  await ctx.commit();
  if (ids.length > 0) ctx.touched(ids);
  return record;
}

// ---- the surface itself ----------------------------------------------------

/** One row the panel draws for a surface's tool. */
export interface SurfaceCatalogEntry {
  /** The full name as registered. */
  name: string;
  badges?: PanelBadge[];
  /** Sample arguments for the panel's console. */
  sample?: unknown;
}

/** What a surface tells the panel about its own tools. */
export interface SurfaceCatalog {
  entries: readonly SurfaceCatalogEntry[];
  /** The tools under the surface's selection scope, listed in their own group. */
  selection?: readonly SurfaceCatalogEntry[];
  /** Capabilities the surface never registers, with the reason each stays the person's. */
  withheld?: readonly PanelWithheld[];
}

export interface SurfaceProps {
  handle: SurfaceHandle;
}

export interface Surface {
  id: SurfaceId;
  /** The pane's title, in its header, in the room's header and in the panel. */
  title: string;
  /** The editor this pane draws with, for the attribution footer and the README. */
  credit: Credit;
  /** Registers the pane's tools; mounts with the room, before the editor loads. */
  Tools: ComponentType<SurfaceProps>;
  /** The editor; loaded lazily and only in the browser. */
  View: ComponentType<SurfaceProps>;
  catalog: SurfaceCatalog;
  /** The slot the pane starts from when the room has none stored. */
  initial(): unknown;
  /** The slot the sample launch puts in this pane. */
  sample(): unknown;
}

/** The panel's group key for a surface's selection scope. */
export const selectionScopeKey = (surface: SurfaceId): string =>
  `${surface}.selection`;

export interface SurfaceSelectionScopeProps {
  /** True while the person holds a selection in this surface's editor. */
  active: boolean;
  children: ReactNode;
}

/**
 * A surface's selection scope: the tools that work on what the person has
 * selected. They follow the selection on a client that can take the change,
 * and on the ChatGPT shim — where a tool-set change is a scarce resource — the
 * scope stays on after its first enable, and the tools themselves answer
 * NO_SELECTION when there is nothing to work on.
 */
export function SurfaceSelectionScope({
  active,
  children,
}: SurfaceSelectionScopeProps) {
  const { client } = useModelContextSupport();
  const sticky = client === "chatgpt-shim";
  // The first enable is remembered during the render that sees it, so a
  // collapsing selection costs no tool-set change on a client that counts them.
  const [everActive, setEverActive] = useState(false);
  if (active && !everActive) setEverActive(true);
  const enabled = active || (sticky && everActive);
  // No prefix: a surface's tools are written with the names they register
  // under, in the scope or out of it; the scope only follows the person's hand.
  return <ToolScope enabled={enabled}>{children}</ToolScope>;
}

/** The handles the room holds, one per registered surface. */
export type SurfaceHandles = ReadonlyMap<SurfaceId, SurfaceHandle>;

/** One handle per surface, made on the room's first render and kept for its life. */
export function useSurfaceHandles(
  surfaces: readonly Surface[],
): SurfaceHandles {
  const [handles] = useState(
    () =>
      new Map(
        surfaces.map((surface) => [
          surface.id,
          createSurfaceHandle(surface.id),
        ]),
      ),
  );
  return handles;
}
