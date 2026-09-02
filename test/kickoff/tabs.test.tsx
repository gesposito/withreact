// One editor on a page of its own: what such a page registers, what its panel
// lists, the nav a person crosses the room and its editors with, and the sample
// launch a person loads from any of them.
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createFakeModelContext } from "model-context/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/app/providers";
import BriefTab from "@/app/kickoff/brief/page";
import PageTab from "@/app/kickoff/page/page";
import { FOCUSED_TAG, kickoffCatalog } from "@/kickoff/lib/catalog";
import { EMPTY_ROOM, serialize, STORAGE_KEY, SURFACE_IDS, SURFACE_TITLE, type RoomState } from "@/kickoff/lib/room";
import { RoomNav } from "@/kickoff/components/RoomNav";
import { createSurfaceHandle } from "@/kickoff/lib/surface";
import { briefSurface } from "@/kickoff/surfaces/brief";
import { markdownToDoc } from "@/kickoff/surfaces/brief/markdown";
import { mountRoom, run, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

const pathname = vi.hoisted(() => ({ value: "/kickoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

let harness: KickoffHarness;
let route: { tools(): string[]; dispose(): void } | undefined;

/** A launch in storage, so a page draws its pane rather than the empty room. */
const stored = (): string => serialize({ ...EMPTY_ROOM, launch: { name: "Aurora launch week", createdAt: 1 } });

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { page: { items: [] } },
});

/** The page as one of its editors' own pages mounts it. */
const openTab = async (stub: StubSurface, room?: RoomState): Promise<KickoffHarness> =>
  mountRoom({ surfaces: [stub], single: true, room });

/** A route's own page, over the site's providers and the library's testing fake. */
async function mountRoute(node: ReactNode): Promise<{ tools(): string[]; dispose(): void }> {
  const fake = createFakeModelContext({ preset: "chrome152" });
  const uninstall = fake.install();
  await act(async () => {
    render(<Providers>{node}</Providers>);
    await fake.settle();
  });
  return { tools: () => fake.tools().map((tool) => tool.name).sort(), dispose: uninstall };
}

/** The page as the browser has it while the person is looking at another tab. */
const hidePage = (): void => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
};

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
  route?.dispose();
  route = undefined;
  window.localStorage.clear();
  // The page is visible again whatever a test did to it, and whether or not its
  // assertions held: a hidden document left behind would make every later
  // freshening test pass by reading nothing.
  Reflect.deleteProperty(document, "visibilityState");
  for (const host of [...document.querySelectorAll("rmc-agent-panel")]) host.remove();
});

