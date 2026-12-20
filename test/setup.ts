// Shared test setup: React's act() environment flag and a trap that attributes
// an unhandled rejection to the test that produced it. The testing fake is not
// installed here: a test that asserts the "none" state needs a document without
// `modelContext`, so each test installs the fake itself.
import { afterEach } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const unhandled: unknown[] = [];
process.on("unhandledRejection", (reason) => {
  unhandled.push(reason);
});

afterEach(async () => {
  // Node reports an unhandled rejection after the microtask checkpoint that left
  // it unhandled; one macrotask is enough for it to land in the list.
  await new Promise((resolve) => setTimeout(resolve, 0));
  if (unhandled.length > 0) {
    const reasons = unhandled.splice(0);
    const detail = reasons
      .map((r) => (r instanceof Error ? `${r.name}: ${r.message}` : String(r)))
      .join("; ");
    throw new Error(
      `${reasons.length} unhandled rejection(s) during this test: ${detail}`,
    );
  }
});

// jsdom has no ResizeObserver; components that pin a scroll position on resize
// need the constructor to exist. Nothing resizes under jsdom, so it never fires.
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}

// jsdom implements no media queries; components that read one through
// `useSyncExternalStore` need the accessor to exist and to hold still. Nothing
// matches, so a test sees the wide layout the site renders on the server.
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => {
    const list = new EventTarget() as EventTarget & MediaQueryList;
    Object.defineProperties(list, {
      matches: { value: false },
      media: { value: query },
      onchange: { value: null, writable: true },
      addListener: { value: () => {} },
      removeListener: { value: () => {} },
    });
    return list;
  }) as typeof window.matchMedia;
}

// The test runtime's Web Storage depends on the Node version: on Node 25 and
// later `window.localStorage` is an empty object with none of the API on it; on
// Node 24 it is jsdom's Storage, where defining a property such as a
// `vi.spyOn(localStorage, "setItem")` stores an item instead of replacing the
// method. Products that persist state need `getItem`, `setItem`, `removeItem`
// and `clear` to exist and to hold a value for the length of a test, and tests
// that make a write fail need to replace `setItem`, so an in-memory Storage, a
// plain object, stands in for it on every Node version.
function inMemoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, String(value));
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
    clear: () => {
      entries.clear();
    },
  } as Storage;
}

if (typeof window !== "undefined") {
  Object.defineProperty(window, "localStorage", {
    value: inMemoryStorage(),
    configurable: true,
    writable: true,
  });
}
