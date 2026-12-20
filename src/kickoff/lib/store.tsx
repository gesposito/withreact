"use client";

// The room store: an external store read through useSyncExternalStore so the
// tools' execute closures and the React tree share one state object. The first
// client render matches the server (the empty room); after mount the stored
// room is read, and every later change is written back to `kickoff:v1` within
// half a second. An empty room stores nothing: starting over removes the key.
// The stored room is read again whenever the person comes back to the tab and
// the key holds something other than what this tab last read from it or wrote
// to it.
//
// A page writes what it owns. The room holds every editor, so it writes the
// whole room; a page holding one editor reads the key at write time and puts
// its own slot and its own records into the room stored there, leaving the
// launch, the layout, the focus and the other three slots as it found them —
// and then holds the room it wrote, so what it merged into is on its screen and
// under its key at once.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  deserialize,
  EMPTY_ROOM,
  isEmptyRoom,
  MAX_EDITS,
  reduce,
  sameSlot,
  serialize,
  STORAGE_KEY,
  WRITE_DELAY_MS,
  type EditRecord,
  type RoomAction,
  type RoomState,
  type SurfaceId,
} from "./room";

export interface RoomStore {
  getState(): RoomState;
  dispatch(action: RoomAction): RoomState;
  subscribe(listener: () => void): () => void;
}

