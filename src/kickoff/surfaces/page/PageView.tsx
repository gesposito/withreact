"use client";

// The Page pane's editor: a Puck page builder that exists only in the browser.
// The chunk lands after the room's first paint; when it does, the adapter goes
// on the pane's handle and the tools that have been registered since the room
// mounted start answering with the live page instead of NOT_READY.
//
// The adapter is built here rather than beside its contract in adapter.ts,
// because it reads the editor through Puck's own hook, and that hook only works
// inside the editor's tree. The installer that carries it therefore lives in
// the header, which is the one part of the tree Puck lets a host render into.
import {
  cloneElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Puck, useGetPuck, type PuckApi } from "@measured/puck";
import "@measured/puck/puck.css";
import { SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import {
  useRoomSelector,
  useRoomStore,
  type RoomStore,
} from "@/kickoff/lib/store";
import {
  adapterOf,
  HIGHLIGHT_MS,
  useSurfaceChanged,
  type SurfaceHandle,
  type SurfaceProps,
} from "@/kickoff/lib/surface";
import { PaneSkeleton } from "@/kickoff/components/Pane";
import { PAGE_CONFIG, PageMarksProvider, type PageData } from "./config";
import {
  createPageMarkStore,
  createPageMetaStore,
  findBlock,
  mintId,
  pageSlotOf,
  summaryOf,
  titleOf,
  type PageAdapter,
  type PageMarkStore,
  type PageMetaStore,
  type PageSlot,
} from "./adapter";

/** The zone the page's own blocks sit in; Puck names the root's default zone this. */
export const ROOT_ZONE = "root:default-zone";

/** The pane's own id, as the room knows it. */
const PAGE = "page" as const;

export interface PageAdapterOptions {
  /** How long the mark stays on the blocks a call changed. */
  markMs?: number;
}

/**
 * The adapter over a live editor. Every method reads or writes the page at the
 * moment it is called, so a block the person dragged is in the next read
 * without a save step, and a tool's write lands on the page they are looking
 * at.
 */
export function createPageAdapter(
  getPuck: () => PuckApi,
  meta: PageMetaStore,
  marks: PageMarkStore,
  options: PageAdapterOptions = {},
): PageAdapter {
  const { markMs = HIGHLIGHT_MS } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const data = (): PageData => getPuck().appState.data as PageData;

  /** Brings a block into view in the pane; the preview is part of this document, so it is one query away. */
  const scrollTo = (id: string) => {
    if (typeof document === "undefined") return;
    const element = document.querySelector(`[data-block="${id}"]`);
    if (element instanceof HTMLElement)
      element.scrollIntoView?.({ block: "nearest" });
  };

  return {
    data,
    setData(update) {
      getPuck().dispatch({
        type: "setData",
        data: (previous) => update(previous as PageData),
      });
    },
    find: (id) => findBlock(data(), id),
    nextId: (type) => mintId(type, data(), meta.nextSeq),
    seq: () => meta.seq(),
    published: () => meta.published(),
    title: () => titleOf(data()),
    // The index a selection needs is resolved here, at the moment of the call:
    // the person may have dragged the block since the caller last read the page.
    select(ids) {
      const puck = getPuck();
      const id = ids[0];
      if (id === undefined) {
        puck.dispatch({ type: "setUi", ui: { itemSelector: null } });
        return;
      }
      const found = findBlock(data(), id);
      if (found === null) return;
      const selector = puck.getSelectorForId(id) ?? {
        index: found.index,
        zone: ROOT_ZONE,
      };
      puck.dispatch({
        type: "setUi",
        ui: { itemSelector: selector, rightSideBarVisible: true },
      });
      scrollTo(id);
    },
    // The mark is on the pane, not in the page: it comes off with the timer and
    // the published copy carries no trace of it.
    highlight(ids) {
      if (ids.length === 0) return;
      marks.set(ids);
      scrollTo(ids[0]);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        marks.set([]);
      }, markMs);
    },
    dispose() {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
    },
    getState: (): PageSlot => ({
      data: data(),
      seq: meta.seq(),
      published: meta.published(),
    }),
    summary: () => summaryOf(data(), meta.published()),
  };
}

interface InstallerProps {
  handle: SurfaceHandle;
  meta: PageMetaStore;
  marks: PageMarkStore;
}

/**
 * The one component inside the editor's tree the pane owns. It reads the live
 * editor through Puck's hook and puts the adapter on the pane's handle, so the
 * tools — which mounted with the room, outside Puck — start answering from the
 * page. Reinstalling it changes no tool: the tools never see the editor.
 */
