"use client";

// The room store: an external store read through useSyncExternalStore so the
// tools' execute closures and the React tree share one state object. The first
// client render matches the server (the empty room); after mount the stored
// room is read, and every later change is written back to `kickoff:v1` within
// half a second. An empty room stores nothing: starting over removes the key.
// The stored room is read again whenever the person comes back to the tab and
// another tab has moved the room on, or emptied it.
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

export interface PersistOptions {
  key?: string;
  /** How long a change waits before the room is written; the last change in a burst wins. */
  delayMs?: number;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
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
  const { key = STORAGE_KEY, delayMs = WRITE_DELAY_MS, storage = safeStorage() } = options;
  if (storage === null) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hydrationSeen = store.getState().hydrated;

  const write = () => {
    timer = null;
    const state = store.getState();
    try {
      if (isEmptyRoom(state)) storage.removeItem(key);
      else storage.setItem(key, serialize(state));
    } catch {
      // Nothing to do when storage is full or blocked; the room in the tab keeps working.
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

/**
 * Reads the room back when the person comes to this tab, so a tab holding one
 * editor shows what another tab wrote while it was away. The stored revision
 * above the one in memory is the test for a room that is there: a tab that only
 * lost focus reads its own value back and changes nothing, and a tab that is not
 * visible reads nothing at all, so no room lands under a cursor the person is
 * typing with. A key holding nothing is the other tab's "Start over", and this
 * tab takes the empty room rather than keeping — and writing back — the launch
 * it was left with.
 */
export function freshenOnVisible(store: RoomStore, key: string = STORAGE_KEY): () => void {
  const refresh = () => {
    if (document.visibilityState !== "visible") return;
    const stored = deserialize(readStored(key));
    const current = store.getState();
    if (stored === null) {
      if (!isEmptyRoom(current)) store.dispatch({ type: "hydrate", state: null });
      return;
    }
    if (stored.revision <= current.revision) return;
    store.dispatch({ type: "hydrate", state: stored });
  };
  document.addEventListener("visibilitychange", refresh);
  return () => document.removeEventListener("visibilitychange", refresh);
}

export function RoomStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createRoomStore);

  // Hydration: read the saved room after mount so the first render matches the
  // server, then keep writing it back for as long as the room is on screen, and
  // read it again whenever the person comes back to this tab.
  useEffect(() => {
    const detach = persist(store);
    const unwatch = freshenOnVisible(store);
    store.dispatch({ type: "hydrate", state: deserialize(readStored(STORAGE_KEY)) });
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
