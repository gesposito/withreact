// The panel's catalog for the room: a group for the room, one per pane, one per
// selection scope, and the capabilities that stay the person's. What the panel
// draws and what the registry holds have to be the same set of names.
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FOCUSED_TAG,
  kickoffCatalog,
  kickoffLayout,
  ROOM_ENTRIES,
  withheldNames,
} from "@/kickoff/lib/catalog";
import { EMPTY_ROOM, type RoomState } from "@/kickoff/lib/room";
import { mountRoom, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let surfaces: StubSurface[];

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
});

const of = (stubs: StubSurface[]) => stubs.map((stub) => stub.surface);

beforeEach(() => {
  window.localStorage.clear();
  surfaces = [
    stubSurface("brief"),
    stubSurface("diagram"),
    stubSurface("page"),
    stubSurface("plan"),
  ];
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The panel shows the room's tools by surface", () => {
  it("Scenario: Catalog matches the registry — every registered tool has a row and no row names an unregistered tool", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    // Every selection scope on, so the catalog's selection rows are live too.
    for (const stub of surfaces) stub.setSelection(true);
    await harness.settle();

    const catalog = kickoffCatalog(of(surfaces), null);
    const rows = (catalog.entries ?? []).map((entry) => entry.name).sort();
    const registered = harness.toolNames();

    expect(rows).toEqual(registered);
    for (const entry of catalog.entries ?? []) {
      expect(
        catalog.groups?.some((group) => group.key === entry.group),
        entry.name,
      ).toBe(true);
    }
  });

  it("puts the room's tools first, then a group per pane, then a group per selection scope", () => {
    const catalog = kickoffCatalog(of(surfaces), null);

    expect(catalog.groups?.map((group) => group.key)).toEqual([
      "kickoff",
      "brief",
      "diagram",
      "page",
      "plan",
      "brief.selection",
      "diagram.selection",
      "page.selection",
      "plan.selection",
    ]);
    expect(
      catalog.groups?.find((group) => group.key === "brief.selection")?.hint,
    ).toBe("select in Brief");
    expect(
      catalog.groups?.find((group) => group.key === "page.selection")?.hint,
    ).toBe("select in Page");
  });

  it("Scenario: Focus follows the person — the focused pane's group carries the focused tag", () => {
    const catalog = kickoffCatalog(of(surfaces), "brief");
    const title = (key: string) =>
      catalog.groups?.find((group) => group.key === key)?.title;

    expect(title("brief")).toBe(`brief · ${FOCUSED_TAG}`);
    expect(title("diagram")).toBe("diagram");
    expect(
      kickoffCatalog(of(surfaces), null).groups?.find(
        (group) => group.key === "brief",
      )?.title,
    ).toBe("brief");
  });

  it("badges the read-only rows and gives every row a sample", () => {
    const catalog = kickoffCatalog(of(surfaces), null);
    const entry = (name: string) =>
      catalog.entries?.find((row) => row.name === name);

    expect(entry("kickoff.snapshot")?.badges).toEqual(["read-only"]);
    expect(entry("kickoff.focus_pane")?.sample).toEqual({ surface: "page" });
    expect(entry("brief.get")?.badges).toEqual(["read-only"]);
    for (const row of catalog.entries ?? [])
      expect(row.sample, row.name).toBeTypeOf("object");
    expect(ROOM_ENTRIES.map((row) => row.name)).toEqual([
      "kickoff.snapshot",
      "kickoff.focus_pane",
    ]);
  });
});

describe("Requirement: Starting over stays human", () => {
  it("lists what every pane withholds and kickoff.reset with the reason each stays the person's", () => {
    const catalog = kickoffCatalog(of(surfaces), null);

    expect(catalog.withheld).toEqual([
      { name: "diagram.export", why: "sharing a drawing stays human" },
      { name: "page.publish", why: "publishing stays human" },
      { name: "plan.send_invites", why: "inviting people stays human" },
      { name: "plan.clear_week", why: "a whole week is never one call" },
      { name: "kickoff.reset", why: "starting over stays human" },
    ]);
    expect(withheldNames(of(surfaces))).toContain("kickoff.reset");
    expect(
      (catalog.entries ?? []).some((entry) =>
        withheldNames(of(surfaces)).includes(entry.name),
      ),
    ).toBe(false);
  });

  it("withholds starting over even in a room with no panes", () => {
    expect(withheldNames([])).toEqual(["kickoff.reset"]);
  });
});

describe("Requirement: The room renders at /kickoff", () => {
  it("hangs the panel under the header and rests it on the attribution as a sheet", () => {
    expect(kickoffLayout(false)).toEqual({ top: 64, bottom: 0 });
    expect(kickoffLayout(true).bottom).toBeGreaterThan(0);
  });
});
