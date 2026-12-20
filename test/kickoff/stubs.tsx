// A surface with no editor behind it: the same contract the real panes
// implement — tools that mount with the room, a View that installs an adapter
// when its editor is ready, a summary, a sample and catalog rows — over a list
// of strings a test can drive. The room's own behaviour is provable without
// loading Tiptap, Excalidraw or Puck.
import { lazy, useEffect, useMemo, useSyncExternalStore } from "react";
import { declined, defineSchema, useWebMCPTools } from "react-model-context";
import type { PanelWithheld } from "react-model-context/panel";
import type { SurfaceId } from "@/kickoff/lib/room";
import { SURFACE_TITLE } from "@/kickoff/lib/room";
import {
  asSchema,
  defineTool,
  callerName,
  createSurfaceHandle,
  noSelection,
  notReady,
  recordEdit,
  surfaceRead,
  SurfaceSelectionScope,
  useAgentName,
  useSurfaceAdapter,
  useSurfaceChanged,
  type Surface,
  type SurfaceAdapter,
  type SurfaceHandle,
  type SurfaceProps,
  type SurfaceSummary,
} from "@/kickoff/lib/surface";
import { useRoomStore } from "@/kickoff/lib/store";

/** What the stub editor holds: a list of lines, each with an id. */
export interface StubItem {
  id: string;
  text: string;
}

export interface StubAdapter extends SurfaceAdapter {
  add(text: string): StubItem;
}

export interface StubSurface {
  surface: Surface;
  /** The handle the tool-level harness passes; the room makes its own. */
  handle: SurfaceHandle;
  /** The editor behind the pane: what the person types goes through here. */
  adapter: StubAdapter;
  /** Mounts or unmounts the editor, the way a lazily loaded View does. */
  setReady(ready: boolean): void;
  /** Puts the person's selection in this editor, or takes it away. */
  setSelection(active: boolean): void;
  items(): readonly StubItem[];
  /** The ids the last call marked in the editor. */
  highlighted(): readonly string[];
}

export interface StubOptions {
  /** What the pane reports to the room's snapshot; the item list by default. */
  summary?: (items: readonly StubItem[]) => SurfaceSummary;
  /** The slot the sample launch puts in this pane. */
  sample?: unknown;
  /** Registered with a selection scope; true by default. */
  selection?: boolean;
}

const addSchema = defineSchema<{ text: string; as?: string }>({
  type: "object",
  properties: {
    text: {
      type: "string",
      minLength: 1,
      maxLength: 200,
      description: "The line to add.",
    },
    as: asSchema,
  },
  required: ["text"],
  additionalProperties: false,
});

const emptySchema = defineSchema<Record<string, never>>({
  type: "object",
  properties: {},
  additionalProperties: false,
});

/** What each real pane withholds, so the room's composed list is the one the panel shows. */
const WITHHELD: Partial<Record<SurfaceId, PanelWithheld[]>> = {
  diagram: [{ name: "diagram.export", why: "sharing a drawing stays human" }],
  page: [{ name: "page.publish", why: "publishing stays human" }],
  plan: [
    { name: "plan.send_invites", why: "inviting people stays human" },
    { name: "plan.clear_week", why: "a whole week is never one call" },
  ],
};

const replaceSchema = defineSchema<{ text: string; as?: string }>({
  type: "object",
  properties: {
    text: {
      type: "string",
      minLength: 1,
      maxLength: 200,
      description: "What to put in place of the selection.",
    },
    as: asSchema,
  },
  required: ["text"],
  additionalProperties: false,
});

