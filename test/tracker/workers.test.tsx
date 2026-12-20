// The workers strip: one chip per caller of the tracker's tools, and what
// appears on it once a machine agent has worked an item.
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Workers } from "@/tracker/components/Workers";
import { SHARED_HINT } from "@/tracker/lib/catalog";
import {
  EMPTY_TRACKER,
  HUMAN,
  reduce,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { mountTracker, run, type TrackerHarness } from "./harness";

const NOW = 1_700_000_000_000;

function fixture(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  state = reduce(state, {
    type: "create",
    title: "Nobody holds it",
    by: HUMAN,
    now: NOW,
  });
  return state;
}

const chip = (name: string): HTMLElement =>
  screen.getByText(name).closest(".tk-worker") as HTMLElement;

let harness: TrackerHarness;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: Workers strip", () => {
  it("shows the human and the browser's agent with what each holds, and the line about sharing", async () => {
    harness = await mountTracker({
      tracker: fixture(),
      children: <Workers agentName="Chrome" />,
    });

    expect(chip("You")).toBeDefined();
    expect(chip("Chrome")).toBeDefined();
    expect(chip("You").textContent).toContain("0");
    expect(screen.getByText(SHARED_HINT)).toBeDefined();
    expect(SHARED_HINT).toBe("shared in the tab by every caller of its tools");
  });

  it("Scenario: Machine chip appears — a call as Claude Code adds a third chip holding one", async () => {
    harness = await mountTracker({
      tracker: fixture(),
      children: <Workers agentName="Chrome" />,
    });
    expect(screen.queryByText("Claude Code")).toBeNull();

    await run(() =>
      harness.call("item.claim", { id: "t1", as: "Claude Code" }),
    );

    const machine = chip("Claude Code");
    expect(machine).toBeDefined();
    expect(machine.className).toContain("is-machine");
    expect(machine.textContent).toContain("1");
    expect(chip("Chrome").className).toContain("is-agent");
  });

  it("counts only the open items an actor holds", async () => {
    let tracker = fixture();
    tracker = reduce(tracker, {
      type: "create",
      title: "Finished",
      by: HUMAN,
      now: NOW,
    });
    tracker = reduce(tracker, {
      type: "claim",
      id: "t2",
      by: { kind: "machine", name: "Claude Code" },
      now: NOW,
    });
    tracker = reduce(tracker, { type: "close", id: "t2", by: HUMAN, now: NOW });
    harness = await mountTracker({
      tracker,
      children: <Workers agentName="Chrome" />,
    });

    expect(chip("Claude Code").textContent).toContain("0");
  });
});
