// The contract every pane implements: its tools register with the room before
// its editor has loaded, a call that arrives too early is refused typed, a read
// after the editor is ready sees the live document, an edit leaves a mark and a
// record, and the selection scope follows the person's hand.
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import { mountSurfaces, run, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let brief: StubSurface;
let diagram: StubSurface;
let page: StubSurface;

const surfaces = (): readonly StubSurface[] => [brief, diagram, page];

beforeEach(() => {
  window.localStorage.clear();
  brief = stubSurface("brief");
  diagram = stubSurface("diagram");
  page = stubSurface("page");
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

/** Mounts the editors after the tools, the way a lazily loaded View arrives. */
async function ready(...stubs: StubSurface[]): Promise<void> {
  await act(async () => {
    for (const stub of stubs) stub.setReady(true);
    await harness.fake.settle();
  });
}

describe("Requirement: Tools register on room mount in one tool-set change", () => {
  it("Scenario: Chrome sees the whole set at once — every surface tool is listed and each inputSchema parses as JSON", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });

    expect(harness.toolNames()).toEqual([
      "brief.add",
      "brief.clear",
      "brief.get",
      "diagram.add",
      "diagram.clear",
      "diagram.get",
      "page.add",
      "page.clear",
      "page.get",
    ]);
    for (const entry of harness.fake.tools()) {
      expect(typeof entry.inputSchema, entry.name).toBe("string");
      expect(() => JSON.parse(entry.inputSchema as string)).not.toThrow();
    }
  });

  it("costs one tool-set change even while the editors are still loading", async () => {
    harness = await mountSurfaces({ surfaces: surfaces() });
    expect(harness.changes()).toBe(1);

    await ready(brief, diagram, page);

    expect(harness.changes()).toBe(1);
    expect(harness.toolNames()).toContain("brief.add");
  });
});

describe("Requirement: Calls before the View is ready fail typed", () => {
  it("Scenario: Mutation before ready — the result is NOT_READY and the room is unchanged", async () => {
    harness = await mountSurfaces({ surfaces: surfaces() });

    const result = await run(() =>
      harness.call("diagram.add", { text: "a box" }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_READY" } });
    expect(diagram.items()).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("answers a read with { ready: false } in place of content", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });

    expect(await run(() => harness.call("diagram.get", {}))).toEqual({
      ready: false,
    });

    await ready(diagram);

    expect(await run(() => harness.call("diagram.get", {}))).toMatchObject({
      ok: true,
      count: 0,
    });
  });
});

describe("Requirement: Reads reflect the editor at call time", () => {
  it("Scenario: Human edit visible to the next read — a line typed in the pane is in the result", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });
    await ready(brief);

    // The person types in the editor; nothing tells the tool about it.
    act(() => {
      brief.adapter.add("Why now");
    });

    expect(await run(() => harness.call("brief.get", {}))).toMatchObject({
      ok: true,
      items: ["Why now"],
    });
  });
});

describe("Requirement: Agent edits are marked and recorded", () => {
  it("Scenario: Insert leaves a mark and a record — the touched ids and the edit record carry the caller", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });
    await ready(page);

    const result = (await run(() =>
      harness.call("page.add", { text: "a hero" }),
    )) as { id: string };
    await harness.settle();

    expect(page.highlighted()).toEqual([result.id]);
    expect(harness.touched()?.ids).toEqual([result.id]);
    expect(harness.touched()?.tool).toBe("page.add");
    expect(lastEdit(harness.state(), "page")).toMatchObject({
      surface: "page",
      by: "Chrome",
      summary: "added a hero",
    });
    expect(harness.state().revision).toBe(1);
    expect(harness.state().surfaces.page).toEqual({
      items: [{ id: result.id, text: "a hero" }],
    });
  });
});

describe("Requirement: Mutating tools accept a machine actor", () => {
  it("Scenario: Named machine actor — the record's by is the name and the room lists it among its workers", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });
    await ready(diagram);

    await run(() =>
      harness.call("diagram.add", { text: "a box", as: "Claude Code" }),
    );
    await harness.settle();

    expect(lastEdit(harness.state(), "diagram")?.by).toBe("Claude Code");
    expect(workersOf(harness.state())).toEqual(["Claude Code"]);
  });

  it("attributes a call without `as` to the browser's agent", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });
    await ready(diagram);

    await run(() => harness.call("diagram.add", { text: "a box" }));
    await harness.settle();

    expect(workersOf(harness.state())).toEqual(["Chrome"]);
  });
});

describe("Requirement: Annotations state what a tool does", () => {
  it("marks every read tool read-only and untrusted and every mutating tool a write", async () => {
    harness = await mountSurfaces({ surfaces: surfaces() });
    const annotations = (name: string) =>
      harness.fake.tools().find((entry) => entry.name === name)?.annotations;

    expect(annotations("brief.get")).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    expect(annotations("brief.add")).toMatchObject({ readOnlyHint: false });
  });
});

describe("Requirement: A selection scope follows the person's hand", () => {
  it("Scenario: Scope enables on selection — the tool appears while the person holds one and goes when it collapses", async () => {
    harness = await mountSurfaces({ surfaces: surfaces(), views: true });
    await ready(brief);
    expect(harness.toolNames()).not.toContain("brief.replace_selection");

    await act(async () => {
      brief.setSelection(true);
      await harness.fake.settle();
    });
    expect(harness.toolNames()).toContain("brief.replace_selection");

    await act(async () => {
      brief.setSelection(false);
      await harness.fake.settle();
    });
    expect(harness.toolNames()).not.toContain("brief.replace_selection");
  });

  it("Scenario: Sticky on the shim — the scope stays after its first enable and the tool answers NO_SELECTION", async () => {
    harness = await mountSurfaces({
      preset: "chatgpt",
      surfaces: surfaces(),
      views: true,
    });
    await ready(brief);
    harness.observe();
    const before = harness.changes();

    await act(async () => {
      brief.setSelection(true);
      await harness.fake.settle();
    });
    harness.observe();

    await act(async () => {
      brief.setSelection(false);
      await harness.fake.settle();
    });
    harness.observe();

    expect(harness.changes()).toBe(before);
    expect(harness.toolNames()).toContain("brief.replace_selection");
    expect(
      await run(() =>
        harness.call("brief.replace_selection", { text: "later" }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "NO_SELECTION" },
    });
  });
});
