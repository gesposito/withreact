// The Page's adapter: everything the pane's tools do to the page, said in block
// ids and props rather than in Puck. The tools hold the adapter through the
// room's surface handle and never import the editor, so a test can drive them
// over an in-memory page and the editor can change underneath without touching
// a tool.
//
// The live adapter is built in PageView, beside the editor it wraps: it needs
// Puck's own hook, and that bundle may only be pulled into the browser. This
// module keeps the contract and the pure reads over a page.
import type { Data } from "@measured/puck";
import { SNAPSHOT_BOUNDS, type PageSummary } from "@/kickoff/lib/snapshot";
import type { SurfaceAdapter } from "@/kickoff/lib/surface";
import {
  BLOCK_DEFAULTS,
  BLOCK_PROPS,
  DEFAULT_TITLE,
  isBlockType,
  type BlockType,
  type MarkStore,
  type PageData,
} from "./config";

export type { PageSummary };

/** One block as Puck holds it: its type and its props, id included. */
export type PageComponent = Data["content"][number];

/** How many blocks the pane's summary carries; the whole page is in `page.get`. */
export const MAX_SUMMARY_BLOCKS = SNAPSHOT_BOUNDS.blocks;

/** One block as a caller reads it. */
export interface PageBlock {
  id: string;
  index: number;
  type: string;
  /** Everything the block holds but its id and its author. */
  props: Record<string, unknown>;
  /** The caller that inserted it, when an agent did. */
  by?: string;
}

/** The copy the person's Publish left behind. */
export interface PublishedPage {
  at: number;
  data: PageData;
}

/** The pane's slot in the room: the page, the counter its ids are minted from, and what was published. */
export interface PageSlot {
  data: PageData;
  seq: number;
  published: PublishedPage | null;
}

export interface PageAdapter extends SurfaceAdapter {
  /** The page right now, read from the editor at the moment of the call. */
  data(): PageData;
  /** Puts the page the update returns into the editor. */
  setData(update: (previous: PageData) => PageData): void;
  /** The block under `id`, with the index it sits at, or null when the page has none. */
  find(id: string): PageBlock | null;
  /** The next id for a block of `type`, never one the page holds; moves the counter the pane persists. */
  nextId(type: BlockType): string;
  /** The counter block ids are minted from. */
  seq(): number;
  /** Puts the person's selection on the first of these blocks and brings it into view. */
  select(ids: readonly string[]): void;
  /** The published copy, or null while nothing has been published. */
  published(): PublishedPage | null;
  /** The page's title, as the root holds it. */
  title(): string;
  /** Drops the mark timer; the View calls it when its editor goes. */
  dispose(): void;
  getState(): PageSlot;
  summary(): PageSummary;
}

