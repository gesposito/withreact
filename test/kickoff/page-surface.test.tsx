// The Page as a pane of the room: what it reports to the snapshot, what the
// sample launch puts in it, what the panel lists for it, and what comes back
// after a reload. The whole room is mounted here with the real editor — Puck
// renders inline, so the pane runs in jsdom — behind the same handle the room
// gives every surface.
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import { SNAPSHOT_BOUNDS } from "@/kickoff/lib/snapshot";
import {
  EMPTY_ROOM,
  SAMPLE_LAUNCH_NAME,
  STORAGE_KEY,
  type RoomState,
} from "@/kickoff/lib/room";
import { createSurfaceHandle, type Surface } from "@/kickoff/lib/surface";
import { pageSurface } from "@/kickoff/surfaces/page";
import PageView from "@/kickoff/surfaces/page/PageView";
import {
  emptyPage,
  makeBlock,
  pageSlotOf,
  summaryOf,
  withContent,
  type PageSlot,
} from "@/kickoff/surfaces/page/adapter";
import { block, pageOf } from "./page-fake";
import { mountRoom, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;

/** The pane as the room mounts it, with the editor imported rather than fetched as a chunk. */
const mounted: Surface = { ...pageSurface, View: PageView };

/** A room already holding a page, the way a reload finds one in storage. */
const storedRoom = (slot: PageSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: SAMPLE_LAUNCH_NAME, createdAt: 1 },
  surfaces: { page: slot },
});

// The room makes its own handle per pane; the harness only reads the surface.
const listed = (surface: Surface) => ({
  surface,
  handle: createSurfaceHandle(surface.id),
});

async function openRoom(slot: PageSlot): Promise<void> {
  harness = await mountRoom({
    surfaces: [listed(mounted)],
    room: storedRoom(slot),
  });
  await harness.settle();
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The page summarises itself for the room", () => {
  it("Scenario: Summary in the snapshot — one Hero and published false after the sample loads", async () => {
    await openRoom(pageSurface.sample() as PageSlot);

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as {
      surfaces: {
        page: {
          title: string;
          blocks: Array<{ id: string; type: string }>;
          published: boolean;
        };
      };
      withheld: string[];
    };

    expect(snapshot.surfaces.page.title).toBe(SAMPLE_LAUNCH_NAME);
    expect(snapshot.surfaces.page.blocks).toEqual([
      { id: "Hero-1", type: "Hero" },
    ]);
    expect(snapshot.surfaces.page.published).toBe(false);
    expect(snapshot.withheld).toContain("page.publish");
  });

  it("holds the summary's blocks to the room's own bound", () => {
    const many = Array.from(
      { length: SNAPSHOT_BOUNDS.blocks + 40 },
      (_, index) => makeBlock("Text", `Text-${index + 1}`),
    );

    const summary = summaryOf(withContent(emptyPage("Long"), many), null);

    expect(summary.blocks).toHaveLength(SNAPSHOT_BOUNDS.blocks);
    expect(summary.blocks[0]).toEqual({ id: "Text-1", type: "Text" });
    expect(summary.title).toBe("Long");
  });

  it("reports the pane as not ready while its editor has not loaded", async () => {
    harness = await mountRoom({
      surfaces: [listed({ ...pageSurface, View: () => null })],
      room: storedRoom(pageSurface.sample() as PageSlot),
    });
    await harness.settle();

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as { surfaces: { page: { ready?: false } } };

    expect(snapshot.surfaces.page).toEqual({ ready: false });
  });
});

