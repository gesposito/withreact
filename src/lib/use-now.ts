"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/** `Date.now()` behind a name, for event handlers created during render. */
export const nowMs = (): number => Date.now();

interface Ticker {
  subscribe(listener: () => void): () => void;
  get(): number;
}

const tickers = new Map<number, Ticker>();

/** One shared interval per period; `get()` is the time of the last tick, stable between ticks. */
function ticker(intervalMs: number): Ticker {
  const found = tickers.get(intervalMs);
  if (found) return found;
  const listeners = new Set<() => void>();
  let now = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const created: Ticker = {
    subscribe(listener) {
      if (listeners.size === 0) {
        now = Date.now();
        timer = setInterval(() => {
          now = Date.now();
          for (const l of [...listeners]) l();
        }, intervalMs);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    get: () => now,
  };
  tickers.set(intervalMs, created);
  return created;
}

const noSubscribe = () => () => {};
const zero = () => 0;

/**
 * The current time, re-read every `intervalMs` while `active`. Server render and
 * hydration see 0, and so does an inactive caller; treat 0 as "not yet".
 */
export function useNow(intervalMs: number, active = true): number {
  const source = useMemo(() => ticker(intervalMs), [intervalMs]);
  return useSyncExternalStore(
    active ? source.subscribe : noSubscribe,
    active ? source.get : zero,
    zero,
  );
}

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    [query],
  );
  const getSnapshot = useCallback(
    () => window.matchMedia(query).matches,
    [query],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** `true` when the viewer prefers reduced motion; `false` on the server. */
export function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

/** `true` below the 1200px breakpoint where the agent panel becomes a bottom sheet and the drawer a strip. */
export function useNarrow(): boolean {
  return useMediaQuery("(max-width: 1199px)");
}
