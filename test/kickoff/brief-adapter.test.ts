// The seam between the Brief's tools and Tiptap, over a real editor mounted in
// jsdom: what the adapter reads is what the document holds, and what it writes
// lands where it was asked to, in positions the tools never have to understand.
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { act, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { createSurfaceHandle } from "@/kickoff/lib/surface";
import { RoomStoreProvider } from "@/kickoff/lib/store";
import BriefView from "@/kickoff/surfaces/brief/BriefView";
import {
  createBriefAdapter,
  MAX_SUMMARY_HEADINGS,
  wordsIn,
  type BriefAdapter,
  type BriefSlot,
  type SignOff,
} from "@/kickoff/surfaces/brief/adapter";
import {
  markdownToDoc,
  markdownToHtml,
} from "@/kickoff/surfaces/brief/markdown";
import { AgentMark } from "@/kickoff/surfaces/brief/mark";

const SAMPLE = [
  "# Aurora",
  "",
  "## Goal",
  "Ship the pricing page.",
  "",
  "## Risks",
  "- Fonts blocked by CSP",
].join("\n");

let editor: Editor | null = null;
let signed: SignOff | null = null;

/** A brief in a mounted editor, with the adapter the pane installs over it. */
function open(markdown = SAMPLE): BriefAdapter {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      AgentMark,
    ],
    content: markdownToDoc(markdown),
  });
  return createBriefAdapter(editor, { signedOff: () => signed });
}

afterEach(() => {
  editor?.destroy();
  editor = null;
  signed = null;
  document.body.innerHTML = "";
});

describe("Requirement: brief.get reads the document", () => {
  it("reads the live document as markdown, headings, words and a selection", () => {
    const adapter = open();

    expect(adapter.markdown()).toContain("Ship the pricing page.");
    expect(adapter.headings()).toEqual([
      { level: 1, text: "Aurora" },
      { level: 2, text: "Goal" },
      { level: 2, text: "Risks" },
    ]);
    expect(adapter.words()).toBe(
      wordsIn("Aurora Goal Ship the pricing page. Risks Fonts blocked by CSP"),
    );
    expect(adapter.selection()).toMatchObject({
      from: expect.any(Number),
      to: expect.any(Number),
      text: "",
    });
    expect(adapter.summary()).toMatchObject({
      words: adapter.words(),
      signedOff: false,
    });
  });

  it("reads what the person just typed, with no save step in between", () => {
    const adapter = open("Goal");
    editor!.commands.insertContentAt(
      editor!.state.doc.content.size,
      "<p>Teams of five</p>",
    );

    expect(adapter.markdown()).toContain("Teams of five");
  });

  it("carries the sign-off the pane holds", () => {
    const adapter = open();
    signed = { at: 1, note: "Scope agreed with design" };

    expect(adapter.signedOff()).toEqual({
      at: 1,
      note: "Scope agreed with design",
    });
    expect(adapter.summary().signedOff).toBe(true);
  });
});

describe("Requirement: brief.insert adds markdown without touching existing text", () => {
  it("puts the blocks under a heading and leaves the person's selection where it was", () => {
    const adapter = open();
    const risks = adapter.blocks().find((block) => block.text === "Risks")!;
    editor!.commands.setTextSelection({ from: 3, to: 7 });
    const before = adapter.selection();

    const { html, blocks } = markdownToHtml(
      "- Pricing page slips\n- Fonts blocked by CSP",
    );
    adapter.insertAt(risks.end, html, true);

    expect(blocks).toBe(1);
    expect(adapter.markdown()).toContain("- Pricing page slips");
    expect(adapter.selection().text).toBe(before.text);
    const texts = adapter.blocks().map((block) => block.text);
    expect(texts.indexOf("Pricing page slipsFonts blocked by CSP")).toBe(
      texts.indexOf("Risks") + 1,
    );
  });

  it("puts the blocks at the end when no heading was named", () => {
    const adapter = open();

    adapter.insertAt(
      editor!.state.doc.content.size,
      markdownToHtml("## Open questions").html,
      true,
    );

    expect(adapter.headings().at(-1)).toEqual({
      level: 2,
      text: "Open questions",
    });
  });
});

