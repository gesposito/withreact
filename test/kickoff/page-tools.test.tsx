// The Page's five tools, over an in-memory page: what each answers, what it
// refuses, and what it leaves in the room behind it. Puck is not loaded here —
// the adapter is the seam — so a call that arrives before the pane's chunk
// lands is proved as easily as one that lands after.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import { BLOCK_DEFAULTS } from "@/kickoff/surfaces/page/config";
import {
  block,
  fakePage,
  type FakePage,
  type FakePageOptions,
} from "./page-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let page: FakePage;

interface Read {
  title: string;
  blocks: Array<{
    id: string;
    index: number;
    type: string;
    props: Record<string, unknown>;
    by?: string;
  }>;
  blockTypes: Array<{ type: string; props: string[] }>;
  published: { at: number } | null;
}

async function open(options: FakePageOptions = {}): Promise<void> {
  page = fakePage(options);
  harness = await mountSurfaces({
    surfaces: [{ surface: page.surface, handle: page.handle }],
  });
  await act(async () => {
    page.setReady(true);
    await harness.fake.settle();
  });
}

const read = async (): Promise<Read> =>
  (await run(() => harness.call("page.get", {}))) as Read;

const ids = (result: Read): string[] => result.blocks.map((held) => held.id);

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: page.get reads the page", () => {
  it("Scenario: Human reorder visible to the next read — Pricing has the lower index", async () => {
    await open({
      blocks: [block("Features", "Features-1"), block("Pricing", "Pricing-2")],
      seq: 2,
    });
    const before = await read();

    act(() => {
      page.move("Pricing-2", 0);
    });
    const after = await read();

    expect(before.blocks.map((held) => [held.type, held.index])).toEqual([
      ["Features", 0],
      ["Pricing", 1],
    ]);
    expect(after.blocks.find((held) => held.type === "Pricing")?.index).toBe(0);
    expect(after.blocks.find((held) => held.type === "Features")?.index).toBe(
      1,
    );
  });

  it("reports the title, every block with its props and author, the insertable types and the publish", async () => {
    await open({
      title: "Aurora",
      blocks: [block("Hero", "Hero-1", { title: "Ship it" }, "Claude Code")],
      seq: 1,
    });

    const result = await read();

    expect(result.title).toBe("Aurora");
    expect(result.blocks).toEqual([
      {
        id: "Hero-1",
        index: 0,
        type: "Hero",
        props: {
          title: "Ship it",
          description: BLOCK_DEFAULTS.Hero.description,
        },
        by: "Claude Code",
      },
    ]);
    expect(result.blockTypes.map((entry) => entry.type)).toEqual([
      "Hero",
      "Heading",
      "Text",
      "Features",
      "Pricing",
      "CTA",
    ]);
    expect(result.blockTypes[0].props).toEqual(["title", "description"]);
    expect(result.published).toBeNull();
  });

  it("leaves the author off a block the person wrote themselves", async () => {
    await open({ blocks: [block("Text", "Text-1")], seq: 1 });

    const result = await read();

    expect(result.blocks[0].by).toBeUndefined();
    expect(Object.keys(result.blocks[0].props)).toEqual(["text"]);
  });

  it("carries readOnlyHint and untrustedContentHint, and takes no arguments", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "page.get")!;

    expect(entry.annotations).toMatchObject({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    expect(JSON.parse(entry.inputSchema as string)).toMatchObject({
      type: "object",
      properties: {},
    });
  });
});

