// One editor on a page of its own: what such a page registers, what its panel
// lists, the nav a person crosses the room and its editors with, the sample
// launch a person loads from any of them, and the slot of the stored room each
// page writes.
import { Suspense, type ReactNode } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createFakeModelContext } from "model-context/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/app/providers";
import BriefTab from "@/app/kickoff/brief/page";
import PageTab from "@/app/kickoff/page/page";
import { FOCUSED_TAG, kickoffCatalog } from "@/kickoff/lib/catalog";
import {
  deserialize,
  EMPTY_ROOM,
  serialize,
  STORAGE_KEY,
  SURFACE_IDS,
  SURFACE_TITLE,
  WRITE_DELAY_MS,
  type EditRecord,
  type RoomState,
} from "@/kickoff/lib/room";
import { RoomNav } from "@/kickoff/components/RoomNav";
import { RoomStoreProvider } from "@/kickoff/lib/store";
import { createSurfaceHandle } from "@/kickoff/lib/surface";
import { briefSurface } from "@/kickoff/surfaces/brief";
import { markdownToDoc } from "@/kickoff/surfaces/brief/markdown";
import { mountRoom, mountSurfaces, run, type KickoffHarness } from "./harness";
import { event, fakePlan, MONDAY, THURSDAY, when } from "./plan-fake";
import { stubSurface, type StubSurface } from "./stubs";

const pathname = vi.hoisted(() => ({ value: "/kickoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

let harness: KickoffHarness;
let route: { tools(): string[]; dispose(): void } | undefined;
let tabs:
  | {
      call(name: string, args?: Record<string, unknown>): Promise<unknown>;
      dispose(): void;
    }
  | undefined;

/** The machine caller that signs the writes here. */
const CALLER = "Coding agent";

/** A launch in storage, so a page draws its pane rather than the empty room. */
const stored = (): string =>
  serialize({
    ...EMPTY_ROOM,
    launch: { name: "Aurora launch week", createdAt: 1 },
  });

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { page: { items: [] } },
});

/** The page as one of its editors' own pages mounts it. */
const openTab = async (
  stub: StubSurface,
  room?: RoomState,
): Promise<KickoffHarness> =>
  mountRoom({ surfaces: [stub], single: true, room });

/** An editor's own page with its editor mounted, the way the browser has one. */
const openStubTab = async (
  stub: StubSurface,
  room: RoomState,
): Promise<KickoffHarness> => {
  const mounted = await mountRoom({ surfaces: [stub], single: true, room });
  await act(async () => {
    stub.setReady(true);
    await mounted.fake.settle();
  });
  return mounted;
};

/** A route's own page, over the site's providers and the library's testing fake. */
async function mountRoute(
  node: ReactNode,
): Promise<{ tools(): string[]; dispose(): void }> {
  const fake = createFakeModelContext({ preset: "chrome152" });
  const uninstall = fake.install();
  await act(async () => {
    render(<Providers>{node}</Providers>);
    await fake.settle();
  });
  return {
    tools: () =>
      fake
        .tools()
        .map((tool) => tool.name)
        .sort(),
    dispose: uninstall,
  };
}

/**
 * Two editors' own pages in one browser: one room each over the one
 * `localStorage`, with both editors' tools on one registry, so a test can write
 * through either page without the other reading the key again.
 */
async function mountTabs(
  stubs: readonly StubSurface[],
): Promise<NonNullable<typeof tabs>> {
  const fake = createFakeModelContext({ preset: "chrome152" });
  const uninstall = fake.install();
  await act(async () => {
    render(
      <Providers>
        {stubs.map(({ surface, handle }) => (
          <RoomStoreProvider key={surface.id} surface={surface.id}>
            <surface.Tools handle={handle} />
            <Suspense fallback={null}>
              <surface.View handle={handle} />
            </Suspense>
          </RoomStoreProvider>
        ))}
      </Providers>,
    );
    await fake.settle();
  });
  await act(async () => {
    for (const stub of stubs) stub.setReady(true);
    await fake.settle();
  });
  return {
    call: (name, args = {}) => fake.executeTool(name, args),
    dispose: uninstall,
  };
}

/**
 * The room under the key once a page's debounced write has changed what it
 * holds; `before` is the value the key held when the change was made.
 */
async function written(before: string | null): Promise<RoomState> {
  await waitFor(
    () => {
      expect(window.localStorage.getItem(STORAGE_KEY)).not.toBe(before);
    },
    { timeout: 3_000, interval: 25 },
  );
  const room = deserialize(window.localStorage.getItem(STORAGE_KEY));
  if (room === null) throw new Error("the key holds no room a page could read");
  return room;
}

/** The page as the browser has it while the person is looking at another tab. */
const hidePage = (): void => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => "hidden",
  });
};

