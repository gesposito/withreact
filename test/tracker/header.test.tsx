// The tracker's header, its empty state and its how-to: what the person sees
// above the queue and what they can reach that no tool can.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmptyState } from "@/tracker/components/EmptyState";
import { HowTo } from "@/tracker/components/HowTo";
import { TrackerHeader } from "@/tracker/components/TrackerHeader";
import {
  EMPTY_TRACKER,
  reduce,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { mountTracker, run, type TrackerHarness } from "./harness";

const pathname = vi.hoisted(() => ({ value: "/handoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

let harness: TrackerHarness;
const noop = () => {};

const mountHeader = (tracker?: TrackerState, onLoadSeed: () => void = noop) =>
  mountTracker({
    tracker,
    children: (
      <TrackerHeader
        policyBlocked={false}
        onHelp={noop}
        onLoadSeed={onLoadSeed}
      />
    ),
  });

beforeEach(() => {
  pathname.value = "/handoff";
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: Header with sprint form or clock", () => {
  it("shows the mark, the site nav, the status pill and the how-to button", async () => {
    harness = await mountHeader();

    expect(document.querySelector(".brand-mark")).not.toBeNull();
    expect(document.querySelector(".eyebrow")?.textContent).toBe("Handoff");
    expect(screen.getByRole("navigation", { name: "Products" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Kickoff" })).toBeDefined();
    expect(screen.getByRole("button", { name: /WebMCP client/ })).toBeDefined();
    expect(
      screen.getByRole("button", { name: "How to try this" }),
    ).toBeDefined();
  });

  it("Scenario: Form becomes clock — Start replaces the form and End brings it back", async () => {
    harness = await mountHeader();
    expect(screen.getByLabelText("Sprint name")).toBeDefined();

    fireEvent.change(screen.getByLabelText("Sprint name"), {
      target: { value: "Sprint 43" },
    });
    fireEvent.change(screen.getByLabelText("Minutes"), {
      target: { value: "45" },
    });
    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
    });

    expect(screen.queryByLabelText("Sprint name")).toBeNull();
    expect(screen.getByText("Sprint 43")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "End the sprint" }),
    ).toBeDefined();

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "End the sprint" }));
    });
    expect(screen.getByLabelText("Sprint name")).toBeDefined();
  });

  it("counts down in mm:ss and reads over once the clock ran out", async () => {
    const running = reduce(
      { ...EMPTY_TRACKER, hydrated: true },
      {
        type: "start-sprint",
        name: "Sprint 43",
        minutes: 45,
        now: Date.now(),
      },
    );
    harness = await mountHeader(running);
    expect(screen.getByText(/^\d\d:\d\d$/)).toBeDefined();

    cleanup();
    harness.dispose();
    const over = reduce(
      { ...EMPTY_TRACKER, hydrated: true },
      {
        type: "start-sprint",
        name: "Sprint 42",
        minutes: 1,
        now: Date.now() - 10 * 60_000,
      },
    );
    harness = await mountHeader(over);

    expect(screen.getByText("over")).toBeDefined();
  });
});

describe("Requirement: Load the build plan stays human", () => {
  it("offers it in the header's menu and is not a tool", async () => {
    const loaded = vi.fn();
    harness = await mountHeader(undefined, loaded);

    expect(
      screen.queryByRole("menuitem", { name: "Load the build plan" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tracker menu" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Load the build plan" }),
    );

    expect(loaded).toHaveBeenCalledTimes(1);
    expect(harness.pageToolNames()).not.toContain("tracker.load_seed");
  });
});

describe("Requirement: Empty state and how-to", () => {
  it("offers the build plan, the sample and the how-to", () => {
    const seed = vi.fn();
    const sample = vi.fn();
    const help = vi.fn();
    render(
      <EmptyState onLoadSeed={seed} onLoadSample={sample} onHelp={help} />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Load the build plan" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Load sample" }));
    fireEvent.click(screen.getByRole("button", { name: "How to try this" }));

    expect(seed).toHaveBeenCalledTimes(1);
    expect(sample).toHaveBeenCalledTimes(1);
    expect(help).toHaveBeenCalledTimes(1);
  });

  it("explains what an agent can do, what stays human, the machine path and the ways into WebMCP", () => {
    render(<HowTo open onClose={noop} />);
    const text = document.querySelector("dialog.tk-howto")!.textContent ?? "";

    expect(text).toContain("What an agent can do");
    expect(text).toContain(
      "Closing, reopening and loading the build plan are not tools",
    );
    expect(text).toContain("page.webmcp");
    expect(text).toContain('as: "Claude Code"');
    expect(text).toContain("a signature, not an identity check");
    expect(text).toContain("chrome://flags/#enable-webmcp-testing");
    expect(text).toContain("polyfill");
  });
});
