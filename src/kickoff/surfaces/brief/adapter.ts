// The Brief's adapter: everything the pane's tools do to the document, said in
// positions and HTML rather than in Tiptap. The tools hold the adapter through
// the room's surface handle and never import the editor, so a test can drive
// them over an in-memory document and the editor can change underneath without
// touching a tool.
import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { BriefSummary } from "@/kickoff/lib/snapshot";
import { HIGHLIGHT_MS, type SurfaceAdapter } from "@/kickoff/lib/surface";
import { agentMarkKey } from "./mark";

/** The document as the editor serialises it; what `surfaces.brief.doc` holds. */
export type BriefDoc = JSONContent;

/** The person's signature on the brief: when they pressed Sign off, and what they wrote with it. */
export interface SignOff {
  at: number;
  note: string;
}

/** The pane's slot in the room. */
export interface BriefSlot {
  doc: BriefDoc | null;
  signedOff: SignOff | null;
}

export interface BriefHeading {
  /** 1-3. */
  level: number;
  text: string;
}

/** A top-level block, with the positions the editing methods take. */
export interface BriefBlock {
  pos: number;
  end: number;
  /** 1-3 for a heading, 0 for a paragraph or any other block. */
  level: number;
  /** `other` is a block a heading cannot be made of — a list, a rule, a code block. */
  kind: "heading" | "paragraph" | "other";
  text: string;
}

export interface BriefSelection {
  from: number;
  to: number;
  text: string;
}

export type { BriefSummary };

/** How many headings the pane's summary carries; the whole list is in `brief.get`. */
export const MAX_SUMMARY_HEADINGS = 40;

export interface BriefAdapter extends SurfaceAdapter {
  /** The whole document as light markdown. */
  markdown(): string;
  headings(): BriefHeading[];
  /** Every top-level block, in document order, with the positions `insertAt` and `setBlock` take. */
  blocks(): BriefBlock[];
  selection(): BriefSelection;
  words(): number;
  signedOff(): SignOff | null;
  /** Puts `html` at `pos`; with `keepSelection` the person's caret stays where it was. */
  insertAt(pos: number, html: string, keepSelection: boolean): void;
  replaceRange(from: number, to: number, html: string): void;
  /** Turns the block at `pos` into a heading of `level`, or into a paragraph at 0. */
  setBlock(pos: number, level: number): void;
  clear(): void;
  json(): BriefDoc;
  load(doc: BriefDoc): void;
  /** Calls back on every change to the document or the selection; returns the detach. */
  onChange(callback: () => void): () => void;
  /** Drops the mark timer; the View calls it when its editor goes. */
  dispose(): void;
  summary(): BriefSummary;
}

/** The pane's slot as it was stored, whatever the stored value turned out to be. */
export function briefSlotOf(value: unknown): BriefSlot {
  if (value === null || typeof value !== "object")
    return { doc: null, signedOff: null };
  const slot = value as { doc?: unknown; signedOff?: unknown };
  const doc =
    slot.doc !== null && typeof slot.doc === "object"
      ? (slot.doc as BriefDoc)
      : null;
  const stamp = slot.signedOff;
  const signedOff =
    stamp !== null &&
    typeof stamp === "object" &&
    typeof (stamp as SignOff).note === "string"
      ? {
          at: Number((stamp as SignOff).at) || 0,
          note: (stamp as SignOff).note,
        }
      : null;
  return { doc, signedOff };
}

/**
 * The pane's sign-off, held outside React. The adapter reads it at the moment
 * of a call rather than at the render that installed it, and the pane's stamp
 * reads it back through `useSyncExternalStore`.
 */
export interface SignOffStore {
  get(): SignOff | null;
  set(value: SignOff | null): void;
  subscribe(listener: () => void): () => void;
}