/** The page as the browser has it once the person is looking at it again. */
const showPage = (): void => {
  Reflect.deleteProperty(document, "visibilityState");
};

/** The person came back to this page. */
const comeBack = async (): Promise<void> => {
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

const navLink = (label: string): HTMLAnchorElement =>
  within(
    screen.getByRole("navigation", { name: "The room and its editors" }),
  ).getByRole("link", {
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
  tabs?.dispose();
  tabs = undefined;
  window.localStorage.clear();
  // The page is visible again whatever a test did to it, and whether or not its
  // assertions held: a hidden document left behind would make every later
  // freshening test pass by reading nothing.
  Reflect.deleteProperty(document, "visibilityState");
  for (const host of [...document.querySelectorAll("rmc-agent-panel")])
    host.remove();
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
    for (const name of route.tools())
      expect(name.startsWith("brief."), name).toBe(true);
  });

  it("Scenario: The Page's route is its editor — /kickoff/page holds the pane, not the published copy", async () => {
    pathname.value = "/kickoff/page";
    window.localStorage.setItem(STORAGE_KEY, stored());
    route = await mountRoute(<PageTab />);

    expect(screen.getByRole("main", { name: "Kickoff room" })).toBeDefined();
    expect(screen.queryByLabelText("Published page")).toBeNull();
    expect(screen.getByLabelText("Page")).toBeDefined();
    for (const name of route.tools())
      expect(name.startsWith("page."), name).toBe(true);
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
    expect(catalog.groups?.map((group) => group.key)).toEqual([
      "page",
      "page.selection",
    ]);
    expect(
      (catalog.entries ?? []).some((entry) =>
        entry.name.startsWith("kickoff."),
      ),
    ).toBe(false);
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
    expect(
      kickoffCatalog(
        surfaces.map((stub) => stub.surface),
        null,
      ).groups?.[0]?.key,
    ).toBe("kickoff");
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

    fireEvent.pointerDown(
      screen
        .getByLabelText("Brief")
        .querySelector(".kk-pane-body") as HTMLElement,
    );
    await harness.settle();

    const panel =
      document.querySelector("rmc-agent-panel")?.shadowRoot?.textContent ?? "";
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
      expect(
        navLink(SURFACE_TITLE[surface]).getAttribute("href"),
        surface,
      ).toBe(`/kickoff/${surface}`);
    }
    expect(navLink("Diagram").getAttribute("aria-current")).toBe("page");
    expect(navLink("Room").getAttribute("aria-current")).toBeNull();
  });

  it("Scenario: Current in the room — Room carries the mark and no editor's link does", () => {
    pathname.value = "/kickoff";
    render(<RoomNav />);

    expect(navLink("Room").getAttribute("aria-current")).toBe("page");
    for (const surface of SURFACE_IDS) {
      expect(
        navLink(SURFACE_TITLE[surface]).getAttribute("aria-current"),
        surface,
      ).toBeNull();
    }
  });

  it("Scenario: Two navs, each with its own current — the product and the editor", async () => {
    pathname.value = "/kickoff/brief";
    harness = await openTab(stubSurface("brief"), loaded());
    const products = within(
      screen.getByRole("navigation", { name: "Products" }),
    );

    expect(
      products
        .getByRole("link", { name: "Kickoff" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      products
        .getByRole("link", { name: "Handoff" })
        .getAttribute("aria-current"),
    ).toBeNull();
    expect(navLink("Brief").getAttribute("aria-current")).toBe("page");
    expect(navLink("Room").getAttribute("aria-current")).toBeNull();
  });

  it("is in the header of a page holding one editor as well as of the room", async () => {
    pathname.value = "/kickoff/brief";
    harness = await openTab(stubSurface("brief"), loaded());

    expect(
      within(screen.getByRole("banner")).getByRole("navigation", {
        name: "The room and its editors",
      }),
    ).toBeDefined();
    expect(navLink("Brief").getAttribute("aria-current")).toBe("page");
  });
});