/** A page with nothing on it, under the title a page starts from. */
export const emptyPage = (title: string = DEFAULT_TITLE): PageData => ({
  root: { props: { title } },
  content: [],
  zones: {},
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** A block, whatever the stored value turned out to be. */
const componentOf = (value: unknown): PageComponent | null => {
  if (
    !isRecord(value) ||
    typeof value.type !== "string" ||
    !isRecord(value.props)
  )
    return null;
  if (typeof value.props.id !== "string") return null;
  return value as PageComponent;
};

/** The page a value holds, with anything that is not a block left out. */
export function pageDataOf(value: unknown): PageData {
  if (!isRecord(value)) return emptyPage();
  const root =
    isRecord(value.root) && isRecord(value.root.props)
      ? { props: value.root.props }
      : { props: { title: DEFAULT_TITLE } };
  const content = Array.isArray(value.content)
    ? value.content
        .map(componentOf)
        .filter((block): block is PageComponent => block !== null)
    : [];
  const zones = isRecord(value.zones) ? value.zones : {};
  return { root, content, zones } as PageData;
}

/** The pane's slot as it was stored, whatever the stored value turned out to be. */
export function pageSlotOf(value: unknown): PageSlot {
  if (!isRecord(value)) return { data: emptyPage(), seq: 0, published: null };
  const data = pageDataOf(value.data);
  const stored =
    typeof value.seq === "number" && Number.isFinite(value.seq)
      ? Math.max(0, Math.floor(value.seq))
      : 0;
  // A stored counter behind the page's own ids would mint one a block already
  // carries, so the highest number on the page is the floor the pane opens on.
  const seq = seqFor(data, stored);
  const stamp = value.published;
  const at =
    isRecord(stamp) && typeof stamp.at === "number" && Number.isFinite(stamp.at)
      ? stamp.at
      : 0;
  // A stamp the pane cannot date is no stamp: the route dates the copy it draws
  // from this number, so a publish without a readable time reads as unpublished.
  const published =
    isRecord(stamp) && stamp.data !== undefined && at > 0
      ? { at, data: pageDataOf(stamp.data) }
      : null;
  return { data, seq, published };
}

/** The blocks on the page, in the order they are laid out. */
export const contentOf = (data: PageData): readonly PageComponent[] =>
  Array.isArray(data.content) ? data.content : [];

/** The page's title, as the root holds it. */
export function titleOf(data: PageData): string {
  const root = data.root as { props?: Record<string, unknown> } | undefined;
  const title = root?.props?.title;
  return typeof title === "string" ? title : DEFAULT_TITLE;
}

/** The caller stamped into a block when an agent inserted it. */
export function authorOf(block: PageComponent): string | undefined {
  const by = (block.props as Record<string, unknown>).by;
  return typeof by === "string" && by !== "" ? by : undefined;
}

/** A block's props as a caller reads them: everything but its id and its author. */
export function propsOf(block: PageComponent): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(
    block.props as Record<string, unknown>,
  )) {
    if (name === "id" || name === "by") continue;
    kept[name] = value;
  }
  return kept;
}

/** One block as a caller reads it, at the index it sits at. */
export const describeBlock = (
  block: PageComponent,
  index: number,
): PageBlock => {
  const row: PageBlock = {
    id: String(block.props.id),
    index,
    type: block.type,
    props: propsOf(block),
  };
  const by = authorOf(block);
  if (by !== undefined) row.by = by;
  return row;
};

/** The page as a caller reads it: one row per block, in the order they are laid out. */
export const describeBlocks = (data: PageData): PageBlock[] =>
  contentOf(data).map(describeBlock);

/** The block under `id`, with the index it sits at, or null when the page has none. */
export function findBlock(data: PageData, id: string): PageBlock | null {
  const content = contentOf(data);
  const index = content.findIndex((block) => block.props.id === id);
  return index < 0 ? null : describeBlock(content[index], index);
}

/** The block ids the page holds, so a new block is never given one of them. */
export const takenIds = (data: PageData): string[] =>
  contentOf(data).map((block) => String(block.props.id));

/** The tail a minted id carries: the number in `${type}-${n}`. */
const ID_SUFFIX = /-(\d+)$/;

/** The number a block id ends on, or 0 for an id that ends on none. */
function suffixOf(id: string): number {
  const match = ID_SUFFIX.exec(id);
  if (match === null) return 0;
  const number = Number(match[1]);
  return Number.isSafeInteger(number) ? number : 0;
}

/** The counter a page demands: never behind the highest number the ids on it carry. */
function seqFor(data: PageData, stored: number): number {
  const floor = Number.isFinite(stored) ? Math.max(0, Math.floor(stored)) : 0;
  return takenIds(data).reduce(
    (highest, id) => Math.max(highest, suffixOf(id)),
    floor,
  );
}

/**
 * The id a new block of `type` takes: the next number from the counter, moved
 * past any id the page already holds. The counter alone answers for a page this
 * build wrote; a page whose counter was lost would otherwise mint an id a block
 * already carries, and every tool keyed by id would then answer for both blocks
 * at once — the rewrite hitting two, the removal quoting one and deleting both.
 */