function AdapterInstaller({ handle, meta, marks }: InstallerProps) {
  const getPuck = useGetPuck();
  const adapter = useMemo(
    () => createPageAdapter(getPuck, meta, marks),
    [getPuck, meta, marks],
  );
  useEffect(() => {
    const uninstall = handle.ready(adapter);
    return () => {
      uninstall();
      adapter.dispose();
    };
  }, [adapter, handle]);
  return null;
}

interface HeaderProps extends InstallerProps {
  /** The person's press, with the page as the editor holds it at that moment. */
  onPublish: (data: PageData) => void;
}

/**
 * The pane's header: the Publish button, the note that says no tool reaches it,
 * and the stamp the person's press leaves behind. The adapter is installed from
 * here because this is the one place a host renders inside the editor's tree.
 *
 * The button is the pane's own rather than the editor's: the editor draws its
 * Publish as a span with no type, which no keyboard reaches, and this is the
 * one control on the page that stays the person's. It publishes what the editor
 * holds at the moment of the press, which is what the editor's own control does.
 */
function PageHeader({ handle, meta, marks, onPublish }: HeaderProps) {
  const published = useSyncExternalStore(
    meta.subscribe,
    meta.published,
    () => null,
  );
  const press = () => {
    const page = adapterOf<PageAdapter>(handle);
    if (page !== null) onPublish(page.data());
  };
  return (
    <>
      <AdapterInstaller handle={handle} meta={meta} marks={marks} />
      {published === null ? null : (
        <Link
          className="pg-stamp"
          href="/kickoff/published"
          title={new Date(published.at).toLocaleString()}
        >
          Published
        </Link>
      )}
      <span className="pg-publish">
        <span className="pg-lock">withheld from agents</span>
        <button type="button" className="btn btn-primary" onClick={press}>
          Publish
        </button>
      </span>
    </>
  );
}

const selectHydrated = (state: RoomState): boolean => state.hydrated;

/** The pane's slot as the room stored it. */
const storedSlot = (store: RoomStore): PageSlot =>
  pageSlotOf(store.getState().surfaces.page);

/**
 * The editor itself. It opens on the slot the room stored — Puck holds the page
 * from there on, so the slot is read once — and carries on the counter its ids
 * are minted from, so a block inserted after a reload never takes an id the
 * page already has.
 */
function PageEditor({ handle }: SurfaceProps) {
  const store = useRoomStore();
  const changed = useSurfaceChanged(handle);
  const [marks] = useState(createPageMarkStore);
  const [slot] = useState(() => storedSlot(store));
  // The counter and the published copy live beside the page rather than in it,
  // and beside React rather than in a render, so a tool reads what the person left.
  const [meta] = useState(() => createPageMetaStore(slot.seq, slot.published));

  /** The person's press: the page as it stands becomes the published copy. */
  const publish = useCallback(
    (data: PageData) => {
      meta.publish(data, Date.now());
      store.dispatch({ type: "touch", surface: PAGE, state: handle.state() });
    },
    [handle, meta, store],
  );

  // The editor's header is the one place a host renders inside its tree, so the
  // pane's own header goes there: the adapter installer, the Publish button and
  // the stamp. The editor draws that header as a <header> element, which is the
  // page's banner landmark; inside a pane it is a title bar, and the room's own
  // header is the page's one banner, so the element is passed through with its
  // landmark role taken off and everything in it left as it is.
  const overrides = useMemo(
    () => ({
      header: ({ children }: { children: ReactNode }) =>
        cloneElement(children as ReactElement<{ role?: string }>, {
          role: "presentation",
        }),
      headerActions: () => (
        <PageHeader
          handle={handle}
          meta={meta}
          marks={marks}
          onPublish={publish}
        />
      ),
    }),
    [handle, marks, meta, publish],
  );

  return (
    <PageMarksProvider value={marks}>
      <div className="pg">
        <Puck
          config={PAGE_CONFIG}
          data={slot.data}
          ui={{ leftSideBarVisible: false }}
          iframe={{ enabled: false }}
          overrides={overrides}
          onChange={changed}
          onPublish={publish}
        />
      </div>
    </PageMarksProvider>
  );
}

export default function PageView({ handle }: SurfaceProps) {
  const hydrated = useRoomSelector(selectHydrated);
  // The room reads its key after mount; the editor opens on what it found, so
  // it waits for that read rather than opening on an empty page and replacing it.
  if (!hydrated) return <PaneSkeleton title={SURFACE_TITLE.page} />;
  return <PageEditor handle={handle} />;
}