export function createRoomStore(initial: RoomState = EMPTY_ROOM): RoomStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch(action) {
      const next = reduce(state, action);
      if (next === state) return state;
      state = next;
      for (const listener of [...listeners]) listener();
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * What this tab last read from the room's key or wrote to it: the exact value,
 * and null while the key held nothing, beside the edit records and the page's
 * own slot its room held at that moment.
 *
 * The value is what a re-read is measured against: a stored value that differs
 * from it was left by another tab, and one that matches is this tab's own,
 * whatever revision either of them carries. The records are what a page's own
 * writes are measured against: a record in the room that is not one of these is
 * one this tab has produced since, and is the tab's to append. The slot is what
 * a page's own changes are measured against: a slot still equal to this one is
 * one the page has not moved since, whoever has written that slot under the key
 * in the meantime, so the page has nothing of its own to store.
 */
export interface StoredMark {
  value: string | null;
  edits: readonly EditRecord[];
  slot: unknown;
}

export const createStoredMark = (): StoredMark => ({
  value: null,
  edits: [],
  slot: undefined,
});

export interface PersistOptions {
  key?: string;
  /** How long a change waits before the room is written; the last change in a burst wins. */
  delayMs?: number;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** Kept in step with what this tab writes, for the re-read of `freshenOnReturn`. */
  mark?: StoredMark;
  /** The one surface a page holds, and the only slot it writes; the room passes none. */
  surface?: SurfaceId;
}

/** The storage the room writes to, or null when the tab has none (private mode, blocked). */
function safeStorage(): Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The stored room with one page's own slot and own records in it: the launch,
 * the layout, the focus and the other three slots stay as the key holds them,
 * and the revision moves one past the stored one, so two pages writing in turn
 * each move it and neither loses what the other stored. A page with no slot of
 * its own yet — nothing serialised — leaves the stored slot where it is.
 */
function mergeSlot(
  stored: RoomState,
  surface: SurfaceId,
  slot: unknown,
  mine: readonly EditRecord[],
): RoomState {
  return {
    ...stored,
    surfaces:
      slot === undefined
        ? stored.surfaces
        : { ...stored.surfaces, [surface]: slot },
    edits: [...stored.edits, ...mine].slice(-MAX_EDITS),
    revision: stored.revision + 1,
  };
}

export interface Persisted {
  /** Writes a change still waiting on the timer; with nothing waiting it writes nothing. */
  flush(): void;
  /** Stops writing the room back; a change still waiting on the timer is written first. */
  detach(): void;
}

/**
 * Writes the room back to its key, debounced, and removes the key while the
 * room is empty. The notification that hydrates the store is skipped: the room
 * a stored value could not supply is replaced on the next change, not before.
 * Returns the flush the freshening path calls before it reads, and the detach.
 *
 * A page that named the surface it holds writes that slot alone: it reads the
 * key at the moment of the write, merges into what it finds, takes the room it
 * wrote — so the launch and the other three slots on its screen are the stored
 * ones from then on — and writes nothing when neither its slot nor its records
 * have moved: the focus and the layout are the room's to store. A key holding
 * no room it can read is the launch it has just loaded while the page has read
 * or written nothing there, and another page's "Start over" once it has: then
 * the page writes nothing and keeps what it holds, and empties when the person
 * comes back to it, as it does on returning to a key that has been cleared.
 */
export function persist(
  store: RoomStore,
  options: PersistOptions = {},
): Persisted {
  const {
    key = STORAGE_KEY,
    delayMs = WRITE_DELAY_MS,
    storage = safeStorage(),
    mark = createStoredMark(),
    surface,
  } = options;
  if (storage === null) return { flush: () => {}, detach: () => {} };
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hydrationSeen = store.getState().hydrated;

  const put = (room: RoomState) => {
    const written = serialize(room);
    storage.setItem(key, written);
    mark.value = written;
    markRoom(store, mark, surface);
  };

  /** `final` is the flush of a page coming off the screen, which writes but no longer changes the room. */
  const write = (final: boolean) => {
    timer = null;
    const state = store.getState();
    try {
      if (isEmptyRoom(state)) {
        // "Start over" here: the key goes with the room. A page with nothing
        // under the key removes nothing, so a launch another page has just
        // loaded is left where it is.
        if (mark.value !== null) storage.removeItem(key);
        mark.value = null;
        markRoom(store, mark, surface);
        return;
      }
      if (surface === undefined) {
        put(state);
        return;
      }
      const stored = deserialize(storage.getItem(key));
      if (stored === null) {
        if (mark.value === null) {
          // No room under the key and none read from it: the room in this page
          // is the only one there is — the launch the person has just loaded.
          put(state);
          return;
        }
        // Another page pressed "Start over" while this one was away. Merging
        // into an absent room, or writing the whole one this page holds, would
        // put back the launch the person has just cleared, so the page writes
        // nothing and goes on showing what it has — the change that reached it
        // included. The mark still names the value this page read, so the
        // freshening rule empties the page when the person comes back to it.
        return;
      }
      const slot = state.surfaces[surface];
      // The records this page has produced: the ones its room holds that were
      // not in it when the page last read the key or wrote to it.
      const mine = state.edits.filter((record) => !mark.edits.includes(record));
      // Nothing of this page's own has moved since it last read the key or wrote
      // to it: a focus, a layout or a room it has just read back is the room's
      // to write, not one editor's page's. The slot it marked is what its own
      // is measured against rather than the stored one, so a page that only
      // changed focus does not put its copy back over the slot another page has
      // written since.
      if (mine.length === 0 && sameSlot(mark.slot, slot)) return;
      const merged = mergeSlot(stored, surface, slot, mine);
      const written = serialize(merged);
      storage.setItem(key, written);
      // The page takes the room it wrote, mark and all: the value under the key
      // is a room this page holds rather than one nobody stored, so the launch
      // and the other three slots on its screen are the stored ones and its next
      // freshening still has something to tell. Its editors are holding the slot
      // in it, so the generation stays where it is and none of them opens again;
      // a page on its way off the screen takes nothing, there being no one left
      // to show it to.
      if (!final) store.dispatch({ type: "merged", state: merged });
      mark.value = written;
      markRoom(store, mark, surface);
    } catch {
      // Nothing to do when storage is full or blocked; the room in the tab keeps
      // working, and the mark still names what the key holds for this tab.
    }
  };

  const unsubscribe = store.subscribe(() => {
    if (!store.getState().hydrated) return;
    if (!hydrationSeen) {
      hydrationSeen = true;
      return;
    }
    if (timer === null) timer = setTimeout(() => write(false), delayMs);
  });

  return {
    flush: () => {
      if (timer === null) return;
      clearTimeout(timer);
      write(false);
    },
    detach: () => {
      unsubscribe();
      if (timer !== null) {
        clearTimeout(timer);
        write(true);
      }
    },
  };
}

const StoreContext = createContext<RoomStore | null>(null);

const getServerState = (): RoomState => EMPTY_ROOM;

/** What localStorage holds under the room's key, or null when it holds nothing or cannot be read. */
function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage may be unavailable (private mode, blocked); the room starts empty.
    return null;
  }
}

/**
 * Marks the room the page holds now as the one it last read or wrote: the
 * records it arrived with, so the page's own writes are the ones it appends
 * after them, and the page's own slot, so a change of its own is one that has
 * moved that slot since.
 */
function markRoom(
  store: RoomStore,
  mark: StoredMark,
  surface: SurfaceId | undefined,
): void {
  const state = store.getState();
  mark.edits = state.edits;
  mark.slot = surface === undefined ? undefined : state.surfaces[surface];
}