describe("Requirement: page.insert_block adds a block", () => {
  it("Scenario: Insert pricing — the tier is on the last block, it glows and the result carries its id", async () => {
    await open({ blocks: [block("Hero", "Hero-1")], seq: 1 });

    const result = (await run(() =>
      harness.call("page.insert_block", {
        type: "Pricing",
        props: { tiers: [{ name: "Team", price: "$12" }] },
      }),
    )) as { ok: true; id: string; index: number };
    await harness.settle();
    const scene = await read();

    expect(result).toEqual({ ok: true, id: "Pricing-2", index: 1 });
    expect(ids(scene)).toEqual(["Hero-1", "Pricing-2"]);
    expect(scene.blocks[1].props.tiers).toEqual([
      { name: "Team", price: "$12" },
    ]);
    expect(page.highlighted()).toEqual(["Pricing-2"]);
    expect(harness.touched()?.ids).toEqual(["Pricing-2"]);
    expect(harness.touched()?.tool).toBe("page.insert_block");
  });

  it("merges the props it was given over the type's defaults", async () => {
    await open();

    await run(() =>
      harness.call("page.insert_block", {
        type: "Hero",
        props: { title: "Ship on Thursday" },
      }),
    );
    const scene = await read();

    expect(scene.blocks[0].props).toEqual({
      title: "Ship on Thursday",
      description: BLOCK_DEFAULTS.Hero.description,
    });
  });

  it("keeps the props to the ones the type names, so nothing a type does not carry lands on the page", async () => {
    await open();

    await run(() =>
      harness.call("page.insert_block", {
        type: "Text",
        props: { text: "A line.", zzz: { deep: [1, 2] } },
      }),
    );
    const scene = await read();

    expect(scene.blocks[0].props).toEqual({ text: "A line." });
  });

  it("lands the block where the call asked, and at the end when it asked nowhere", async () => {
    await open({
      blocks: [block("Hero", "Hero-1"), block("CTA", "CTA-2")],
      seq: 2,
    });

    const first = (await run(() =>
      harness.call("page.insert_block", { type: "Text", index: 1 }),
    )) as { index: number };
    const last = (await run(() =>
      harness.call("page.insert_block", { type: "Heading" }),
    )) as { index: number };
    const scene = await read();

    expect(first.index).toBe(1);
    expect(last.index).toBe(3);
    expect(ids(scene)).toEqual(["Hero-1", "Text-3", "CTA-2", "Heading-4"]);
  });

  it("refuses a type the page does not offer, by the schema, and inserts nothing", async () => {
    await open();

    const result = await run(() =>
      harness.call("page.insert_block", { type: "Video" }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(page.blocks()).toHaveLength(0);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("stamps the caller on the block, records the edit and marks itself a write", async () => {
    await open();

    await run(() =>
      harness.call("page.insert_block", {
        type: "Features",
        as: "Claude Code",
      }),
    );
    await harness.settle();
    const scene = await read();

    expect(scene.blocks[0].by).toBe("Claude Code");
    expect(lastEdit(harness.state(), "page")).toMatchObject({
      by: "Claude Code",
      summary: "added a Features block",
    });
    expect(workersOf(harness.state())).toEqual(["Claude Code"]);
    expect(
      harness.fake.tools().find((tool) => tool.name === "page.insert_block")
        ?.annotations,
    ).toMatchObject({
      readOnlyHint: false,
    });
  });

  it("mints past an id the page already holds, so no two blocks answer to one id", async () => {
    await open({
      blocks: [block("Hero", "Hero-1", { title: "the person's hero" })],
      seq: 0,
    });

    const inserted = (await run(() =>
      harness.call("page.insert_block", {
        type: "Hero",
        props: { title: "the agent's hero" },
      }),
    )) as { id: string };
    await run(() =>
      harness.call("page.update_block", {
        id: inserted.id,
        props: { title: "REWRITTEN" },
      }),
    );
    const scene = await read();

    expect(inserted.id).toBe("Hero-2");
    expect(ids(scene)).toEqual(["Hero-1", "Hero-2"]);
    // The id is the key the other four tools take; one rewrite may never hit two blocks.
    expect(scene.blocks.map((held) => held.props.title)).toEqual([
      "the person's hero",
      "REWRITTEN",
    ]);
  });

  it("carries the counter on from the page it opened, so an id is never given twice", async () => {
    await open({
      blocks: [block("Hero", "Hero-1"), block("Text", "Text-2")],
      seq: 2,
    });

    const first = (await run(() =>
      harness.call("page.insert_block", { type: "CTA" }),
    )) as { id: string };
    const second = (await run(() =>
      harness.call("page.insert_block", { type: "CTA" }),
    )) as { id: string };

    expect([first.id, second.id]).toEqual(["CTA-3", "CTA-4"]);
    expect(page.slot().seq).toBe(4);
  });
});

describe("Requirement: page.update_block merges props", () => {
  it("Scenario: Rewrite the hero title — the hero shows it and its other props are unchanged", async () => {
    await open({
      blocks: [
        block("Hero", "Hero-1", {
          title: "Ship it",
          description: "The old line.",
        }),
      ],
      seq: 1,
    });

    const result = await run(() =>
      harness.call("page.update_block", {
        id: "Hero-1",
        props: { title: "Ship on Thursday" },
      }),
    );
    await harness.settle();
    const scene = await read();

    expect(result).toEqual({ ok: true, id: "Hero-1" });
    expect(scene.blocks[0]).toMatchObject({
      id: "Hero-1",
      type: "Hero",
      props: { title: "Ship on Thursday", description: "The old line." },
    });
    expect(page.highlighted()).toEqual(["Hero-1"]);
    expect(lastEdit(harness.state(), "page")?.summary).toBe(
      "rewrote the Hero block",
    );
  });

  it("keeps the author of the block it rewrites", async () => {
    await open({ blocks: [block("Text", "Text-1", {}, "Chrome")], seq: 1 });

    await run(() =>
      harness.call("page.update_block", {
        id: "Text-1",
        props: { text: "Rewritten." },
        as: "Claude Code",
      }),
    );
    const scene = await read();

    expect(scene.blocks[0]).toMatchObject({
      by: "Chrome",
      props: { text: "Rewritten." },
    });
    expect(lastEdit(harness.state(), "page")?.by).toBe("Claude Code");
  });

  it("takes only the props the block's type names, so a caller cannot leave one behind", async () => {
    await open({
      blocks: [block("Hero", "Hero-1", { title: "Ship it" })],
      seq: 1,
    });

    // A merge only ever adds, so a name no type carries could never be taken back out.
    const result = await run(() =>
      harness.call("page.update_block", {
        id: "Hero-1",
        props: { description: "One week.", type: "CTA", zzz: { deep: [1, 2] } },
      }),
    );
    const scene = await read();

    expect(result).toEqual({ ok: true, id: "Hero-1" });
    expect(scene.blocks[0].type).toBe("Hero");
    expect(scene.blocks[0].props).toEqual({
      title: "Ship it",
      description: "One week.",
    });
  });

  it("answers NOT_FOUND for an id the page does not hold, and changes nothing", async () => {
    await open({ blocks: [block("Hero", "Hero-1")], seq: 1 });

    const result = await run(() =>
      harness.call("page.update_block", {
        id: "Hero-9",
        props: { title: "No" },
      }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect((result as { error: { message: string } }).error.message).toContain(
      "Hero-1",
    );
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });
});

describe("Requirement: page.focus_block points at a block", () => {
  it("Scenario: Pointing — the hero is selected and the page reads back the same blocks", async () => {
    await open({
      blocks: [block("Hero", "Hero-1"), block("CTA", "CTA-2")],
      seq: 2,
    });
    const before = await read();

    const result = await run(() =>
      harness.call("page.focus_block", { id: "Hero-1" }),
    );
    const after = await read();

    expect(result).toEqual({ ok: true, id: "Hero-1", index: 0 });
    expect(page.selected()).toBe("Hero-1");
    expect(after.blocks).toEqual(before.blocks);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("points at the block where it is now, after the person moved it", async () => {
    await open({
      blocks: [block("Hero", "Hero-1"), block("CTA", "CTA-2")],
      seq: 2,
    });
    act(() => {
      page.move("Hero-1", 1);
    });

    const result = await run(() =>
      harness.call("page.focus_block", { id: "Hero-1" }),
    );

    expect(result).toEqual({ ok: true, id: "Hero-1", index: 1 });
  });

  it("answers NOT_FOUND for an unknown id, and carries readOnlyHint false because it writes the selection", async () => {
    await open({ blocks: [block("Hero", "Hero-1")], seq: 1 });

    const result = await run(() =>
      harness.call("page.focus_block", { id: "Pricing-4" }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(page.selected()).toBeNull();
    expect(
      harness.fake.tools().find((tool) => tool.name === "page.focus_block")
        ?.annotations,
    ).toMatchObject({
      readOnlyHint: false,
    });
  });
});

describe("Requirement: page.remove_block asks first", () => {
  /** Calls the destructive tool and waits for its dialog, leaving the call pending. */
  async function ask(id: string): Promise<{ settled: Promise<unknown> }> {
    const settled = harness.call("page.remove_block", { id });
    await harness.settle();
    await screen.findByText(/Remove the .* block\?/);
    return { settled };
  }

  it("Scenario: Decline quoted back — the hero stays and the result carries the reason", async () => {
    await open({
      blocks: [block("Hero", "Hero-1", { title: "Ship it" })],
      seq: 1,
    });
    const pending = await ask("Hero-1");

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "keep the hero" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "keep the hero" },
    });
    expect(page.blocks()).toHaveLength(1);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("shows the block's type and its props, and removes it on a confirmation", async () => {
    await open({
      blocks: [
        block("Hero", "Hero-1", { title: "Ship it" }),
        block("CTA", "CTA-2"),
      ],
      seq: 2,
    });
    const pending = await ask("Hero-1");

    expect(screen.getByText("− Hero")).toBeTruthy();
    expect(screen.getByText("− title: Ship it")).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);
    await harness.settle();

    expect(result).toEqual({ ok: true, removed: "Hero-1" });
    expect(page.blocks().map((held) => held.props.id)).toEqual(["CTA-2"]);
    expect(lastEdit(harness.state(), "page")?.summary).toBe(
      "removed the Hero block",
    );
  });

  it("answers an id the page does not hold without asking, and changes nothing", async () => {
    await open({ blocks: [block("Hero", "Hero-1")], seq: 1 });

    const result = await run(() =>
      harness.call("page.remove_block", { id: "Hero-9" }),
    );

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(screen.queryByText(/Remove the/)).toBeNull();
    expect(page.blocks()).toHaveLength(1);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("answers NOT_FOUND when the person removed the block themselves while the question was up", async () => {
    await open({
      blocks: [block("Hero", "Hero-1"), block("CTA", "CTA-2")],
      seq: 2,
    });
    const pending = await ask("Hero-1");

    act(() => {
      page.remove("Hero-1");
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(page.blocks().map((held) => held.props.id)).toEqual(["CTA-2"]);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("is the pane's one consequential tool on a client that carries the hint", async () => {
    page = fakePage();
    harness = await mountSurfaces({
      preset: "chrome153",
      surfaces: [{ surface: page.surface, handle: page.handle }],
    });
    const annotations = (name: string) =>
      harness.fake.tools().find((tool) => tool.name === name)?.annotations;

    expect(annotations("page.remove_block")).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    for (const name of [
      "page.insert_block",
      "page.update_block",
      "page.focus_block",
    ]) {
      expect(annotations(name), name).toMatchObject({
        consequentialHint: false,
      });
    }
  });
});

describe("Requirement: The editor loads lazily in the browser only", () => {
  it("Scenario: Before ready — a mutation answers NOT_READY and a read answers { ready: false }", async () => {
    page = fakePage();
    harness = await mountSurfaces({
      surfaces: [{ surface: page.surface, handle: page.handle }],
    });

    expect(harness.toolNames()).toEqual([
      "page.focus_block",
      "page.get",
      "page.insert_block",
      "page.remove_block",
      "page.update_block",
    ]);
    expect(
      await run(() => harness.call("page.insert_block", { type: "Hero" })),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(
      await run(() =>
        harness.call("page.update_block", { id: "Hero-1", props: {} }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(
      await run(() => harness.call("page.focus_block", { id: "Hero-1" })),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(
      await run(() => harness.call("page.remove_block", { id: "Hero-1" })),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("page.get", {}))).toEqual({
      ready: false,
    });
    expect(harness.state().edits).toHaveLength(0);
  });

  it("costs no tool-set change when the editor reinstalls its adapter", async () => {
    await open({ blocks: [block("Hero", "Hero-1")], seq: 1 });
    const before = harness.changes();

    await act(async () => {
      page.setReady(false);
      page.setReady(true);
      await harness.fake.settle();
    });

    expect(before).toBe(1);
    expect(harness.changes()).toBe(1);
    expect(
      await run(() => harness.call("page.focus_block", { id: "Hero-1" })),
    ).toMatchObject({ ok: true });
  });
});
