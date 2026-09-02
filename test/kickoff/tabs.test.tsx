// One editor on a page of its own: what such a page registers, what its panel
// lists, the nav a person crosses the room and its editors with, and the sample
// launch a person loads from any of them.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kickoffCatalog } from "@/kickoff/lib/catalog";
import { EMPTY_ROOM, SURFACE_IDS, SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import { RoomNav } from "@/kickoff/components/RoomNav";
import { mountRoom, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

const pathname = vi.hoisted(() => ({ value: "/kickoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

let harness: KickoffHarness;

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { page: { items: [] } },
});

/** The page as one of its editors' own pages mounts it. */
const openTab = async (stub: StubSurface, room?: RoomState): Promise<KickoffHarness> =>
  mountRoom({ surfaces: [stub], single: true, room });

const navLink = (label: string): HTMLAnchorElement =>
  within(screen.getByRole("navigation", { name: "The room and its editors" })).getByRole("link", {
    name: label,
  }) as HTMLAnchorElement;

beforeEach(() => {
  pathname.value = "/kickoff";
  window.localStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: A tab registers its own editor's tools only", () => {
  it("Scenario: The Page tab lists the Page's tools — no kickoff tool is registered or listed", async () => {
    const page = stubSurface("page");
    harness = await openTab(page, loaded());

    const registered = harness.toolNames();
    expect(registered).toEqual(["page.add", "page.clear", "page.get"]);
    expect(registered.some((name) => name.startsWith("kickoff."))).toBe(false);

    const catalog = kickoffCatalog([page.surface], null, { room: false });
    expect(catalog.groups?.map((group) => group.key)).toEqual(["page", "page.selection"]);
    expect((catalog.entries ?? []).some((entry) => entry.name.startsWith("kickoff."))).toBe(false);
    expect(catalog.withheld).toEqual([
      { name: "page.publish", why: "publishing stays human" },
      { name: "kickoff.reset", why: "starting over stays human" },
    ]);
  });

  it("Scenario: The room keeps its own tools — kickoff.snapshot and kickoff.focus_pane are the room's", async () => {
    const surfaces = [stubSurface("brief"), stubSurface("page")];
    harness = await mountRoom({ surfaces, room: loaded() });

    expect(harness.toolNames()).toContain("kickoff.snapshot");
    expect(harness.toolNames()).toContain("kickoff.focus_pane");
    expect(kickoffCatalog(surfaces.map((stub) => stub.surface), null).groups?.[0]?.key).toBe("kickoff");
  });

  it("names the launch without naming a pane the person is in", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    const header = screen.getByRole("banner");

    expect(header.textContent).toContain("Aurora launch week");
    expect(header.textContent).not.toContain("no pane focused");
    expect(screen.queryByRole("button", { name: "Reset layout" })).toBeNull();
    expect(screen.getByRole("button", { name: "Start over" })).toBeDefined();
  });

  it("credits the editor it holds, and not the grid the room lays four panes out with", async () => {
    harness = await openTab(stubSurface("plan"), loaded());
    const footer = screen.getByLabelText("Attribution");

    expect(footer.textContent).toContain("Plan editor");
    expect(footer.textContent).toContain("react-model-context");
    expect(footer.textContent).not.toContain("react-grid-layout");
  });
});

describe("Requirement: The nav crosses the room and its tabs", () => {
  it("Scenario: Current on a tab — the nav links the room and every editor, with this one current", () => {
    pathname.value = "/kickoff/diagram";
    render(<RoomNav />);

    expect(navLink("Room").getAttribute("href")).toBe("/kickoff");
    for (const surface of SURFACE_IDS) {
      expect(navLink(SURFACE_TITLE[surface]).getAttribute("href"), surface).toBe(`/kickoff/${surface}`);
    }
    expect(navLink("Diagram").getAttribute("aria-current")).toBe("page");
    expect(navLink("Room").getAttribute("aria-current")).toBeNull();
  });

  it("Scenario: Current in the room — Room carries the mark and no editor's link does", () => {
    pathname.value = "/kickoff";
    render(<RoomNav />);

    expect(navLink("Room").getAttribute("aria-current")).toBe("page");
    for (const surface of SURFACE_IDS) {
      expect(navLink(SURFACE_TITLE[surface]).getAttribute("aria-current"), surface).toBeNull();
    }
  });

  it("is in the header of a page holding one editor as well as of the room", async () => {
    pathname.value = "/kickoff/brief";
    harness = await openTab(stubSurface("brief"), loaded());

    expect(within(screen.getByRole("banner")).getByRole("navigation", { name: "The room and its editors" })).toBeDefined();
    expect(navLink("Brief").getAttribute("aria-current")).toBe("page");
  });
});

describe("Requirement: The sample launch fills every editor from any page", () => {
  it("Scenario: Loaded from one tab — the brief, the diagram, the page and the plan all get their sample", async () => {
    harness = await openTab(stubSurface("brief"));

    expect(screen.getByLabelText("Empty room")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Load the sample launch" }));

    expect(Object.keys(harness.state().surfaces).sort()).toEqual([...SURFACE_IDS].sort());
    expect(harness.state().revision).toBe(1);
  });
});
