// The Brief as a pane of the room: what it reports to the snapshot, what the
// sample launch puts in it, what the panel lists for it, and what comes back
// after a reload. The whole room is mounted here, so the pane's editor is the
// real one, loaded the way the browser loads it.
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import { EMPTY_ROOM, STORAGE_KEY, type RoomState } from "@/kickoff/lib/room";
import { createSurfaceHandle } from "@/kickoff/lib/surface";
import { briefSurface, SAMPLE_BRIEF } from "@/kickoff/surfaces/brief";
import type { BriefSlot } from "@/kickoff/surfaces/brief/adapter";
import { markdownToDoc } from "@/kickoff/surfaces/brief/markdown";
import { mountRoom, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;

interface BriefRead {
  markdown: string;
  headings: Array<{ level: number; text: string }>;
  words: number;
  signedOff: { at: number; note: string } | null;
}

/** A room already holding a brief, the way a reload finds one in storage. */
const storedRoom = (slot: BriefSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: slot },
});

async function openRoom(room?: RoomState): Promise<void> {
  harness = await mountRoom({
    surfaces: [{ surface: briefSurface, handle: createSurfaceHandle("brief") }],
    room,
  });
}

/** Waits for the pane's editor chunk to land and its adapter to go on the handle. */
async function paneReady(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelector(".bf-doc")).not.toBeNull();
  });
  await harness.settle();
}

const read = async (): Promise<BriefRead> =>
  (await run(() => harness.call("brief.get", {}))) as BriefRead;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The brief summarises itself for the room", () => {
  it("Scenario: Summary in the snapshot — surfaces.brief has four headings and signedOff false", async () => {
    await openRoom();
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Load the sample launch" }),
      );
    });
    await paneReady();

    const snapshot = (await run(() =>
      harness.call("kickoff.snapshot", {}),
    )) as {
      surfaces: {
        brief: {
          headings: Array<{ level: number; text: string }>;
          words: number;
          signedOff: boolean;
        };
      };
      withheld: string[];
    };

    expect(snapshot.surfaces.brief.headings).toEqual([
      { level: 2, text: "Goal" },
      { level: 2, text: "Audience" },
      { level: 2, text: "Scope" },
      { level: 2, text: "Risks" },
    ]);
    expect(snapshot.surfaces.brief.words).toBeGreaterThan(0);
    expect(snapshot.surfaces.brief.signedOff).toBe(false);
    expect(snapshot.withheld).toContain("brief.export");
  });
});

describe("Requirement: The brief persists and restores", () => {
  it("Scenario: Reload — the text and the sign-off state are back", async () => {
    const stamp = { at: 1_700_000_000_000, note: "Scope agreed with design" };
    await openRoom(
      storedRoom({
        doc: markdownToDoc("## Goal\nShip the pricing page."),
        signedOff: stamp,
      }),
    );
    await paneReady();

    const brief = await read();

    expect(brief.markdown).toContain("Ship the pricing page.");
    expect(brief.headings).toEqual([{ level: 2, text: "Goal" }]);
    expect(brief.signedOff).toEqual(stamp);
    expect(screen.getByText("Signed off")).toBeTruthy();
    expect(screen.getByText("Scope agreed with design")).toBeTruthy();
  });

  it("puts what a caller wrote into surfaces.brief and on to the room's key", async () => {
    await openRoom(
      storedRoom({ doc: markdownToDoc("## Risks"), signedOff: null }),
    );
    await paneReady();

    await run(() =>
      harness.call("brief.insert", {
        content: "- Fonts blocked by the content policy",
        after_heading: "Risks",
      }),
    );
    await harness.settle();

    const slot = harness.state().surfaces.brief as BriefSlot;
    expect(JSON.stringify(slot.doc)).toContain(
      "Fonts blocked by the content policy",
    );
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
        "Fonts blocked by the content policy",
      );
    });
  });

  it("fills the pane from the sample launch, with the four sections a kickoff starts from", () => {
    const slot = briefSurface.sample() as BriefSlot;

    expect(SAMPLE_BRIEF).toContain("## Goal");
    expect(JSON.stringify(slot.doc)).toContain("Teams of five to fifty");
    expect(slot.signedOff).toBeNull();
    expect(briefSurface.initial()).toEqual({
      doc: markdownToDoc(""),
      signedOff: null,
    });
  });
});

describe("Requirement: A surface declares itself to the room", () => {
  it("shows the Brief as a pane, in the footer's credits and as a group of the panel's catalog", async () => {
    await openRoom(
      storedRoom({ doc: markdownToDoc("## Goal"), signedOff: null }),
    );

    expect(screen.getByLabelText("Brief")).toBeTruthy();
    expect(screen.getByText("Tiptap")).toBeTruthy();

    const catalog = kickoffCatalog([briefSurface], "brief");
    const entries = catalog.entries ?? [];
    expect((catalog.groups ?? []).map((group) => group.key)).toEqual([
      "kickoff",
      "brief",
      "brief.selection",
    ]);
    expect(
      entries
        .filter((entry) => entry.group === "brief")
        .map((entry) => entry.name),
    ).toEqual([
      "brief.get",
      "brief.insert",
      "brief.set_heading",
      "brief.clear",
      "brief.sign_off",
    ]);
    expect(entries.find((entry) => entry.name === "brief.get")?.badges).toEqual(
      ["read-only"],
    );
    expect(
      entries.find((entry) => entry.name === "brief.clear")?.badges,
    ).toEqual(["asks-you", "destructive"]);
    expect(
      entries.find((entry) => entry.name === "brief.sign_off")?.badges,
    ).toEqual(["form"]);
    expect(
      entries.find((entry) => entry.name === "brief.insert")?.sample,
    ).toMatchObject({ after_heading: "Risks" });
    expect(
      entries.find((entry) => entry.name === "brief.replace_selection")?.group,
    ).toBe("brief.selection");
    expect(catalog.withheld).toContainEqual({
      name: "brief.export",
      why: "sending the brief on stays human",
    });
  });
});
