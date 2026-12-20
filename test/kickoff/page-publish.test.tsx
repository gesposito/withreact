// Publishing: the one thing on the Page that no tool does. The person presses
// Publish in the pane, the pane stamps itself, the copy goes into the room's
// own storage, and /kickoff/published draws it. The real editor is mounted here —
// Puck renders inline, so it runs in jsdom — which is what makes the press a
// real press rather than a call to the handler behind it.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import KickoffPublishedPage from "@/app/kickoff/published/page";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import {
  EMPTY_ROOM,
  STORAGE_KEY,
  SURFACE_TITLE,
  type RoomState,
} from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import { PageTools } from "@/kickoff/surfaces/page/PageTools";
import PageView from "@/kickoff/surfaces/page/PageView";
import { emptyPage, type PageSlot } from "@/kickoff/surfaces/page/adapter";
import { block, pageOf } from "./page-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let handle: SurfaceHandle;

/** The pane as the room registers it: the real tools and the real editor. */
const pageSurface: Surface = {
  id: "page",
  title: SURFACE_TITLE.page,
  credit: { pane: SURFACE_TITLE.page, name: "Puck", license: "MIT" },
  Tools: PageTools,
  View: PageView,
  catalog: {
    entries: [{ name: "page.get", badges: ["read-only"], sample: {} }],
    withheld: [{ name: "page.publish", why: "publishing stays human" }],
  },
  initial: (): PageSlot => ({ data: emptyPage(), seq: 0, published: null }),
  sample: (): PageSlot => ({ data: emptyPage(), seq: 0, published: null }),
};

/** A room already holding a page, the way a reload finds one in storage. */
const storedRoom = (slot: PageSlot): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { page: slot },
});

const HERO = block("Hero", "Hero-1", {
  title: "Ship on Thursday",
  description: "One week, one page.",
});

async function openPane(slot: PageSlot): Promise<void> {
  handle = createSurfaceHandle("page");
  harness = await mountSurfaces({
    surfaces: [{ surface: pageSurface, handle }],
    views: true,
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

describe("Requirement: Publishing is the person's press", () => {
  it("Scenario: Publish — page.get reports published.at, the header shows Published and the route renders the blocks", async () => {
    await openPane({ data: pageOf([HERO], "Aurora"), seq: 1, published: null });
    const before = (await run(() => harness.call("page.get", {}))) as {
      published: { at: number } | null;
    };

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const after = (await run(() => harness.call("page.get", {}))) as {
      published: { at: number } | null;
    };

    expect(before.published).toBeNull();
    expect(after.published?.at).toBeGreaterThan(0);
    expect(screen.getByText("Published")).toBeTruthy();
    // The stamp is the way back to the copy it announces.
    expect(
      screen.getByRole("link", { name: "Published" }).getAttribute("href"),
    ).toBe("/kickoff/published");

    // The copy goes into the room's own storage, which is where the route reads it.
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
        "Ship on Thursday",
      );
    });
    cleanup();

    render(<KickoffPublishedPage />);
    expect(await screen.findByText("Ship on Thursday")).toBeTruthy();
    expect(screen.getByText("One week, one page.")).toBeTruthy();
    expect(screen.getByLabelText("Published page").textContent).toContain(
      "Aurora",
    );
  });

  it("shows the Publish button as withheld from agents, beside the editor's own control", async () => {
    await openPane({ data: pageOf([HERO]), seq: 1, published: null });

    expect(screen.getByRole("button", { name: "Publish" })).toBeTruthy();
    expect(screen.getByText("withheld from agents")).toBeTruthy();
    expect(screen.queryByText("Published")).toBeNull();
  });

  it("Scenario: Withheld — page.publish is listed under withheld and absent from getTools()", async () => {
    await openPane({ data: pageOf([HERO]), seq: 1, published: null });

    expect(harness.toolNames()).toEqual([
      "page.focus_block",
      "page.get",
      "page.insert_block",
      "page.remove_block",
      "page.update_block",
    ]);
    expect(harness.toolNames()).not.toContain("page.publish");
    expect(kickoffCatalog([pageSurface], null).withheld).toContainEqual({
      name: "page.publish",
      why: "publishing stays human",
    });
  });

  it("publishes the page as it stands, including what a caller inserted", async () => {
    await openPane({ data: pageOf([HERO]), seq: 1, published: null });

    await run(() =>
      harness.call("page.insert_block", {
        type: "CTA",
        props: { label: "Read the brief" },
      }),
    );
    await harness.settle();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
        "Read the brief",
      );
    });
    cleanup();

    render(<KickoffPublishedPage />);

    expect(await screen.findByText("Ship on Thursday")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Read the brief" })).toBeTruthy();
  });

  it("shows the empty state on a tab that has published nothing", async () => {
    render(<KickoffPublishedPage />);

    expect(await screen.findByText("Nothing published yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Kickoff room" })).toBeTruthy();
  });

  it("shows the empty state when the room was stored without a publish", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...storedRoom({ data: pageOf([HERO]), seq: 1, published: null }),
        pulse: undefined,
        hydrated: undefined,
      }),
    );

    render(<KickoffPublishedPage />);

    expect(await screen.findByText("Nothing published yet.")).toBeTruthy();
    expect(screen.queryByText("Ship on Thursday")).toBeNull();
  });
});

describe("Requirement: The page persists and restores", () => {
  it("keeps the published copy in the pane's slot beside the page the person is still editing", async () => {
    await openPane({ data: pageOf([HERO]), seq: 1, published: null });

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });

    const slot = harness.state().surfaces.page as PageSlot;
    expect(slot.published?.at).toBeGreaterThan(0);
    expect(slot.published?.data.content).toHaveLength(1);
    expect(slot.seq).toBe(1);
  });
});
