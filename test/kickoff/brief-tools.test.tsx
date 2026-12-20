// The Brief's four always-on tools, over an in-memory document: what each
// answers, what it refuses, and what it leaves in the room behind it. The
// editor is not loaded here — the adapter is the seam — so a call that arrives
// before the pane's chunk lands is proved as easily as one that lands after.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import { fakeBrief, type FakeBrief } from "./brief-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

const BRIEF = [
  "# Aurora launch week",
  "## Goal",
  "Ship the pricing page.",
  "## Audience",
  "## Scope",
  "## Risks",
].join("\n");

let harness: KickoffHarness;
let brief: FakeBrief;

/** The person typing a line directly under a heading of their brief. */
function typeUnder(heading: string, line: string): void {
  const block = brief.adapter.blocks().find((entry) => entry.text === heading)!;
  brief.adapter.insertAt(block.end, `<p>${line}</p>`, true);
}

async function open(content = BRIEF): Promise<void> {
  brief = fakeBrief({ content });
  harness = await mountSurfaces({
    surfaces: [{ surface: brief.surface, handle: brief.handle }],
  });
  await act(async () => {
    brief.setReady(true);
    await harness.fake.settle();
  });
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: brief.get reads the document", () => {
  it("Scenario: Read after a human edit — the markdown carries the line and the headings are listed", async () => {
    await open();
    typeUnder("Audience", "Teams of five");

    const result = (await run(() => harness.call("brief.get", {}))) as {
      markdown: string;
      headings: Array<{ level: number; text: string }>;
      selection: { from: number; to: number; text: string };
      words: number;
      signedOff: null;
    };

    expect(result.markdown).toContain("Teams of five");
    expect(result.headings.map((entry) => entry.text)).toEqual([
      "Aurora launch week",
      "Goal",
      "Audience",
      "Scope",
      "Risks",
    ]);
    expect(result.headings[1]).toEqual({ level: 2, text: "Goal" });
    expect(result.selection).toMatchObject({
      from: expect.any(Number),
      to: expect.any(Number),
    });
    expect(result.words).toBeGreaterThan(0);
    expect(result.signedOff).toBeNull();
  });

  it("reports the sign-off the pane holds", async () => {
    await open();
    brief.sign("Scope agreed with design");

    const result = (await run(() => harness.call("brief.get", {}))) as {
      signedOff: { note: string };
    };

    expect(result.signedOff.note).toBe("Scope agreed with design");
  });

  it("carries readOnlyHint and untrustedContentHint, and takes no arguments", async () => {
    await open();
    const entry = harness.fake
      .tools()
      .find((tool) => tool.name === "brief.get")!;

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

describe("Requirement: brief.insert adds markdown without touching existing text", () => {
  it("Scenario: Insert under a heading — two bullets land under Risks and the person's selection is unchanged", async () => {
    await open();
    brief.setSelection(4, 10);
    const selected = brief.adapter.selection().text;

    const result = await run(() =>
      harness.call("brief.insert", {
        content: "- Pricing page slips\n- Fonts blocked by CSP",
        after_heading: "risks",
      }),
    );
    await harness.settle();

    expect(result).toEqual({ ok: true, blocks: 1, where: 'after "Risks"' });
    expect(brief.text()).toContain(
      "## Risks\n- Pricing page slips\n- Fonts blocked by CSP\n",
    );
    expect(brief.adapter.selection().text).toBe(selected);
    expect(lastEdit(harness.state(), "brief")).toMatchObject({
      by: "Chrome",
      summary: 'added 1 block after "Risks"',
    });
    expect(harness.state().revision).toBe(1);
  });

  it("adds at the end when no heading was named", async () => {
    await open();

    const result = await run(() =>
      harness.call("brief.insert", { content: "## Open questions" }),
    );

    expect(result).toEqual({ ok: true, blocks: 1, where: "at the end" });
    expect(brief.text().trimEnd().endsWith("## Open questions")).toBe(true);
  });

  it("Scenario: Unknown heading — nothing changes and the code is NO_SUCH_HEADING", async () => {
    await open();
    const before = brief.text();

    const result = await run(() =>
      harness.call("brief.insert", {
        content: "- later",
        after_heading: "Budget",
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "NO_SUCH_HEADING" },
    });
    expect(brief.text()).toBe(before);
    expect(harness.state().edits).toHaveLength(0);
    expect(harness.state().revision).toBe(0);
  });

  it("records the machine agent a call names, and marks itself a write", async () => {
    await open();

    await run(() =>
      harness.call("brief.insert", {
        content: "Ship on Thursday.",
        as: "Claude Code",
      }),
    );
    await harness.settle();

    expect(lastEdit(harness.state(), "brief")?.by).toBe("Claude Code");
    expect(workersOf(harness.state())).toEqual(["Claude Code"]);
    expect(
      harness.fake.tools().find((tool) => tool.name === "brief.insert")
        ?.annotations,
    ).toMatchObject({
      readOnlyHint: false,
    });
  });
});

describe("Requirement: brief.set_heading restructures one block", () => {
  it("Scenario: Promote a paragraph — it becomes an H2 and the result names the block", async () => {
    await open(`${BRIEF}\nOpen questions`);

    const result = await run(() =>
      harness.call("brief.set_heading", { match: "Open questions", level: 2 }),
    );
    await harness.settle();

    expect(result).toEqual({ ok: true, block: "Open questions", level: 2 });
    expect(brief.text()).toContain("## Open questions");
    expect(lastEdit(harness.state(), "brief")).toMatchObject({
      summary: 'made "Open questions" an H2',
    });
  });

  it("turns a heading back into a paragraph at level 0", async () => {
    await open();

    const result = await run(() =>
      harness.call("brief.set_heading", { match: "scope", level: 0 }),
    );

    expect(result).toEqual({ ok: true, block: "Scope", level: 0 });
    expect(brief.text()).toContain("\nScope\n");
    expect(brief.text()).not.toContain("## Scope");
  });

  it("answers NO_SUCH_BLOCK and changes nothing when nothing matches", async () => {
    await open();
    const before = brief.text();

    const result = await run(() =>
      harness.call("brief.set_heading", { match: "Budget", level: 2 }),
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "NO_SUCH_BLOCK" },
    });
    expect(brief.text()).toBe(before);
    expect(harness.state().edits).toHaveLength(0);
  });
});

describe("Requirement: brief.clear asks first", () => {
  /** Calls the destructive tool and waits for its dialog, leaving the call pending. */
  async function ask(): Promise<{ settled: Promise<unknown> }> {
    const settled = harness.call("brief.clear", {});
    await harness.settle();
    await screen.findByText("Empty the brief?");
    return { settled };
  }

  it("Scenario: Declined — the document is unchanged and the result carries the reason", async () => {
    await open();
    const before = brief.text();
    const pending = await ask();

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "I'm mid-sentence" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    const result = await act(async () => await pending.settled);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "I'm mid-sentence" },
    });
    expect(brief.text()).toBe(before);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("shows the word count, empties the document on a confirmation and reports what went", async () => {
    await open();
    const words = brief.adapter.words();
    const pending = await ask();

    expect(screen.getByText(`− ${words} words`)).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const result = await act(async () => await pending.settled);
    await harness.settle();

    expect(result).toEqual({ ok: true, removed_words: words });
    expect(brief.adapter.markdown()).toBe("");
    expect(lastEdit(harness.state(), "brief")?.summary).toContain(
      "emptied the brief",
    );
  });

  it("is the pane's one consequential tool on a client that carries the hint", async () => {
    brief = fakeBrief({ content: BRIEF });
    harness = await mountSurfaces({
      preset: "chrome153",
      surfaces: [{ surface: brief.surface, handle: brief.handle }],
    });
    const annotations = (name: string) =>
      harness.fake.tools().find((tool) => tool.name === name)?.annotations;

    expect(annotations("brief.clear")).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
    expect(annotations("brief.insert")).toMatchObject({
      consequentialHint: false,
    });
    expect(annotations("brief.set_heading")).toMatchObject({
      consequentialHint: false,
    });
  });
});

describe("Requirement: The editor loads lazily in the browser only", () => {
  it("Scenario: Before ready — a mutation answers NOT_READY and a read answers { ready: false }", async () => {
    brief = fakeBrief({ content: BRIEF });
    harness = await mountSurfaces({
      surfaces: [{ surface: brief.surface, handle: brief.handle }],
    });

    expect(harness.toolNames()).toEqual([
      "brief.clear",
      "brief.get",
      "brief.insert",
      "brief.set_heading",
    ]);
    expect(
      await run(() => harness.call("brief.insert", { content: "- later" })),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(
      await run(() =>
        harness.call("brief.set_heading", { match: "Goal", level: 1 }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("brief.clear", {}))).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
    expect(await run(() => harness.call("brief.get", {}))).toEqual({
      ready: false,
    });
    expect(harness.state().edits).toHaveLength(0);
  });
});