export function mintId(
  type: BlockType,
  data: PageData,
  nextSeq: () => number,
): string {
  const taken = new Set(takenIds(data));
  let id = `${type}-${nextSeq()}`;
  // The counter only ever climbs, so this leaves the taken ids behind for good.
  while (taken.has(id)) id = `${type}-${nextSeq()}`;
  return id;
}

/**
 * What a caller may set on a block of `type`: the props that type names, and
 * nothing else. The id and the author are the pane's, and a name no type carries
 * would ride into the stored page, read back as one of the block's props and
 * never come off again, since these tools only ever merge. A block of a type
 * this build does not offer keeps what it is sent: its names are not ours.
 */
function callerProps(
  type: string,
  props: Record<string, unknown>,
): Record<string, unknown> {
  if (!isBlockType(type)) return props;
  const kept: Record<string, unknown> = {};
  for (const name of BLOCK_PROPS[type])
    if (name in props) kept[name] = props[name];
  return kept;
}

/**
 * A new block of `type`, with `props` merged over the type's defaults. The id
 * and the author are the pane's to set, so a caller's props never reach them.
 */
export function makeBlock(
  type: BlockType,
  id: string,
  props: Record<string, unknown> = {},
  by?: string,
): PageComponent {
  const merged: Record<string, unknown> = {
    ...BLOCK_DEFAULTS[type],
    ...callerProps(type, props),
    id,
  };
  if (by !== undefined && by !== "") merged.by = by;
  return { type, props: merged } as PageComponent;
}

/** The block with `props` merged into it; it keeps its id, its type and its author. */
export function mergeBlock(
  block: PageComponent,
  props: Record<string, unknown>,
): PageComponent {
  const merged: Record<string, unknown> = {
    ...(block.props as Record<string, unknown>),
    ...callerProps(block.type, props),
  };
  merged.id = block.props.id;
  const by = authorOf(block);
  if (by === undefined) delete merged.by;
  else merged.by = by;
  return { ...block, props: merged } as PageComponent;
}

/** The page with `content` in place of the blocks it holds now. */
export const withContent = (
  data: PageData,
  content: readonly PageComponent[],
): PageData => ({ ...data, content: [...content] }) as PageData;

/** The type a caller may insert, or null when the page offers none by that name. */
export const insertableType = (value: unknown): BlockType | null =>
  isBlockType(value) ? value : null;

/** What the pane reports to the room: the title, the blocks on the page and whether it has been published. */
export const summaryOf = (
  data: PageData,
  published: PublishedPage | null,
): PageSummary => ({
  title: titleOf(data),
  blocks: contentOf(data)
    .slice(0, MAX_SUMMARY_BLOCKS)
    .map((block) => ({ id: String(block.props.id), type: block.type })),
  published: published !== null,
});

// ---- what the pane holds beside the page ------------------------------------

/**
 * The counter block ids are minted from and the copy the person published,
 * held outside React. The adapter reads them at the moment of a call rather
 * than at the render that installed it, and the pane's stamp reads the publish
 * back through `useSyncExternalStore`.
 */
export interface PageMetaStore {
  seq(): number;
  /** Moves the counter and answers the number the next block id carries. */
  nextSeq(): number;
  published(): PublishedPage | null;
  publish(data: PageData, at: number): void;
  subscribe(listener: () => void): () => void;
}

export function createPageMetaStore(
  seq = 0,
  published: PublishedPage | null = null,
): PageMetaStore {
  let held = seq;
  let copy = published;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  return {
    seq: () => held,
    nextSeq() {
      held += 1;
      return held;
    },
    published: () => copy,
    publish(data, at) {
      copy = { at, data };
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The marks a call leaves on the blocks it changed, as the blocks read them. */
export interface PageMarkStore extends MarkStore {
  set(ids: readonly string[]): void;
}

export function createPageMarkStore(): PageMarkStore {
  let marks: readonly string[] = [];
  const listeners = new Set<() => void>();
  return {
    marked: () => marks,
    set(ids) {
      marks = [...ids];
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
