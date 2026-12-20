// The one tool that works on what the person has chosen. It is offered while
// they hold a selection and taken away when they let go — except on the shim,
// where a tool-set change is scarce and the tool stays, answering NO_SELECTION
// until there is something to rewrite.
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit } from "@/kickoff/lib/room";
import { SELECTION_DEBOUNCE_MS } from "@/kickoff/surfaces/brief/BriefTools";
import { fakeBrief, type FakeBrief } from "./brief-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

const BRIEF = [
  "## Timing",
  "We will try to ship soon.",
  "The rest stays.",
].join("\n");

/** The sentence the person selects, and where it sits in the document. */
const SENTENCE = "We will try to ship soon";

let harness: KickoffHarness;
let brief: FakeBrief;

async function open(
  preset: "chrome152" | "chatgpt" = "chrome152",
): Promise<void> {
  brief = fakeBrief({ content: BRIEF });
  harness = await mountSurfaces({
    preset,
    surfaces: [{ surface: brief.surface, handle: brief.handle }],
  });
  await act(async () => {
    brief.setReady(true);
    await harness.fake.settle();
  });
  await settle();
}

/** Waits for the pane to settle on the selection the person left. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) =>
      setTimeout(resolve, SELECTION_DEBOUNCE_MS + 30),
    );
    await harness.fake.settle();
  });
}

/** The person dragging across `text`, or letting the selection go with `null`. */
async function select(text: string | null): Promise<void> {
  if (text === null) brief.setSelection(0, 0);
  else {
    const from = brief.text().indexOf(text);
    brief.setSelection(from, from + text.length);
  }
  await settle();
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: brief.replace_selection rewrites only what the person selected", () => {
  it("Scenario: Scope follows the selection — the tool is listed while a selection is held and goes when it collapses", async () => {
    await open();
    expect(harness.toolNames()).not.toContain("brief.replace_selection");

    await select(SENTENCE);
    expect(harness.toolNames()).toContain("brief.replace_selection");

    await select(null);
    expect(harness.toolNames()).not.toContain("brief.replace_selection");
  });

  it("Scenario: Rewrite the selection — only that range changes and the result names both texts", async () => {
    await open();
    await select(SENTENCE);

    const result = await run(() =>
      harness.call("brief.replace_selection", {
        text: "we ship on **Thursday**",
      }),
    );
    await harness.settle();

    expect(result).toEqual({
      ok: true,
      replaced: SENTENCE,
      with: "we ship on **Thursday**",
    });
    expect(brief.adapter.markdown()).toBe(
      "## Timing\nwe ship on Thursday.\nThe rest stays.",
    );
    expect(lastEdit(harness.state(), "brief")).toMatchObject({
      by: "Chrome",
      summary: `rewrote "${SENTENCE}"`,
    });
  });

  it("names the machine agent a call speaks for", async () => {
    await open();
    await select(SENTENCE);

    await run(() =>
      harness.call("brief.replace_selection", {
        text: "we ship on Thursday",
        as: "Claude Code",
      }),
    );
    await harness.settle();

    expect(lastEdit(harness.state(), "brief")?.by).toBe("Claude Code");
  });

  it("Scenario: Sticky on the shim — the scope stays after its first enable and the tool answers NO_SELECTION", async () => {
    await open("chatgpt");
    await select(SENTENCE);
    harness.observe();
    const before = harness.changes();

    await select(null);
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
    expect(brief.adapter.markdown()).toBe(BRIEF);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("refuses with NOT_READY while the scope is on but the pane's editor has gone", async () => {
    await open("chatgpt");
    await select(SENTENCE);
    await act(async () => {
      brief.setReady(false);
      await harness.fake.settle();
    });

    expect(harness.toolNames()).toContain("brief.replace_selection");
    expect(
      await run(() =>
        harness.call("brief.replace_selection", { text: "later" }),
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_READY" },
    });
  });
});