describe("Requirement: The page persists and restores", () => {
  it("Scenario: Reload — the blocks and the published stamp are back", async () => {
    const hero = block("Hero", "Hero-1", { title: "Ship on Thursday" });
    const published = { at: 1_700_000_000_000, data: pageOf([hero], "Aurora") };
    await openRoom({ data: pageOf([hero], "Aurora"), seq: 1, published });

    const result = (await run(() => harness.call("page.get", {}))) as {
      title: string;
      blocks: Array<{
        id: string;
        type: string;
        props: Record<string, unknown>;
      }>;
      published: { at: number } | null;
    };

    expect(result.title).toBe("Aurora");
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0]).toMatchObject({
      id: "Hero-1",
      type: "Hero",
      props: { title: "Ship on Thursday" },
    });
    expect(result.published).toEqual({ at: 1_700_000_000_000 });
  });

  it("puts what a caller inserted into surfaces.page and on to the room's key", async () => {
    await openRoom(pageSurface.sample() as PageSlot);

    await run(() =>
      harness.call("page.insert_block", {
        type: "CTA",
        props: { label: "Read the brief" },
      }),
    );
    await harness.settle();

    const slot = harness.state().surfaces.page as PageSlot;
    expect(slot.data.content.map((held) => held.props.id)).toEqual([
      "Hero-1",
      "CTA-2",
    ]);
    expect(slot.seq).toBe(2);
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
        "Read the brief",
      );
    });
  });

  it("opens on a counter no lower than the ids the page it restored carries", async () => {
    // A slot whose counter fell behind its blocks — hand written, or from
    // another build — would mint an id the page already holds, and every tool
    // keyed by that id would then answer for two blocks at once.
    await openRoom({
      data: pageOf(
        [block("Hero", "Hero-1", { title: "the person's hero" })],
        "Aurora",
      ),
      seq: 0,
      published: null,
    });

    const result = (await run(() =>
      harness.call("page.insert_block", { type: "Hero" }),
    )) as { id: string };
    await harness.settle();

    expect(result.id).toBe("Hero-2");
    expect(
      (harness.state().surfaces.page as PageSlot).data.content.map(
        (held) => held.props.id,
      ),
    ).toEqual(["Hero-1", "Hero-2"]);
  });

  it("reads a stored counter no lower than the highest number the page's own ids carry", () => {
    const behind = pageSlotOf({
      data: pageOf([block("Hero", "Hero-1"), block("Text", "Text-7")]),
      seq: 0,
    });

    expect(behind.seq).toBe(7);
    expect(
      pageSlotOf({ data: pageOf([block("Hero", "Hero-1")]), seq: 4 }).seq,
    ).toBe(4);
    expect(pageSlotOf({ data: pageOf([block("Hero", "Hero-1")]) }).seq).toBe(1);
  });

  it("reads a stored publish the pane cannot date as one that never happened", () => {
    const data = pageOf([block("Hero", "Hero-1")]);

    expect(
      pageSlotOf({
        data,
        seq: 1,
        published: { at: "2026-01-01T00:00:00Z", data },
      }).published,
    ).toBeNull();
    expect(
      pageSlotOf({ data, seq: 1, published: { at: 0, data } }).published,
    ).toBeNull();
    expect(
      pageSlotOf({ data, seq: 1, published: { at: 1_700_000_000_000, data } })
        .published?.at,
    ).toBe(1_700_000_000_000);
  });

  it("starts a fresh room on an empty page and the sample launch on one hero", () => {
    expect(pageSurface.initial()).toEqual({
      data: emptyPage(),
      seq: 0,
      published: null,
    });
    const sample = pageSurface.sample() as PageSlot;
    expect(sample.data.content.map((held) => held.type)).toEqual(["Hero"]);
    expect(sample.published).toBeNull();
    expect(sample.seq).toBe(1);
  });
});

describe("Requirement: A surface declares itself to the room", () => {
  it("shows the Page as a pane, in the footer's credits and as a group of the panel's catalog", async () => {
    await openRoom(pageSurface.sample() as PageSlot);

    expect(screen.getByLabelText("Page")).toBeTruthy();
    expect(screen.getByText("Puck")).toBeTruthy();

    const catalog = kickoffCatalog([pageSurface], "page");
    const entries = catalog.entries ?? [];
    expect((catalog.groups ?? []).map((group) => group.key)).toEqual([
      "kickoff",
      "page",
    ]);
    expect((catalog.groups ?? [])[1].title).toBe("page · focused");
    expect(
      entries
        .filter((entry) => entry.group === "page")
        .map((entry) => entry.name),
    ).toEqual([
      "page.get",
      "page.insert_block",
      "page.update_block",
      "page.focus_block",
      "page.remove_block",
    ]);
    expect(entries.find((entry) => entry.name === "page.get")?.badges).toEqual([
      "read-only",
    ]);
    expect(
      entries.find((entry) => entry.name === "page.remove_block")?.badges,
    ).toEqual(["asks-you", "destructive"]);
    expect(
      entries.find((entry) => entry.name === "page.insert_block")?.sample,
    ).toMatchObject({ type: "Pricing" });
    expect(
      entries.find((entry) => entry.name === "page.focus_block")?.sample,
    ).toEqual({ id: "Hero-1" });
  });

  it("registers the pane's five tools beside the room's own, in one tool set", async () => {
    await openRoom(pageSurface.sample() as PageSlot);

    expect(harness.toolNames()).toEqual([
      "kickoff.focus_pane",
      "kickoff.snapshot",
      "page.focus_block",
      "page.get",
      "page.insert_block",
      "page.remove_block",
      "page.update_block",
    ]);
    expect(harness.changes()).toBe(1);
  });
});
