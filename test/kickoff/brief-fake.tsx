// A brief with no Tiptap behind it: the same adapter contract over a plain
// list of lines, so the pane's tools can be driven without an editor. Positions
// are offsets into that text, exactly as they are positions in the document —
// the tools never look inside one, they only pass back what `blocks()` and
// `selection()` gave them. The fake is also how a call before the editor loaded
// is tested: nothing is installed until `setReady(true)`.
import { SURFACE_TITLE, type SurfaceId } from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import {
  MAX_SUMMARY_HEADINGS,
  wordsIn,
  type BriefAdapter,
  type BriefBlock,
  type BriefDoc,
  type BriefHeading,
  type SignOff,
} from "@/kickoff/surfaces/brief/adapter";
import { BriefTools } from "@/kickoff/surfaces/brief/BriefTools";

/** Every line ends with one, so a block's `end` is where the next block starts. */
const NEWLINE = "\n";

const HEADING_LINE = /^(#{1,3})\s+(.*)$/;
const BULLET_LINE = /^-\s+/;

/** The blocks of an HTML fragment as the lines this editor stores. */
function linesOfHtml(html: string): string[] {
  const container = document.createElement("div");
  container.innerHTML = html;
  const lines: string[] = [];
  for (const child of Array.from(container.children)) {
    const tag = child.tagName.toLowerCase();
    const heading = /^h([1-3])$/.exec(tag);
    if (tag === "ul" || tag === "ol") {
      for (const item of Array.from(child.children))
        lines.push(`- ${item.textContent ?? ""}`);
    } else if (heading) {
      lines.push(
        `${"#".repeat(Number(heading[1]))} ${child.textContent ?? ""}`,
      );
    } else {
      lines.push(child.textContent ?? "");
    }
  }
  return lines.length === 0 ? [container.textContent ?? ""] : lines;
}

export interface FakeBrief {
  /** The surface the harness mounts: the pane's real tools over this editor. */
  surface: Surface;
  handle: SurfaceHandle;
  adapter: BriefAdapter;
  /** Mounts or unmounts the editor, the way a lazily loaded View does. */
  setReady(ready: boolean): void;
  /** What the person has selected, as offsets into the document's text. */
  setSelection(from: number, to: number): void;
  /** Puts the person's signature on the brief, the way the pane's form does. */
  sign(note: string | null): void;
  /** The document as the fake editor holds it. */
  text(): string;
  /** The person typing at the end of the document. */
  type(line: string): void;
}

export interface FakeBriefOptions {
  /** The document the pane starts with, one line per block. */
  content?: string;
  /** What `surface.sample()` puts in the pane. */
  sample?: unknown;
}

export function fakeBrief(options: FakeBriefOptions = {}): FakeBrief {
  const id: SurfaceId = "brief";
  const editor = {
    text: options.content === undefined ? "" : `${options.content}${NEWLINE}`,
    from: 0,
    to: 0,
    signedOff: null as SignOff | null,
  };
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of [...listeners]) listener();
  };

  const blocks = (): BriefBlock[] => {
    const found: BriefBlock[] = [];
    let pos = 0;
    for (const line of editor.text.split(NEWLINE).slice(0, -1)) {
      const heading = HEADING_LINE.exec(line);
      found.push({
        pos,
        end: pos + line.length + NEWLINE.length,
        level: heading === null ? 0 : heading[1].length,
        kind:
          heading !== null
            ? "heading"
            : BULLET_LINE.test(line)
              ? "other"
              : "paragraph",
        text: heading === null ? line.replace(BULLET_LINE, "") : heading[2],
      });
      pos += line.length + NEWLINE.length;
    }
    return found;
  };

  const headings = (): BriefHeading[] =>
    blocks()
      .filter((block) => block.level > 0)
      .map((block) => ({ level: block.level, text: block.text }));

  const words = (): number =>
    wordsIn(
      blocks()
        .map((block) => block.text)
        .join(" "),
    );

  const splice = (from: number, to: number, insert: string) => {
    editor.text = editor.text.slice(0, from) + insert + editor.text.slice(to);
    changed();
  };

  const adapter: BriefAdapter = {
    markdown: () => editor.text.replace(/\n+$/, ""),
    headings,
    blocks,
    words,
    signedOff: () => editor.signedOff,
    selection: () => ({
      from: editor.from,
      to: editor.to,
      text: editor.text.slice(editor.from, editor.to),
    }),
    insertAt(pos, html, keepSelection) {
      const inserted = `${linesOfHtml(html).join(NEWLINE)}${NEWLINE}`;
      splice(pos, pos, inserted);
      if (keepSelection) {
        // What the person had selected moves with the text under it.
        if (editor.from >= pos) editor.from += inserted.length;
        if (editor.to >= pos) editor.to += inserted.length;
        return;
      }
      editor.from = pos + inserted.length;
      editor.to = editor.from;
    },
    replaceRange(from, to, html) {
      const container = document.createElement("div");
      container.innerHTML = html;
      splice(from, to, container.textContent ?? "");
      editor.from = from;
      editor.to = from;
    },
    setBlock(pos, level) {
      const block = blocks().find((entry) => entry.pos === pos);
      if (block === undefined || block.kind === "other") return;
      splice(
        pos,
        block.end,
        `${level === 0 ? "" : `${"#".repeat(level)} `}${block.text}${NEWLINE}`,
      );
    },
    clear() {
      editor.text = "";
      editor.from = 0;
      editor.to = 0;
      changed();
    },
    json: (): BriefDoc => ({ type: "doc", content: [], text: editor.text }),
    load(doc) {
      editor.text =
        typeof (doc as { text?: unknown }).text === "string"
          ? (doc as { text: string }).text
          : "";
      changed();
    },
    onChange(callback) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    dispose: () => {},
    getState: () => ({ doc: adapter.json(), signedOff: editor.signedOff }),
    summary: () => ({
      headings: headings().slice(0, MAX_SUMMARY_HEADINGS),
      words: words(),
      signedOff: editor.signedOff !== null,
    }),
    highlight: () => {},
  };

  const handle = createSurfaceHandle(id);
  let uninstall: (() => void) | null = null;

  const surface: Surface = {
    id,
    title: SURFACE_TITLE[id],
    credit: { pane: SURFACE_TITLE[id], name: "Tiptap", license: "MIT" },
    Tools: BriefTools,
    View: () => null,
    catalog: { entries: [] },
    initial: () => ({ doc: null, signedOff: null }),
    sample: () => options.sample ?? { doc: null, signedOff: null },
  };

  return {
    surface,
    handle,
    adapter,
    setReady(ready) {
      if (ready) {
        uninstall ??= handle.ready(adapter);
        return;
      }
      uninstall?.();
      uninstall = null;
    },
    setSelection(from, to) {
      editor.from = from;
      editor.to = to;
      changed();
    },
    sign(note) {
      editor.signedOff = note === null ? null : { at: Date.now(), note };
      changed();
    },
    text: () => editor.text,
    type(line) {
      splice(editor.text.length, editor.text.length, `${line}${NEWLINE}`);
    },
  };
}
