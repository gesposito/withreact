// What the room costs the ChatGPT shim, which allows ten tool-set changes per
// turn and 64 KB of descriptors: mounting the whole room is one change, mounting
// one editor's page is one change of that editor's tools, and a selection scope
// that turns on stays on, so the person's hand moving between panes costs
// nothing. Stub panes prove the shape of that, because a stub can
// turn its selection on and its editor up on command; the last test here holds
// the descriptors this build actually ships to the same budget.
import { act, cleanup } from "@testing-library/react";
import { DESCRIPTOR_LIMITS } from "model-context";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RoomTools } from "@/kickoff/components/RoomTools";
import { EMPTY_ROOM, type RoomState } from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type SurfaceHandles,
} from "@/kickoff/lib/surface";
import { SURFACES } from "@/kickoff/surfaces";
import { mountRoom, mountSurfaces, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

/** The shim's limits, as the testing fake models them. */
const MAX_DESCRIPTOR_BYTES = 65_536;

let harness: KickoffHarness;
let surfaces: StubSurface[];

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
});

beforeEach(() => {
  window.localStorage.clear();
  surfaces = [
    stubSurface("brief"),
    stubSurface("diagram"),
    stubSurface("page"),
  ];
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The tool set fits the shim's budget", () => {
  it("Scenario: Budget check — mounting is one change, every selection scope adds at most one, and the descriptors fit", async () => {
    harness = await mountRoom({ preset: "chatgpt", surfaces, room: loaded() });
    harness.observe();

    expect(harness.changes()).toBe(1);
    expect(harness.toolNames()).toContain("kickoff.snapshot");
    expect(harness.toolNames()).toContain("page.add");

    for (const stub of surfaces) {
      await act(async () => {
        stub.setSelection(true);
        await harness.fake.settle();
      });
      harness.observe();
    }

    expect(harness.changes()).toBeLessThanOrEqual(1 + surfaces.length);
    expect(harness.fake.budget.descriptorBytes).toBeLessThan(
      MAX_DESCRIPTOR_BYTES,
    );
    expect(harness.fake.budget.disabled).toBe(false);
  });

  it("Scenario: One editor's page — mounting it is one change, of that editor's tools alone", async () => {
    const brief = stubSurface("brief");
    harness = await mountRoom({
      preset: "chatgpt",
      surfaces: [brief],
      single: true,
      room: loaded(),
    });
    harness.observe();

    // The shim's scopes are sticky, so the selection tool is registered with the
    // mount rather than when the person selects something: one change, four tools.
    expect(harness.changes()).toBe(1);
    expect(harness.toolNames()).toEqual([
      "brief.add",
      "brief.clear",
      "brief.get",
      "brief.replace_selection",
    ]);
    for (const event of harness.fake.calls.toolchange) {
      for (const name of event.tools)
        expect(name.startsWith("brief."), name).toBe(true);
    }
    expect(harness.fake.budget.disabled).toBe(false);
  });

  it("keeps every description inside the length the client warns above", async () => {
    harness = await mountRoom({ preset: "chatgpt", surfaces, room: loaded() });

    for (const entry of harness.fake.tools()) {
      expect(entry.description.length, entry.name).toBeLessThanOrEqual(
        DESCRIPTOR_LIMITS.descriptionWarnChars,
      );
    }
  });

  it("holds the tools this build ships to the same budget, descriptors and descriptions", async () => {
    // Every pane's real tools, registered the way the room registers them, with
    // no editor behind them: a tool answers NOT_READY, but it carries the same
    // descriptor either way, and the descriptor is what the shim is charged for.
    const handles: SurfaceHandles = new Map(
      SURFACES.map((surface) => [surface.id, createSurfaceHandle(surface.id)]),
    );
    harness = await mountSurfaces({
      preset: "chatgpt",
      room: loaded(),
      children: createElement(RoomTools, { surfaces: SURFACES, handles }),
    });
    harness.observe();

    expect(harness.toolNames()).toContain("kickoff.snapshot");
    for (const surface of SURFACES) {
      expect(
        harness.toolNames().filter((name) => name.startsWith(`${surface.id}.`)),
        surface.id,
      ).not.toHaveLength(0);
    }
    expect(harness.changes()).toBe(1);
    expect(harness.fake.budget.descriptorBytes).toBeLessThan(
      MAX_DESCRIPTOR_BYTES,
    );
    expect(harness.fake.budget.disabled).toBe(false);
    for (const entry of harness.fake.tools()) {
      expect(entry.description.length, entry.name).toBeLessThanOrEqual(
        DESCRIPTOR_LIMITS.descriptionWarnChars,
      );
    }
  });

  it("costs nothing when the person's selection collapses", async () => {
    harness = await mountRoom({ preset: "chatgpt", surfaces, room: loaded() });
    await act(async () => {
      surfaces[0].setSelection(true);
      await harness.fake.settle();
    });
    harness.observe();
    const before = harness.changes();

    await act(async () => {
      surfaces[0].setSelection(false);
      await harness.fake.settle();
    });
    harness.observe();

    expect(harness.changes()).toBe(before);
    expect(harness.toolNames()).toContain("brief.replace_selection");
  });

  it("stays inside the budget while the editors arrive", async () => {
    harness = await mountRoom({ preset: "chatgpt", surfaces, room: loaded() });
    harness.observe();

    for (const stub of surfaces) {
      await act(async () => {
        stub.setReady(true);
        await harness.fake.settle();
      });
      harness.observe();
    }

    expect(harness.changes()).toBe(1);
    expect(harness.fake.budget.disabled).toBe(false);
  });
});