export function createSignOffStore(): SignOffStore {
  let held: SignOff | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => held,
    set(value) {
      if (held === value) return;
      held = value;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Words in a piece of text, the way a writer counts them. */
export const wordsIn = (text: string): number =>
  text.split(/\s+/).filter((word) => word !== "").length;

const MARKED: Record<string, string> = { code: "`", bold: "**", italic: "*" };

/** One text block as markdown: its text with the marks that cover each run. */
function inlineMarkdown(node: ProseMirrorNode): string {
  let out = "";
  node.forEach((child) => {
    if (child.type.name === "hardBreak") {
      out += "\n";
      return;
    }
    if (!child.isText) {
      out += child.textContent;
      return;
    }
    let text = child.text ?? "";
    // Innermost first, so `**bold `code`**` comes back the way it was written.
    for (const mark of ["code", "bold", "italic"]) {
      if (child.marks.some((applied) => applied.type.name === mark))
        text = `${MARKED[mark]}${text}${MARKED[mark]}`;
    }
    out += text;
  });
  return out;
}

/** Each child of a node, as a list. */
function childrenOf(node: ProseMirrorNode): ProseMirrorNode[] {
  const children: ProseMirrorNode[] = [];
  node.forEach((child) => children.push(child));
  return children;
}

function blockMarkdown(node: ProseMirrorNode): string {
  switch (node.type.name) {
    case "heading":
      return `${"#".repeat(Number(node.attrs.level) || 1)} ${inlineMarkdown(node)}`;
    case "bulletList":
      return childrenOf(node)
        .map((item) => `- ${item.textContent}`)
        .join("\n");
    case "orderedList":
      return childrenOf(node)
        .map((item, index) => `${index + 1}. ${item.textContent}`)
        .join("\n");
    case "codeBlock":
      return `\`\`\`\n${node.textContent}\n\`\`\``;
    case "blockquote":
      return childrenOf(node)
        .map((child) => `> ${child.textContent}`)
        .join("\n");
    case "horizontalRule":
      return "---";
    default:
      return inlineMarkdown(node);
  }
}

export interface BriefAdapterOptions {
  /** The sign-off the pane holds, read at the moment of the call. */
  signedOff: () => SignOff | null;
  /** How long the mark stays on the text a call changed. */
  markMs?: number;
}

/**
 * The adapter over a live Tiptap editor. Every method reads or writes the
 * editor at the moment it is called, so a person's keystroke is in the next
 * read without a save step, and a tool's write lands in the document the
 * person is looking at.
 */
export function createBriefAdapter(
  editor: Editor,
  options: BriefAdapterOptions,
): BriefAdapter {
  const { signedOff, markMs = HIGHLIGHT_MS } = options;
  let timer: ReturnType<typeof setTimeout> | null = null;

  /** Paints the range a call changed, and takes it off again a moment later. */
  const mark = (from: number, to: number) => {
    if (editor.isDestroyed || to <= from) return;
    editor.view.dispatch(editor.state.tr.setMeta(agentMarkKey, { from, to }));
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (editor.isDestroyed) return;
      editor.view.dispatch(editor.state.tr.setMeta(agentMarkKey, "clear"));
    }, markMs);
  };

  const size = () => editor.state.doc.content.size;

  const blocks = (): BriefBlock[] => {
    const found: BriefBlock[] = [];
    editor.state.doc.forEach((node, offset) => {
      const heading = node.type.name === "heading";
      found.push({
        pos: offset,
        end: offset + node.nodeSize,
        level: heading ? Number(node.attrs.level) || 1 : 0,
        kind: heading
          ? "heading"
          : node.type.name === "paragraph"
            ? "paragraph"
            : "other",
        text: node.textContent,
      });
    });
    return found;
  };

  const headings = (): BriefHeading[] =>
    blocks()
      .filter((block) => block.level > 0)
      .map((block) => ({ level: block.level, text: block.text }));

  // Blocks separated by one blank line, with the empty paragraphs the editor
  // keeps at the ends of a document collapsed away: the same document always
  // reads back the same markdown, whether it was typed or loaded.
  const markdown = (): string =>
    childrenOf(editor.state.doc)
      .map(blockMarkdown)
      .join("\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  const words = (): number =>
    wordsIn(editor.state.doc.textBetween(0, size(), " ", " "));

  const json = (): BriefDoc => editor.getJSON();

  return {
    markdown,
    headings,
    blocks,
    words,
    signedOff,
    json,
    selection: () => {
      const { from, to } = editor.state.selection;
      return {
        from,
        to,
        text: editor.state.doc.textBetween(from, to, " ", " "),
      };
    },
    insertAt(pos, html, keepSelection) {
      const before = size();
      editor.commands.insertContentAt(pos, html, {
        updateSelection: !keepSelection,
      });
      mark(pos, pos + (size() - before));
    },
    replaceRange(from, to, html) {
      const before = size();
      editor.commands.insertContentAt({ from, to }, html);
      mark(from, from + (size() - before) + (to - from));
    },
    setBlock(pos, level) {
      const node = editor.state.doc.nodeAt(pos);
      // Only a block of text becomes a heading; a list or a rule has no text of
      // its own to carry one, and the tools never offer them.
      if (node === null || !node.isTextblock) return;
      const type =
        level === 0
          ? editor.state.schema.nodes.paragraph
          : editor.state.schema.nodes.heading;
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(
          pos,
          type,
          level === 0 ? null : { level },
        ),
      );
      mark(pos, pos + node.nodeSize);
    },
    clear() {
      editor.commands.clearContent(true);
    },
    load(doc) {
      editor.commands.setContent(doc, { emitUpdate: false });
    },
    onChange(callback) {
      editor.on("update", callback);
      editor.on("selectionUpdate", callback);
      return () => {
        editor.off("update", callback);
        editor.off("selectionUpdate", callback);
      };
    },
    dispose() {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
    },
    getState: (): BriefSlot => ({ doc: json(), signedOff: signedOff() }),
    summary: (): BriefSummary => ({
      headings: headings().slice(0, MAX_SUMMARY_HEADINGS),
      words: words(),
      signedOff: signedOff() !== null,
    }),
    // A brief has no addressable element ids: a call marks the range it changed
    // as it changes it, so there is nothing left to mark afterwards.
    highlight: () => {},
  };
}