describe("Requirement: A page freshens when the person comes back to it", () => {
  /** What another tab left under the room's key while this one was away. */
  const elsewhere = (revision: number): string =>
    serialize({
      ...loaded(),
      revision,
      launch: { name: "Written elsewhere", createdAt: 2 },
    });

  /** A room whose Brief holds this markdown, as another tab would leave one. */
  const briefRoom = (markdown: string, revision: number): string =>
    serialize({
      ...loaded(),
      revision,
      surfaces: { brief: { doc: markdownToDoc(markdown), signedOff: null } },
    });

  /** The Brief tab with the editor the browser loads, rather than a stub. */
  const openBriefTab = async (room: string): Promise<KickoffHarness> => {
    window.localStorage.setItem(STORAGE_KEY, room);
    return mountRoom({
      surfaces: [
        { surface: briefSurface, handle: createSurfaceHandle("brief") },
      ],
      single: true,
    });
  };

  /** Waits for the Tiptap document on screen to show this line. */
  const briefShows = async (line: string): Promise<void> => {
    await waitFor(() => {
      expect(document.querySelector(".bf-doc")?.textContent ?? "").toContain(
        line,
      );
    });
    await harness.settle();
  };

  /** The brief as its own read tool answers it. */
  const briefGet = async (): Promise<string> => {
    const read = (await run(() => harness.call("brief.get", {}))) as {
      markdown?: string;
    };
    return read.markdown ?? "";
  };

  it("Scenario: Another tab wrote — the Brief's editor opens on the stored document and takes the next write", async () => {
    harness = await openBriefTab(
      briefRoom("## Risks\n\n- The pricing page slips past Thursday", 1),
    );
    await briefShows("slips past Thursday");

    window.localStorage.setItem(
      STORAGE_KEY,
      briefRoom("## Risks\n\n- Fonts blocked by the content policy", 7),
    );
    await comeBack();
    await briefShows("Fonts blocked");

    expect(await briefGet()).toContain("Fonts blocked by the content policy");
    expect(await briefGet()).not.toContain("slips past Thursday");

    await run(() =>
      harness.call("brief.insert", {
        content: "- Support needs the walkthrough",
        after_heading: "Risks",
      }),
    );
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
    expect(screen.getByRole("banner").textContent).toContain(
      "Written elsewhere",
    );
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

  it("Scenario: A pending edit is written before the page reads the key back", async () => {
    /** The record another tab left with the slot it wrote. */
    const theirs: EditRecord = {
      at: 3,
      surface: "brief",
      by: "Chrome",
      summary: "added a line",
    };
    const theirLine = {
      items: [{ id: "brief-1", text: "the other tab's line" }],
    };
    harness = await openStubTab(stubSurface("plan"), loaded());
    hidePage();
    window.localStorage.setItem(
      STORAGE_KEY,
      serialize({
        ...loaded(),
        revision: 5,
        surfaces: { ...loaded().surfaces, brief: theirLine },
        edits: [theirs],
      }),
    );

    // The page's own change is still waiting on the write timer when the person
    // comes back to it.
    await run(() =>
      harness.call("plan.add", {
        text: "the Plan page's line",
        as: "Coding agent",
      }),
    );
    showPage();
    await comeBack();

    const room = deserialize(window.localStorage.getItem(STORAGE_KEY));
    expect(room?.surfaces.brief).toEqual(theirLine);
    expect(room?.surfaces.plan).toEqual({
      items: [{ id: "plan-1", text: "the Plan page's line" }],
    });
    expect(room?.edits.map((record) => record.surface)).toEqual([
      "brief",
      "plan",
    ]);
    expect(harness.state().surfaces.brief).toEqual(theirLine);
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
    fireEvent.click(
      screen.getByRole("button", { name: "Load the sample launch" }),
    );

    expect(Object.keys(harness.state().surfaces).sort()).toEqual(
      [...SURFACE_IDS].sort(),
    );
    expect(harness.state().revision).toBe(1);
  });
});

describe("Requirement: A page writes its own slot", () => {
  /** The record the Brief tab left behind with its slot. */
  const BRIEF_RECORD: EditRecord = {
    at: 5,
    surface: "brief",
    by: "Chrome",
    summary: "added 1 block at the end",
  };

  /** The room the Brief tab stored while this page was elsewhere. */
  const fromBriefTab = (): RoomState => ({
    ...EMPTY_ROOM,
    hydrated: true,
    launch: { name: "Aurora launch week", createdAt: 1 },
    layout: { lg: [{ i: "brief", x: 0, y: 0, w: 6, h: 12 }] },
    focused: "brief",
    surfaces: {
      brief: { doc: "written by the Brief tab" },
      plan: { events: [], seq: 0 },
    },
    edits: [BRIEF_RECORD],
    revision: 4,
  });

  /** The room this page read before that: its copy of the brief is the one the Brief tab has moved past. */
  const beforeThat = (): RoomState => ({
    ...fromBriefTab(),
    layout: {},
    focused: null,
    surfaces: {
      brief: { doc: "the copy this page read" },
      plan: { events: [], seq: 0 },
    },
    edits: [],
    revision: 2,
  });

  /** The four slots a room holds, as the stubs serialise them. */
  const fourSlots = (): RoomState => ({
    ...beforeThat(),
    surfaces: {
      brief: { items: [] },
      diagram: { items: [] },
      page: { items: [] },
      plan: { items: [] },
    },
  });

  /** The Plan editor's own page, over a week with no calendar behind it. */
  const openPlanTab = async (room: RoomState): Promise<void> => {
    const plan = fakePlan({
      events: [event("e1", "Standup", MONDAY, [9, 30], [10, 0])],
      seq: 1,
    });
    harness = await mountSurfaces({
      surfaces: [{ surface: plan.surface, handle: plan.handle }],
      single: true,
      room,
    });
    await act(async () => {
      plan.setReady(true);
      await harness.fake.settle();
    });
  };

  /** The week a stored plan slot holds, by title. */
  const titles = (slot: unknown): string[] =>
    (slot as { events: Array<{ title: string }> }).events.map(
      (held) => held.title,
    );

  /** Every record in a stored room, as the surface it belongs to and the caller that left it. */
  const records = (room: RoomState): string[][] =>
    room.edits.map((record) => [record.surface, record.by]);

  /** One line booked in the Plan, as an agent books one. */
  const book = (): Promise<unknown> =>
    run(() =>
      harness.call("plan.add_event", {
        title: "Launch review",
        start: when(THURSDAY, 15),
        durationMinutes: 45,
        as: CALLER,
      }),
    );

  it("Scenario: A write from a page that is not in front keeps what another wrote", async () => {
    await openPlanTab(beforeThat());
    // The person is looking at another tab, and the Brief tab writes there: this
    // page goes on holding the copy of the brief it read and never sees this one.
    hidePage();
    const before = serialize(fromBriefTab());
    window.localStorage.setItem(STORAGE_KEY, before);

    expect((await book()) as { ok: boolean }).toMatchObject({ ok: true });
    const room = await written(before);

    expect(room.surfaces.brief).toEqual({ doc: "written by the Brief tab" });
    expect(titles(room.surfaces.plan)).toEqual(["Standup", "Launch review"]);
    expect(records(room)).toEqual([
      ["brief", "Chrome"],
      ["plan", CALLER],
    ]);
    expect(room.revision).toBe(fromBriefTab().revision + 1);
    expect(room.launch).toEqual(fromBriefTab().launch);
    expect(room.layout).toEqual(fromBriefTab().layout);
    expect(room.focused).toBe("brief");
  });

  it("Scenario: Two pages write in turn — both slots and both records are stored", async () => {
    window.localStorage.setItem(STORAGE_KEY, serialize(beforeThat()));
    tabs = await mountTabs([stubSurface("brief"), stubSurface("plan")]);

    const start = window.localStorage.getItem(STORAGE_KEY);
    await run(() =>
      tabs!.call("brief.add", { text: "the Brief page's line", as: CALLER }),
    );
    const afterBrief = await written(start);
    expect(afterBrief.surfaces.brief).toEqual({
      items: [{ id: "brief-1", text: "the Brief page's line" }],
    });

    const between = window.localStorage.getItem(STORAGE_KEY);
    await run(() =>
      tabs!.call("plan.add", { text: "the Plan page's line", as: CALLER }),
    );
    const afterPlan = await written(between);

    expect(afterPlan.surfaces.brief).toEqual({
      items: [{ id: "brief-1", text: "the Brief page's line" }],
    });
    expect(afterPlan.surfaces.plan).toEqual({
      items: [{ id: "plan-1", text: "the Plan page's line" }],
    });
    expect(records(afterPlan)).toEqual([
      ["brief", CALLER],
      ["plan", CALLER],
    ]);
    expect(afterPlan.revision).toBe(beforeThat().revision + 2);
  });

  it("Scenario: After a merge write the page holds the stored launch and the other slots", async () => {
    harness = await openStubTab(stubSurface("brief"), beforeThat());
    hidePage();
    // Another tab opened a launch of its own and wrote it while this page was
    // away, so this page has never read it.
    const before = serialize({
      ...fromBriefTab(),
      launch: { name: "Written elsewhere", createdAt: 2 },
    });
    window.localStorage.setItem(STORAGE_KEY, before);

    await run(() =>
      harness.call("brief.add", { text: "the Brief page's line", as: CALLER }),
    );
    const room = await written(before);

    expect(room.launch?.name).toBe("Written elsewhere");
    expect(harness.state().launch?.name).toBe("Written elsewhere");
    expect(screen.getByRole("banner").textContent).toContain(
      "Written elsewhere",
    );
    expect(harness.state().surfaces.plan).toEqual(fromBriefTab().surfaces.plan);
    expect(harness.state().generation).toBe(0);

    showPage();
    await comeBack();

    // The key holds what this page wrote, so coming back reads nothing new and
    // the editor holding the line it just added is not opened again.
    expect(harness.state().launch?.name).toBe("Written elsewhere");
    expect(harness.state().generation).toBe(0);
    expect(harness.state().surfaces.brief).toEqual({
      items: [{ id: "brief-1", text: "the Brief page's line" }],
    });
  });

  it("Scenario: The room writes every slot — the page holding all four stores all four", async () => {
    const stubs = [
      stubSurface("brief"),
      stubSurface("diagram"),
      stubSurface("page"),
      stubSurface("plan"),
    ];
    harness = await mountRoom({ surfaces: stubs, room: fourSlots() });
    await act(async () => {
      for (const stub of stubs) stub.setReady(true);
      await harness.fake.settle();
    });

    const before = window.localStorage.getItem(STORAGE_KEY);
    await run(() => harness.call("page.add", { text: "a hero", as: CALLER }));
    const room = await written(before);

    expect(Object.keys(room.surfaces).sort()).toEqual([...SURFACE_IDS].sort());
    expect(room.surfaces.page).toEqual({
      items: [{ id: "page-1", text: "a hero" }],
    });
    expect(records(room)).toEqual([["page", CALLER]]);
    expect(room.edits[0].summary).toBe("added a hero");
    expect(room.revision).toBe(fourSlots().revision + 1);
  });

  it("Scenario: An absent key at write time keeps the page until it returns", async () => {
    await openPlanTab(beforeThat());
    hidePage();
    // Another tab pressed "Start over" while this page was elsewhere.
    window.localStorage.removeItem(STORAGE_KEY);

    expect((await book()) as { ok: boolean }).toMatchObject({ ok: true });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, WRITE_DELAY_MS * 2));
    });

    // The launch the person cleared is not put back, and the page goes on
    // showing the week the call just booked into.
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(harness.state().launch).toEqual(beforeThat().launch);
    expect(titles(harness.state().surfaces.plan)).toEqual([
      "Standup",
      "Launch review",
    ]);
    expect(harness.state().edits).toHaveLength(1);

    showPage();
    await comeBack();

    expect(harness.state().launch).toBeNull();
    expect(harness.state().surfaces).toEqual({});
    expect(harness.state().edits).toEqual([]);
  });

  it("Scenario: A launch loaded where the key held nothing — the page writes the whole launch", async () => {
    harness = await openTab(stubSurface("brief"));
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Load the sample launch" }),
    );
    const room = await written(null);

    expect(Object.keys(room.surfaces).sort()).toEqual([...SURFACE_IDS].sort());
    expect(room.launch?.name).toBe("Aurora launch week");
    expect(room.revision).toBe(1);
  });
});
