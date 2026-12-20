// A page with no Puck behind it: the same adapter contract over a plain Data
// object, so the pane's tools can be driven without an editor. The fake keeps
// the parts the tools read back — the blocks in order, the counter their ids
// come from, the selection, the marks and the published copy — and nothing
// more. It is also how a call before the editor loaded is tested: nothing is
// installed until `setReady(true)`.
import { SURFACE_TITLE, type SurfaceId } from "@/kickoff/lib/room";
import {
  createSurfaceHandle,
  type Surface,
  type SurfaceHandle,
} from "@/kickoff/lib/surface";
import { PageTools } from "@/kickoff/surfaces/page/PageTools";
import type { BlockType, PageData } from "@/kickoff/surfaces/page/config";
import {
  contentOf,
  createPageMarkStore,
  createPageMetaStore,
  emptyPage,
  findBlock,
  makeBlock,
  mintId,
  summaryOf,
  titleOf,
  withContent,
  type PageAdapter,
  type PageComponent,
  type PageSlot,
  type PublishedPage,
} from "@/kickoff/surfaces/page/adapter";

export type { PageComponent };

/** A block on the page, the way a stored page holds one. */
export const block = (
  type: BlockType,
  id: string,
  props: Record<string, unknown> = {},
  by?: string,
): PageComponent => makeBlock(type, id, props, by);

/** A page holding these blocks, the way a reload finds one in storage. */
export const pageOf = (
  blocks: readonly PageComponent[],
  title?: string,
): PageData => withContent(emptyPage(title), blocks);

export interface FakePage {
  /** The surface the harness mounts: the pane's real tools over this page. */
  surface: Surface;
  handle: SurfaceHandle;
  adapter: PageAdapter;
  /** Mounts or unmounts the editor, the way a lazily loaded View does. */
  setReady(ready: boolean): void;
  data(): PageData;
  blocks(): readonly PageComponent[];
  /** Opens the pane on a page, the way the editor opens on the room's stored slot. */
  load(data: PageData): void;
  /** The person dragging a block to another place on the page. */
  move(id: string, to: number): void;
  /** The person deleting a block themselves. */
  remove(id: string): void;
  /** The person's Publish press. */
  publish(at?: number): PublishedPage;
  /** The block the editor has selected, or null while it has none. */
  selected(): string | null;
  /** The ids the last call marked. */
  highlighted(): readonly string[];
  /** The slot the pane would put in the room. */
  slot(): PageSlot;
}

export interface FakePageOptions {
  /** The blocks the page starts with. */
  blocks?: readonly PageComponent[];
  /** The page's title. */
  title?: string;
  /** The counter the pane's ids carry on from. */
  seq?: number;
  published?: PublishedPage | null;
  /** What `surface.sample()` puts in the pane. */
  sample?: unknown;
}

export function fakePage(options: FakePageOptions = {}): FakePage {
  const id: SurfaceId = "page";
  let data: PageData = withContent(
    emptyPage(options.title),
    options.blocks ?? [],
  );
  const meta = createPageMetaStore(options.seq ?? 0, options.published ?? null);
  const marks = createPageMarkStore();
  let selected: string | null = null;

  const adapter: PageAdapter = {
    data: () => data,
    setData(update) {
      data = update(data);
    },
    find: (blockId) => findBlock(data, blockId),
    nextId: (type) => mintId(type, data, meta.nextSeq),
    seq: () => meta.seq(),
    published: () => meta.published(),
    title: () => titleOf(data),
    select(ids) {
      selected = ids[0] ?? null;
    },
    highlight(ids) {
      marks.set(ids);
    },
    dispose: () => {},
    getState: (): PageSlot => ({
      data,
      seq: meta.seq(),
      published: meta.published(),
    }),
    summary: () => summaryOf(data, meta.published()),
  };

  const handle = createSurfaceHandle(id);
  let uninstall: (() => void) | null = null;

  const surface: Surface = {
    id,
    title: SURFACE_TITLE[id],
    credit: { pane: SURFACE_TITLE[id], name: "Puck", license: "MIT" },
    Tools: PageTools,
    View: () => null,
    catalog: { entries: [] },
    initial: (): PageSlot => ({ data: emptyPage(), seq: 0, published: null }),
    sample: () =>
      options.sample ?? { data: emptyPage(), seq: 0, published: null },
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
    data: () => data,
    blocks: () => contentOf(data),
    load(next) {
      data = next;
    },
    move(target, to) {
      const content = [...contentOf(data)];
      const from = content.findIndex((held) => held.props.id === target);
      if (from < 0) return;
      const [held] = content.splice(from, 1);
      content.splice(Math.min(Math.max(0, to), content.length), 0, held);
      data = withContent(data, content);
    },
    remove(target) {
      data = withContent(
        data,
        contentOf(data).filter((held) => held.props.id !== target),
      );
    },
    publish(at = Date.now()) {
      meta.publish(data, at);
      return meta.published()!;
    },
    selected: () => selected,
    highlighted: () => marks.marked(),
    slot: () => adapter.getState(),
  };
}
