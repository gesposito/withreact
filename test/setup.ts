// Shared test setup: React's act() environment flag and a trap that attributes
// an unhandled rejection to the test that produced it. The testing fake is not
// installed here: a test that asserts the "none" state needs a document without
// `modelContext`, so each test installs the fake itself.
import { afterEach } from "vitest";

declare global {
  // eslint-disable-next-line no-var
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
    const detail = reasons.map((r) => (r instanceof Error ? `${r.name}: ${r.message}` : String(r))).join("; ");
    throw new Error(`${reasons.length} unhandled rejection(s) during this test: ${detail}`);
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
