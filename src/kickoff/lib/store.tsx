"use client";

// The room store: an external store read through useSyncExternalStore so the
// tools' execute closures and the React tree share one state object. The first
// client render matches the server (the empty room); after mount the stored
// room is read, and every later change is written back to `kickoff:v1` within
// half a second. An empty room stores nothing: starting over removes the key.
// The stored room is read again whenever the person comes back to the tab and
// the key holds something other than what this tab last read from it or wrote
// to it.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  deserialize,
  EMPTY_ROOM,
  isEmptyRoom,
  reduce,
  serialize,
  STORAGE_KEY,
  WRITE_DELAY_MS,
  type RoomAction,
  type RoomState,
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
 * The exact value this tab last read from or wrote to the room's key, and null
 * while the key held nothing. It is what a re-read is measured against: a stored
 * value that differs from it was left by another tab, and one that matches is
 * this tab's own, whatever revision either of them carries.
 */
export interface StoredMark {
  value: string | null;
}

export const createStoredMark = (): StoredMark => ({ value: null });

export interface PersistOptions {
  key?: string;
  /** How long a change waits before the room is written; the last change in a burst wins. */
  delayMs?: number;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  /** Kept in step with what this tab writes, for the re-read of `freshenOnReturn`. */
  mark?: StoredMark;
}

/** The storage the room writes to, or null when the tab has none (private mode, blocked). */
function safeStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Writes the room back to its key, debounced, and removes the key while the
 * room is empty. The notification that hydrates the store is skipped: the room
 * a stored value could not supply is replaced on the next change, not before.
 * Returns the detach, which flushes a pending write.
 */
export function persist(store: RoomStore, options: PersistOptions = {}): () => void {
  const { key = STORAGE_KEY, delayMs = WRITE_DELAY_MS, storage = safeStorage(), mark = createStoredMark() } = options;
  if (storage === null) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hydrationSeen = store.getState().hydrated;

  const write = () => {
    timer = null;
    const state = store.getState();
    try {
      if (isEmptyRoom(state)) {
        storage.removeItem(key);
        mark.value = null;
      } else {
        const written = serialize(state);
        storage.setItem(key, written);
        mark.value = written;
      }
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
    if (timer === null) timer = setTimeout(write, delayMs);
  });

  return () => {
    unsubscribe();
    if (timer !== null) {
      clearTimeout(timer);
      write();
    }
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

export interface FreshenOptions {
  key?: string;
  /** What this tab last read or wrote; anything else under the key is another tab's. */
  mark?: StoredMark;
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
 * Coming back is three moments: the tab becoming visible, the window taking the
 * focus — two windows side by side are both visible, so `visibilitychange` never
 * fires as the person moves between them — and the browser restoring the page,
 * where nothing mounts and the hydrating read never runs again.
 */
export function freshenOnReturn(store: RoomStore, options: FreshenOptions = {}): () => void {
  const { key = STORAGE_KEY, mark = createStoredMark() } = options;
  const refresh = () => {
    if (document.visibilityState !== "visible") return;
    const stored = readStored(key);
    if (stored === mark.value) return;
    mark.value = stored;
    store.dispatch({ type: "hydrate", state: deserialize(stored) });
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

export function RoomStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createRoomStore);

  // Hydration: read the saved room after mount so the first render matches the
  // server, then keep writing it back for as long as the room is on screen, and
  // read it again whenever the person comes back to this tab.
  useEffect(() => {
    // One mark for both paths: what this tab last wrote, and what it last read,
    // are the same thing to a re-read.
    const mark = createStoredMark();
    const detach = persist(store, { mark });
    const unwatch = freshenOnReturn(store, { mark });
    const stored = readStored(STORAGE_KEY);
    mark.value = stored;
    store.dispatch({ type: "hydrate", state: deserialize(stored) });
    return () => {
      unwatch();
      detach();
    };
  }, [store]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useRoomStore(): RoomStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useRoomStore must be used inside <RoomStoreProvider>.");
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
  const getSnapshot = useCallback(() => selector(store.getState()), [store, selector]);
  const getServerSnapshot = useCallback(() => selector(EMPTY_ROOM), [selector]);
  return useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot);
}

export function useRoomDispatch(): RoomStore["dispatch"] {
  const store = useRoomStore();
  return useMemo(() => store.dispatch, [store]);
}
