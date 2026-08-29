"use client";

// The room store: an external store read through useSyncExternalStore so the
// tools' execute closures and the React tree share one state object. The first
// client render matches the server (the empty room); after mount the stored
// room is read, and every later change is written back to `kickoff:v1` within
// half a second. An empty room stores nothing: starting over removes the key.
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

export function RoomStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createRoomStore);

  // Hydration: read the saved room after mount so the first render matches the
  // server, then keep writing it back for as long as the room is on screen.
  useEffect(() => {
    const detach = persist(store);
    store.dispatch({ type: "hydrate", state: deserialize(readStored(STORAGE_KEY)) });
    return detach;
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
