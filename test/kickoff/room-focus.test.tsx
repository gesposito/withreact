// The focused pane: it is the one the person is in, the header says which,
// and nothing about the tool set moves when it changes. An agent can point at
// a pane before it writes there, and a link into the room can name one.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_ROOM, type RoomState } from "@/kickoff/lib/room";
import { mountRoom, run, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let surfaces: StubSurface[];
let scrolled: string[];

const loaded = (focused: RoomState["focused"] = null): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
  focused,
});

const paneOf = (title: string): HTMLElement => screen.getByLabelText(title);
const header = (): string => screen.getByRole("banner").textContent ?? "";

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
  surfaces = [
    stubSurface("brief"),
    stubSurface("diagram"),
    stubSurface("page"),
  ];
  // jsdom lays nothing out and has no scrollIntoView; the room's pulse calls it.
  scrolled = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrolled.push(this.getAttribute("data-surface") ?? "");
  };
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.location.hash = "";
  window.localStorage.clear();
});

describe("Requirement: The focused pane is the one the person is in", () => {
  it("Scenario: Focus follows the person — the header reads the pane's title and every tool stays registered", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    const before = harness.toolNames();
    const changes = harness.changes();
    expect(header()).toContain("no pane focused");

    fireEvent.pointerDown(
      paneOf("Brief").querySelector(".kk-pane-body") as HTMLElement,
    );
    await harness.settle();

    expect(header()).toContain("Brief");
    expect(paneOf("Brief").className).toContain("is-focused");
    expect(paneOf("Diagram").className).not.toContain("is-focused");
    expect(harness.toolNames()).toEqual(before);
    expect(harness.changes()).toBe(changes);
  });

  it("follows the keyboard into a pane", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    fireEvent.focus(
      paneOf("Page").querySelector(".kk-pane-body") as HTMLElement,
    );
    await harness.settle();

    expect(header()).toContain("Page");
  });
});

describe("Requirement: The agent can point at a pane", () => {
  it("Scenario: Pointing before editing — the pane pulses and the result names it", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    const result = await run(() =>
      harness.call("kickoff.focus_pane", { surface: "page" }),
    );
    await harness.settle();

    // The whole answer, not a subset of it: the room says where it pointed and
    // nothing more.
    expect(result).toEqual({ ok: true, surface: "page" });
    expect(paneOf("Page").className).toContain("is-pulsing");
    expect(scrolled).toContain("page");
    expect(header()).toContain("Page");
  });

  it("changes nothing in any pane", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    const before = harness.state();

    await run(() => harness.call("kickoff.focus_pane", { surface: "diagram" }));
    await harness.settle();

    expect(harness.state().revision).toBe(before.revision);
    expect(harness.state().surfaces).toEqual(before.surfaces);
    expect(harness.state().edits).toEqual(before.edits);
  });

  it("marks the pane it pointed at and no other the person then clicks into", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    await run(() => harness.call("kickoff.focus_pane", { surface: "page" }));
    await harness.settle();
    fireEvent.pointerDown(
      paneOf("Brief").querySelector(".kk-pane-body") as HTMLElement,
    );
    await harness.settle();

    expect(paneOf("Brief").className).not.toContain("is-pulsing");
    expect(scrolled).toEqual(["page"]);
  });

  it("answers NOT_FOUND for a pane this room does not have", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    const result = await run(() =>
      harness.call("kickoff.focus_pane", { surface: "plan" }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(harness.state().focused).toBeNull();
  });

  it("turns down a surface that names no pane the room could have", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });

    // NOT_FOUND is the answer for a pane this room does not show; a value the
    // tool's own enum does not list never reaches the room at all.
    const result = await run(() =>
      harness.call("kickoff.focus_pane", { surface: "nope" }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(harness.state().focused).toBeNull();
  });

  it("is a write that asks nobody: no confirmation and no read-only hint", async () => {
    harness = await mountRoom({ surfaces, room: loaded() });
    const listed = harness.fake
      .tools()
      .find((entry) => entry.name === "kickoff.focus_pane");

    expect(listed?.annotations).toMatchObject({ readOnlyHint: false });
  });
});

describe("Requirement: A URL fragment focuses a pane on load", () => {
  it("Scenario: Link from the tracker — /kickoff#page lands on the Page pane", async () => {
    window.location.hash = "#page";
    harness = await mountRoom({ surfaces, room: loaded() });
    await harness.settle();

    expect(header()).toContain("Page");
    expect(paneOf("Page").className).toContain("is-focused");
    expect(scrolled).toContain("page");
  });

  it("Scenario: Unknown fragment — the restored focus is kept and no error is shown", async () => {
    window.location.hash = "#unknown";
    harness = await mountRoom({ surfaces, room: loaded("brief") });
    await harness.settle();

    expect(header()).toContain("Brief");
    expect(harness.state().focused).toBe("brief");
  });

  it("ignores a fragment naming a pane this room does not have", async () => {
    window.location.hash = "#plan";
    harness = await mountRoom({ surfaces, room: loaded("diagram") });
    await harness.settle();

    expect(harness.state().focused).toBe("diagram");
  });

  it("does not take the focus back from the person after the link landed", async () => {
    window.location.hash = "#page";
    harness = await mountRoom({ surfaces, room: loaded() });

    await act(async () => {
      fireEvent.pointerDown(
        paneOf("Brief").querySelector(".kk-pane-body") as HTMLElement,
      );
      await harness.fake.settle();
    });

    expect(harness.state().focused).toBe("brief");
    // The link pointed at the Page pane; the pane the person went to next is
    // theirs, so it neither pulses nor pulls the viewport to itself.
    expect(paneOf("Brief").className).not.toContain("is-pulsing");
    expect(scrolled).toEqual(["page"]);
  });
});