export function stubSurface(
  id: SurfaceId,
  options: StubOptions = {},
): StubSurface {
  const {
    summary = (items) => ({
      count: items.length,
      items: items.map((item) => item.text),
    }),
    sample,
    selection = true,
  } = options;
  const editor = {
    items: [] as StubItem[],
    selection: false,
    ready: false,
    highlighted: [] as string[],
  };
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of [...listeners]) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  let nextId = 0;

  const adapter: StubAdapter = {
    getState: () => ({ items: editor.items.map((item) => ({ ...item })) }),
    summary: () => summary(editor.items),
    highlight: (ids) => {
      editor.highlighted = [...ids];
    },
    select: (ids) => {
      editor.selection = ids.length > 0;
      emit();
    },
    add(text) {
      nextId += 1;
      const item = { id: `${id}-${nextId}`, text };
      editor.items = [...editor.items, item];
      emit();
      return item;
    },
  };

  const handle = createSurfaceHandle(id);

  function Editor({ handle: paneHandle }: SurfaceProps) {
    useSurfaceAdapter(paneHandle, adapter);
    // The editor reports every change, whoever made it; the room takes the
    // pane's slot from the adapter. No wait here: a test drives the clock.
    const changed = useSurfaceChanged(paneHandle, 0);
    useEffect(() => subscribe(changed), [changed]);
    const items = useSyncExternalStore(
      subscribe,
      () => editor.items,
      () => editor.items,
    );
    return <div data-testid={`${id}-editor`}>{items.length} lines</div>;
  }

  // The editor arrives as its own chunk: the pane suspends until `setReady`
  // resolves it, the way a lazily imported editor lands after first paint.
  let arrive: () => void = () => {};
  const chunk = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  const View = lazy(async () => {
    await chunk;
    return { default: Editor };
  });

  function SelectionTools({ handle: paneHandle }: SurfaceProps) {
    const store = useRoomStore();
    const agent = useAgentName();
    const defs = useMemo(
      () => [
        defineTool({
          name: `${id}.replace_selection`,
          title: `Replace the selection in ${SURFACE_TITLE[id]}`,
          description: `Puts your text in place of what the person has selected in the ${SURFACE_TITLE[id]} pane.`,
          inputSchema: replaceSchema,
          annotations: { readOnlyHint: false },
          execute: async ({ text, as }, ctx) => {
            if (!editor.selection) return noSelection(id);
            const item = adapter.add(text);
            await recordEdit(store, ctx, paneHandle, {
              by: callerName(agent, as),
              summary: `replaced the selection`,
              ids: [item.id],
            });
            return { ok: true, id: item.id };
          },
        }),
      ],
      [paneHandle, store, agent],
    );
    useWebMCPTools(defs, { owner: `${id}SelectionTools` });
    return null;
  }

  function Tools({ handle: paneHandle }: SurfaceProps) {
    const store = useRoomStore();
    const agent = useAgentName();
    const selected = useSyncExternalStore(
      subscribe,
      () => editor.selection,
      () => false,
    );
    const defs = useMemo(
      () => [
        defineTool({
          name: `${id}.get`,
          title: `Read the ${SURFACE_TITLE[id]} pane`,
          description: `Everything in the ${SURFACE_TITLE[id]} pane right now, read from the editor at call time.`,
          inputSchema: emptySchema,
          annotations: { readOnlyHint: true, untrustedContentHint: true },
          execute: () =>
            surfaceRead(paneHandle, (live: StubAdapter) => ({
              ok: true,
              ...live.summary(),
            })),
        }),
        defineTool({
          name: `${id}.clear`,
          title: `Empty the ${SURFACE_TITLE[id]} pane`,
          description: `Removes everything in the ${SURFACE_TITLE[id]} pane. Destructive and not undoable, so the person is asked in the page first.`,
          inputSchema: emptySchema,
          annotations: { readOnlyHint: false, consequentialHint: true },
          execute: async (_args, ctx) => {
            if (!paneHandle.isReady()) return notReady(id);
            const decision = await ctx.confirm({
              title: `Empty the ${SURFACE_TITLE[id]} pane?`,
              detail: `− ${editor.items.length} lines\n− no undo`,
            });
            if (!decision.confirmed) return declined(decision.reason);
            const removed = editor.items.length;
            editor.items = [];
            emit();
            await recordEdit(store, ctx, paneHandle, {
              by: callerName(agent, undefined),
              summary: "emptied the pane",
            });
            return { ok: true, removed };
          },
        }),
        defineTool({
          name: `${id}.add`,
          title: `Add to the ${SURFACE_TITLE[id]} pane`,
          description: `Adds one line to the ${SURFACE_TITLE[id]} pane and marks it for the person.`,
          inputSchema: addSchema,
          annotations: { readOnlyHint: false },
          execute: async ({ text, as }, ctx) => {
            if (!paneHandle.isReady()) return notReady(id);
            const item = adapter.add(text);
            const record = await recordEdit(store, ctx, paneHandle, {
              by: callerName(agent, as),
              summary: `added ${text}`,
              ids: [item.id],
            });
            return {
              ok: true,
              id: item.id,
              by: record.by,
              revision: store.getState().revision,
            };
          },
        }),
      ],
      [paneHandle, store, agent],
    );
    useWebMCPTools(defs, { owner: `${id}Tools` });
    if (!selection) return null;
    return (
      <SurfaceSelectionScope active={selected}>
        <SelectionTools handle={paneHandle} />
      </SurfaceSelectionScope>
    );
  }

  const surface: Surface = {
    id,
    title: SURFACE_TITLE[id],
    credit: {
      pane: SURFACE_TITLE[id],
      name: `${SURFACE_TITLE[id]} editor`,
      license: "MIT",
    },
    Tools,
    View,
    catalog: {
      entries: [
        { name: `${id}.get`, badges: ["read-only"], sample: {} },
        { name: `${id}.add`, badges: [], sample: { text: "a line" } },
        {
          name: `${id}.clear`,
          badges: ["asks-you", "destructive"],
          sample: {},
        },
      ],
      selection: selection
        ? [
            {
              name: `${id}.replace_selection`,
              badges: [],
              sample: { text: "a line" },
            },
          ]
        : undefined,
      withheld: WITHHELD[id],
    },
    initial: () => ({ items: [] }),
    sample: () =>
      sample ?? {
        items: [{ id: `${id}-sample`, text: `${SURFACE_TITLE[id]} sample` }],
      },
  };

  return {
    surface,
    handle,
    adapter,
    setReady(ready) {
      editor.ready = ready;
      if (ready) arrive();
      emit();
    },
    setSelection(active) {
      editor.selection = active;
      emit();
    },
    items: () => editor.items,
    highlighted: () => editor.highlighted,
  };
}