describe("Requirement: brief.replace_selection rewrites only what the person selected", () => {
  it("replaces exactly the range and leaves the rest of the document as it was", () => {
    const adapter = open("We will try to ship soon.\n\nThe rest stays.");
    const paragraph = adapter.blocks()[0];
    const from = paragraph.pos + 1;
    const to = from + "We will try to ship soon".length;
    editor!.commands.setTextSelection({ from, to });
    expect(adapter.selection().text).toBe("We will try to ship soon");

    adapter.replaceRange(from, to, "We ship on <strong>Thursday</strong>");

    expect(adapter.markdown()).toBe(
      "We ship on **Thursday**.\n\nThe rest stays.",
    );
  });
});

describe("Requirement: brief.set_heading restructures one block", () => {
  it("promotes a paragraph and demotes a heading back", () => {
    const adapter = open("Open questions\n\n## Risks");
    const paragraph = adapter
      .blocks()
      .find((block) => block.text === "Open questions")!;

    adapter.setBlock(paragraph.pos, 2);
    expect(adapter.headings()).toContainEqual({
      level: 2,
      text: "Open questions",
    });

    const risks = adapter.blocks().find((block) => block.text === "Risks")!;
    adapter.setBlock(risks.pos, 0);
    expect(adapter.headings()).toEqual([{ level: 2, text: "Open questions" }]);
  });
});

describe("Requirement: brief.clear asks first", () => {
  it("empties the document", () => {
    const adapter = open();

    adapter.clear();

    expect(adapter.markdown()).toBe("");
    expect(adapter.headings()).toEqual([]);
    expect(adapter.words()).toBe(0);
  });
});

describe("Requirement: The brief summarises itself for the room", () => {
  it("reports its headings, its words and its sign-off, and carries no more headings than the room's bound", () => {
    const sections = Array.from(
      { length: MAX_SUMMARY_HEADINGS + 5 },
      (_, index) => `## Section ${index + 1}`,
    );
    const adapter = open(sections.join("\n"));

    expect(adapter.headings()).toHaveLength(sections.length);
    const summary = adapter.summary();
    expect(summary.headings).toHaveLength(MAX_SUMMARY_HEADINGS);
    expect(summary.headings[0]).toEqual({ level: 2, text: "Section 1" });
    expect(summary.words).toBe(adapter.words());
    expect(summary.signedOff).toBe(false);
  });
});

describe("Requirement: The brief persists and restores", () => {
  it("round trips its document through JSON", () => {
    const adapter = open();
    const slot = adapter.getState() as BriefSlot;
    const markdown = adapter.markdown();
    adapter.clear();
    expect(adapter.markdown()).toBe("");

    adapter.load(slot.doc!);

    expect(adapter.markdown()).toBe(markdown);
    expect(slot.signedOff).toBeNull();

    // The slot the pane stores is the one it loads back: a document that has
    // been through the editor once comes out of the next load unchanged.
    const settled = adapter.json();
    adapter.clear();
    adapter.load(settled);
    expect(adapter.json()).toEqual(settled);
  });
});

describe("Requirement: The editor loads lazily in the browser only", () => {
  it("installs the adapter on the pane's handle when the View mounts, and takes it off again", async () => {
    const handle = createSurfaceHandle("brief");
    expect(handle.isReady()).toBe(false);
    expect(handle.summary()).toEqual({ ready: false });

    const view = render(
      createElement(
        RoomStoreProvider,
        null,
        createElement(BriefView, { handle }),
      ),
    );
    await act(async () => {});

    expect(handle.isReady()).toBe(true);
    expect(handle.summary()).toMatchObject({
      headings: [],
      words: 0,
      signedOff: false,
    });

    view.unmount();
    expect(handle.isReady()).toBe(false);
  });
});
