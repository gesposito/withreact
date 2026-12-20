"use client";

// The tracker store: an external store read through useSyncExternalStore so
// the tools' execute closures and the React tree share one state object. The
// first client render matches the server (empty tracker); after mount the
// stored tracker is read, or — on a first visit, when the key is absent — the
// build plan is fetched from the seed file. Every later change is written back.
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
  EMPTY_TRACKER,
  reduce,
  serialize,
  STORAGE_KEY,
  type TrackerAction,
  type TrackerState,
} from "./tracker";

export interface TrackerStore {
  getState(): TrackerState;
  dispatch(action: TrackerAction): TrackerState;
  subscribe(listener: () => void): () => void;
}

export function createTrackerStore(
  initial: TrackerState = EMPTY_TRACKER,
): TrackerStore {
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

/** The committed build plan: one item per OpenSpec change of this repo and the library's. */
export const SEED_URL = "/seed/handoff.json";

/** The seed as a tracker, or null when the file is missing, unreadable or not a tracker. */
export async function fetchSeed(
  url: string = SEED_URL,
): Promise<TrackerState | null> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    return deserialize(await response.text());
  } catch {
    // Offline, blocked, or no seed committed yet: the tracker starts empty.
    return null;
  }
}

/** The build plan put in place of what is on the tracker, past the current revision so the replacement shows. */
export const seedReplacing = (
  current: TrackerState,
  seed: TrackerState,
): TrackerState => ({
  ...seed,
  revision: Math.max(current.revision, seed.revision) + 1,
  hydrated: true,
});

const StoreContext = createContext<TrackerStore | null>(null);

const getServerState = (): TrackerState => EMPTY_TRACKER;

/** What localStorage holds under the tracker's key, or null when it holds nothing or cannot be read. */
function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable (private mode, blocked); the tracker starts empty.
    return null;
  }
}

export function TrackerStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createTrackerStore);

  // Hydration: read the saved tracker after mount so the first render matches
  // the server. A visitor with nothing stored gets the build plan instead; a
  // stored tracker, even an empty one left by a reset, is theirs and is kept.
  useEffect(() => {
    let live = true;
    const writeBack = store.subscribe(() => {
      const state = store.getState();
      if (!state.hydrated) return;
      try {
        window.localStorage.setItem(STORAGE_KEY, serialize(state));
      } catch {
        // Nothing to do when storage is full or blocked; the in-memory tracker keeps working.
      }
    });
    const saved = readStored();
    if (saved === null) {
      void fetchSeed().then((seed) => {
        if (live) store.dispatch({ type: "hydrate", state: seed });
      });
    } else {
      store.dispatch({ type: "hydrate", state: deserialize(saved) });
    }
    return () => {
      live = false;
      writeBack();
    };
  }, [store]);

  return (
    <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
  );
}

export function useTrackerStore(): TrackerStore {
  const store = useContext(StoreContext);
  if (!store)
    throw new Error(
      "useTrackerStore must be used inside <TrackerStoreProvider>.",
    );
  return store;
}

/** The whole tracker state; re-renders on every change. */
export function useTracker(): TrackerState {
  const store = useTrackerStore();
  return useSyncExternalStore(store.subscribe, store.getState, getServerState);
}

/** A slice of the tracker; the selector must return a stable value for unchanged input. */
export function useTrackerSelector<T>(selector: (state: TrackerState) => T): T {
  const store = useTrackerStore();
  const getSnapshot = useCallback(
    () => selector(store.getState()),
    [store, selector],
  );
  const getServerSnapshot = useCallback(
    () => selector(EMPTY_TRACKER),
    [selector],
  );
  return useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot);
}

export function useTrackerDispatch(): TrackerStore["dispatch"] {
  const store = useTrackerStore();
  return useMemo(() => store.dispatch, [store]);
}