/**
 * Puts the room a stored value holds in the page and marks it as read: the
 * value itself, so a later re-read can tell it from another tab's, beside the
 * records and the slot it arrived with.
 */
function take(
  store: RoomStore,
  mark: StoredMark,
  stored: string | null,
  surface?: SurfaceId,
): void {
  mark.value = stored;
  store.dispatch({ type: "hydrate", state: deserialize(stored) });
  markRoom(store, mark, surface);
}

export interface FreshenOptions {
  key?: string;
  /** What this tab last read or wrote; anything else under the key is another tab's. */
  mark?: StoredMark;
  /** The one surface a page holds, so a read marks the slot it has just taken. */
  surface?: SurfaceId;
  /** Writes a change of this page's own still waiting on the write timer, before the read. */
  flush?: () => void;
}

/**
 * Reads the room back when the person comes to this page, so a page holding one
 * editor shows what another tab wrote while it was away. The test is the stored
 * value against the mark, not a revision: the revision counts the changes made
 * in a tab rather than the writes to the key, so two tabs three changes in both
 * stand at 3 and a revision test would miss what the other one wrote. A value
 * that differs from the mark is taken, which covers a key holding nothing — the
 * other tab's "Start over", after which this page shows the empty room rather
 * than keeping and writing back a launch nobody else has. A value that matches
 * the mark is this page's own and changes nothing, and a page that is not
 * visible reads nothing at all, so no room lands under a cursor the person is
 * typing with.
 *
 * A change of this page's own that is still waiting on the write timer is
 * written before the read, so the value that comes back holds it.
 *
 * Coming back is three moments: the tab becoming visible, the window taking the
 * focus — two windows side by side are both visible, so `visibilitychange` never
 * fires as the person moves between them — and the browser restoring the page,
 * where nothing mounts and the hydrating read never runs again.
 */
export function freshenOnReturn(
  store: RoomStore,
  options: FreshenOptions = {},
): () => void {
  const {
    key = STORAGE_KEY,
    mark = createStoredMark(),
    surface,
    flush,
  } = options;
  const refresh = () => {
    if (document.visibilityState !== "visible") return;
    // A change of this page's own still waiting on the write timer goes to the
    // key first: the value read a moment later holds it, where taking the stored
    // room straight away would replace the room that made it — record and all —
    // with one that never had it, leaving the write nothing of its own to store.
    flush?.();
    const stored = readStored(key);
    if (stored === mark.value) return;
    take(store, mark, stored, surface);
  };
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}

export interface RoomStoreProviderProps {
  children: ReactNode;
  /** The one surface this page holds; a page with all four passes none and writes the whole room. */
  surface?: SurfaceId;
}

export function RoomStoreProvider({
  children,
  surface,
}: RoomStoreProviderProps) {
  const [store] = useState(createRoomStore);

  // Hydration: read the saved room after mount so the first render matches the
  // server, then keep writing it back for as long as the room is on screen, and
  // read it again whenever the person comes back to this tab.
  useEffect(() => {
    // One mark for all three paths: what this tab last wrote, and what it last
    // read, are the same thing to a re-read and to a write of its own slot.
    const mark = createStoredMark();
    const persisted = persist(store, { mark, surface });
    const unwatch = freshenOnReturn(store, {
      mark,
      surface,
      flush: persisted.flush,
    });
    take(store, mark, readStored(STORAGE_KEY), surface);
    return () => {
      unwatch();
      persisted.detach();
    };
  }, [store, surface]);

  return (
    <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
  );
}

export function useRoomStore(): RoomStore {
  const store = useContext(StoreContext);
  if (!store)
    throw new Error("useRoomStore must be used inside <RoomStoreProvider>.");
  return store;
}

/** The whole room; re-renders on every change. */
export function useRoom(): RoomState {
  const store = useRoomStore();
  return useSyncExternalStore(store.subscribe, store.getState, getServerState);
}

/** A slice of the room; the selector must return a stable value for unchanged input. */
export function useRoomSelector<T>(selector: (state: RoomState) => T): T {
  const store = useRoomStore();
  const getSnapshot = useCallback(
    () => selector(store.getState()),
    [store, selector],
  );
  const getServerSnapshot = useCallback(() => selector(EMPTY_ROOM), [selector]);
  return useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot);
}

export function useRoomDispatch(): RoomStore["dispatch"] {
  const store = useRoomStore();
  return useMemo(() => store.dispatch, [store]);
}