describe("Requirement: Each editor has a route of its own", () => {
  it("Scenario: The Brief on its own route — one pane, the Brief's tools, and no room tool", async () => {
    pathname.value = "/kickoff/brief";
    window.localStorage.setItem(STORAGE_KEY, stored());
    route = await mountRoute(<BriefTab />);

    expect(screen.getByRole("main", { name: "Kickoff room" })).toBeDefined();
    expect(document.querySelectorAll(".kk-pane")).toHaveLength(1);
    expect(screen.getByLabelText("Brief")).toBeDefined();
    expect(route.tools().length).toBeGreaterThan(0);
    for (const name of route.tools()) expect(name.startsWith("brief."), name).toBe(true);
  });

  it("Scenario: The Page's route is its editor — /kickoff/page holds the pane, not the published copy", async () => {
    pathname.value = "/kickoff/page";
    window.localStorage.setItem(STORAGE_KEY, stored());
    route = await mountRoute(<PageTab />);

    expect(screen.getByRole("main", { name: "Kickoff room" })).toBeDefined();
    expect(screen.queryByLabelText("Published page")).toBeNull();
    expect(screen.getByLabelText("Page")).toBeDefined();
    for (const name of route.tools()) expect(name.startsWith("page."), name).toBe(true);
  });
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

  it("never tags its one group as focused, there being no other pane to be in", async () => {
    const brief = stubSurface("brief");
    harness = await openTab(brief, loaded());

    fireEvent.pointerDown(screen.getByLabelText("Brief").querySelector(".kk-pane-body") as HTMLElement);
    await harness.settle();

    const panel = document.querySelector("rmc-agent-panel")?.shadowRoot?.textContent ?? "";
    expect(harness.state().focused).toBe("brief");
    expect(panel).toContain("brief");
    expect(panel).not.toContain(`· ${FOCUSED_TAG}`);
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

  it("Scenario: Two navs, each with its own current — the product and the editor", async () => {
    pathname.value = "/kickoff/brief";
    harness = await openTab(stubSurface("brief"), loaded());
    const products = within(screen.getByRole("navigation", { name: "Products" }));

    expect(products.getByRole("link", { name: "Kickoff" }).getAttribute("aria-current")).toBe("page");
    expect(products.getByRole("link", { name: "Handoff" }).getAttribute("aria-current")).toBeNull();
    expect(navLink("Brief").getAttribute("aria-current")).toBe("page");
    expect(navLink("Room").getAttribute("aria-current")).toBeNull();
  });

  it("is in the header of a page holding one editor as well as of the room", async () => {
    pathname.value = "/kickoff/brief";
    harness = await openTab(stubSurface("brief"), loaded());

    expect(within(screen.getByRole("banner")).getByRole("navigation", { name: "The room and its editors" })).toBeDefined();
    expect(navLink("Brief").getAttribute("aria-current")).toBe("page");
  });
});

describe("Requirement: A page freshens when the person comes back to it", () => {
  /** What another tab left under the room's key while this one was away. */
  const elsewhere = (revision: number): string =>
    serialize({ ...loaded(), revision, launch: { name: "Written elsewhere", createdAt: 2 } });

  /** A room whose Brief holds this markdown, as another tab would leave one. */
  const briefRoom = (markdown: string, revision: number): string =>
    serialize({ ...loaded(), revision, surfaces: { brief: { doc: markdownToDoc(markdown), signedOff: null } } });

  /** The Brief tab with the editor the browser loads, rather than a stub. */
  const openBriefTab = async (room: string): Promise<KickoffHarness> => {
    window.localStorage.setItem(STORAGE_KEY, room);
    return mountRoom({ surfaces: [{ surface: briefSurface, handle: createSurfaceHandle("brief") }], single: true });
  };

  /** Waits for the Tiptap document on screen to show this line. */
  const briefShows = async (line: string): Promise<void> => {
    await waitFor(() => {
      expect(document.querySelector(".bf-doc")?.textContent ?? "").toContain(line);
    });
    await harness.settle();
  };

  /** The brief as its own read tool answers it. */
  const briefGet = async (): Promise<string> => {
    const read = (await run(() => harness.call("brief.get", {}))) as { markdown?: string };
    return read.markdown ?? "";
  };

  /** The person came back to this tab. */
  const comeBack = async (): Promise<void> => {
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
  };

  it("Scenario: Another tab wrote — the Brief's editor opens on the stored document and takes the next write", async () => {
    harness = await openBriefTab(briefRoom("## Risks\n\n- The pricing page slips past Thursday", 1));
    await briefShows("slips past Thursday");

    window.localStorage.setItem(STORAGE_KEY, briefRoom("## Risks\n\n- Fonts blocked by the content policy", 7));
    await comeBack();
    await briefShows("Fonts blocked");

    expect(await briefGet()).toContain("Fonts blocked by the content policy");
    expect(await briefGet()).not.toContain("slips past Thursday");

    await run(() => harness.call("brief.insert", { content: "- Support needs the walkthrough", after_heading: "Risks" }));
    await harness.settle();

    const written = await briefGet();
    expect(written).toContain("Support needs the walkthrough");
    expect(written).toContain("Fonts blocked by the content policy");
  });

  it("Scenario: Another tab wrote — the stored room at a higher revision lands in this page", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    window.localStorage.setItem(STORAGE_KEY, elsewhere(7));

    await comeBack();

    expect(harness.state().revision).toBe(7);
    expect(harness.state().launch?.name).toBe("Written elsewhere");
    expect(screen.getByRole("banner").textContent).toContain("Written elsewhere");
  });

  it("Scenario: An absent key empties the page — another tab pressed Start over", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    window.localStorage.removeItem(STORAGE_KEY);

    await comeBack();

    expect(harness.state().launch).toBeNull();
    expect(harness.state().surfaces).toEqual({});
    expect(screen.getByLabelText("Empty room")).toBeDefined();
  });

  it("Scenario: Storage has not moved — the key holding what this page last read changes nothing", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    window.localStorage.setItem(STORAGE_KEY, serialize(loaded()));
    const before = harness.state();

    await comeBack();

    expect(harness.state()).toBe(before);
    expect(harness.state().generation).toBe(0);
  });

  it("Scenario: Another tab wrote at the same revision — the revision each tab counts is its own", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    window.localStorage.setItem(STORAGE_KEY, elsewhere(loaded().revision));

    await comeBack();

    expect(harness.state().launch?.name).toBe("Written elsewhere");
    expect(harness.state().revision).toBe(loaded().revision);
    expect(harness.state().generation).toBe(1);
  });

  it.each(["focus", "pageshow"])(
    "Scenario: Two windows side by side — the page takes what the other wrote on %s",
    async (event) => {
      harness = await openTab(stubSurface("brief"), loaded());
      window.localStorage.setItem(STORAGE_KEY, elsewhere(9));

      await act(async () => {
        window.dispatchEvent(new Event(event));
      });

      expect(harness.state().launch?.name).toBe("Written elsewhere");
    },
  );

  it("reads nothing while the page is not visible, whichever event fires", async () => {
    harness = await openTab(stubSurface("brief"), loaded());
    hidePage();
    window.localStorage.setItem(STORAGE_KEY, elsewhere(9));

    await comeBack();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("pageshow"));
    });

    expect(harness.state().revision).toBe(loaded().revision);
    expect(harness.state().launch?.name).toBe("Aurora launch week");
    expect(harness.state().generation).toBe(0);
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
