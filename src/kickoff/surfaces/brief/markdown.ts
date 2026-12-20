// The light markdown the Brief speaks: headings 1-3, bullets, one paragraph
// per line, and bold, italic and code inline. Small on purpose — the
// agent-facing contract is "light markdown", not a markdown extension — and
// the same parse feeds both the HTML the editor takes and the document JSON
// the sample launch starts from, so an agent and the sample write the same
// shapes.
import type { JSONContent } from "@tiptap/core";

/** The deepest heading the brief carries; StarterKit is configured for the same three. */
export const MAX_HEADING_LEVEL = 3;

export type InlineMark = "bold" | "italic" | "code";

/** A run of inline text under the marks that cover it. */
export interface InlineToken {
  text: string;
  marks: readonly InlineMark[];
}

/** One top-level block: a heading, a paragraph, or a bullet list with its items. */
export interface MarkdownBlock {
  kind: "heading" | "paragraph" | "bullets";
  /** 1-3 for a heading, 0 for anything else. */
  level: number;
  /** One line for a heading or a paragraph, one per item for a bullet list. */
  lines: readonly string[];
}

const HEADING = new RegExp(`^(#{1,${MAX_HEADING_LEVEL}})\\s+(.*)$`);
const BULLET = /^\s*[-*]\s+(.*)$/;

/**
 * The blocks a piece of markdown holds. A blank line separates blocks, a run of
 * bullet lines is one list, and every other line is its own paragraph: an agent
 * that sends two lines gets two paragraphs, which is what it meant.
 */
export function parseBlocks(markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let bullets: string[] = [];
  const closeList = () => {
    if (bullets.length === 0) return;
    blocks.push({ kind: "bullets", level: 0, lines: bullets });
    bullets = [];
  };

  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const bullet = BULLET.exec(line);
    if (bullet) {
      bullets.push(bullet[1].trim());
      continue;
    }
    closeList();
    if (line.trim() === "") continue;
    const heading = HEADING.exec(line.trim());
    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1].length,
        lines: [heading[2].trim()],
      });
      continue;
    }
    blocks.push({ kind: "paragraph", level: 0, lines: [line.trim()] });
  }
  closeList();
  return blocks;
}

// Code first: what a code span holds is literal, so a `*` inside it is text.
const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|_([^_\n]+)_/g;

/** One line as runs of text with the marks over them; unmatched syntax stays literal. */
export function inlineTokens(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let index = 0;
  INLINE.lastIndex = 0;
  for (
    let match = INLINE.exec(line);
    match !== null;
    match = INLINE.exec(line)
  ) {
    if (match.index > index)
      tokens.push({ text: line.slice(index, match.index), marks: [] });
    const [, code, bold, star, underscore] = match;
    if (code !== undefined) tokens.push({ text: code, marks: ["code"] });
    else if (bold !== undefined) tokens.push({ text: bold, marks: ["bold"] });
    else
      tokens.push({ text: (star ?? underscore) as string, marks: ["italic"] });
    index = match.index + match[0].length;
  }
  if (index < line.length) tokens.push({ text: line.slice(index), marks: [] });
  return tokens;
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (character) => ESCAPES[character]);

const TAG: Record<InlineMark, string> = {
  bold: "strong",
  italic: "em",
  code: "code",
};

/** One line as HTML: the text escaped, each mark as its element. */
export function inlineToHtml(line: string): string {
  return inlineTokens(line)
    .map((token) =>
      token.marks.reduce(
        (html, mark) => `<${TAG[mark]}>${html}</${TAG[mark]}>`,
        escapeHtml(token.text),
      ),
    )
    .join("");
}

const blockToHtml = (block: MarkdownBlock): string => {
  if (block.kind === "heading")
    return `<h${block.level}>${inlineToHtml(block.lines[0])}</h${block.level}>`;
  if (block.kind === "bullets")
    return `<ul>${block.lines.map((line) => `<li><p>${inlineToHtml(line)}</p></li>`).join("")}</ul>`;
  return `<p>${inlineToHtml(block.lines[0])}</p>`;
};

/** What the editor takes, and how many blocks it is: the number a tool reports back. */
export function markdownToHtml(markdown: string): {
  html: string;
  blocks: number;
} {
  const blocks = parseBlocks(markdown);
  return { html: blocks.map(blockToHtml).join(""), blocks: blocks.length };
}

const inlineToDoc = (line: string): JSONContent[] =>
  inlineTokens(line)
    .filter((token) => token.text !== "")
    .map((token) => ({
      type: "text",
      text: token.text,
      ...(token.marks.length > 0
        ? { marks: token.marks.map((mark) => ({ type: mark })) }
        : {}),
    }));

const paragraph = (line: string): JSONContent => {
  const content = inlineToDoc(line);
  return content.length === 0
    ? { type: "paragraph" }
    : { type: "paragraph", content };
};

const blockToDoc = (block: MarkdownBlock): JSONContent => {
  if (block.kind === "heading")
    return {
      type: "heading",
      attrs: { level: block.level },
      content: inlineToDoc(block.lines[0]),
    };
  if (block.kind === "bullets") {
    return {
      type: "bulletList",
      content: block.lines.map((line) => ({
        type: "listItem",
        content: [paragraph(line)],
      })),
    };
  }
  return paragraph(block.lines[0]);
};

/**
 * The same markdown as document JSON. The room builds the sample launch's
 * panes before any editor has loaded, so the brief's starting document is made
 * here rather than through the editor's parser.
 */
export function markdownToDoc(markdown: string): JSONContent {
  const blocks = parseBlocks(markdown);
  return {
    type: "doc",
    content:
      blocks.length === 0 ? [{ type: "paragraph" }] : blocks.map(blockToDoc),
  };
}
