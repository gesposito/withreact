"use client";

// The six blocks a page is made of, and the Puck config that draws them. One
// config serves both places a page is seen: the editor's preview inside the
// pane and the published copy at /kickoff/published, so a block an agent inserted
// looks the same in both.
//
// Each block draws itself inside the pane's own wrapper, which carries the
// block's id for the editor to scroll to, the mark a call leaves on what it
// changed, and the chip naming the caller that inserted it.
import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Config, Data } from "@measured/puck";

/** The page as Puck holds it: the root's props and the blocks under it. */
export type PageData = Data;

/** The blocks a page is made of, in the order the editor lists them. */
export const BLOCK_TYPES = [
  "Hero",
  "Heading",
  "Text",
  "Features",
  "Pricing",
  "CTA",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export const isBlockType = (value: unknown): value is BlockType =>
  typeof value === "string" &&
  (BLOCK_TYPES as readonly string[]).includes(value);

/** One row of the Features block. */
export interface FeatureItem {
  title: string;
  text: string;
}

/** One column of the Pricing block. */
export interface PricingTier {
  name: string;
  price: string;
  note: string;
}

/**
 * What each block carries. `by` is the caller that inserted it: an agent stamps
 * itself, the person's own blocks carry nothing, and the field is hidden from
 * the editor's sidebar because it is a record rather than content.
 */
export interface PageBlockProps {
  Hero: { title: string; description: string; by?: string };
  Heading: { text: string; level: number; by?: string };
  Text: { text: string; by?: string };
  Features: { items: FeatureItem[]; by?: string };
  Pricing: { tiers: PricingTier[]; by?: string };
  CTA: { label: string; href: string; note: string; by?: string };
}

/** The title a page starts under, before anyone names it. */
export const DEFAULT_TITLE = "Untitled page";

/** What a block holds when a call names none of its props. */
export const BLOCK_DEFAULTS: { [K in BlockType]: PageBlockProps[K] } = {
  Hero: {
    title: "Ship it this week",
    description: "One page, written while the work is still moving.",
  },
  Heading: { text: "Section", level: 2 },
  Text: { text: "A paragraph about what changes for the reader." },
  Features: {
    items: [
      { title: "Feature", text: "What it does for the reader." },
      { title: "Feature", text: "What it does for the reader." },
    ],
  },
  Pricing: {
    tiers: [
      { name: "Team", price: "$12", note: "per person, per month" },
      { name: "Company", price: "Talk to us", note: "for larger teams" },
    ],
  },
  CTA: { label: "Get started", href: "#", note: "No card needed." },
};

/** The props a caller may set on each block, in the order the editor shows them. */
export const BLOCK_PROPS: Record<BlockType, readonly string[]> = (() => {
  const props = {} as Record<BlockType, readonly string[]>;
  for (const type of BLOCK_TYPES)
    props[type] = Object.keys(BLOCK_DEFAULTS[type]);
  return props;
})();

/** What `page.get` tells a caller it may insert. */
export const blockTypeList = (): Array<{
  type: BlockType;
  props: readonly string[];
}> => BLOCK_TYPES.map((type) => ({ type, props: BLOCK_PROPS[type] }));

// ---- the mark a call leaves on the blocks it changed ------------------------

/** The ids marked right now, read at the moment a block renders. */
export interface MarkStore {
  marked(): readonly string[];
  subscribe(listener: () => void): () => void;
}

/**
 * The pane's marks, reaching the blocks through the tree Puck renders them in.
 * The published copy has no editor and no marks, so it provides none and every
 * block reads as unmarked.
 */
const MarksContext = createContext<MarkStore | null>(null);

export const PageMarksProvider = MarksContext.Provider;

const noMarks = () => () => {};

/** Whether the last call touched this block. */
function useMarked(id: string): boolean {
  const store = useContext(MarksContext);
  const subscribe = useCallback(
    (listener: () => void) =>
      store === null ? noMarks() : store.subscribe(listener),
    [store],
  );
  const read = useCallback(
    () => store !== null && store.marked().includes(id),
    [store, id],
  );
  return useSyncExternalStore(subscribe, read, () => false);
}

interface BlockProps {
  id: string;
  type: BlockType;
  /** The caller that inserted the block, when an agent did. */
  by?: string;
  children: ReactNode;
}

/**
 * One block on the page. The wrapper carries the id `page.focus_block` scrolls
 * to, the mark a call leaves for a moment on what it changed, and the chip that
 * says which caller put the block there.
 */
function Block({ id, type, by, children }: BlockProps) {
  const marked = useMarked(id);
  return (
    <section
      className={`pg-block pg-block-${type.toLowerCase()}`}
      data-block={id}
      data-touched={marked ? "true" : undefined}
    >
      {children}
      {by === undefined || by === "" ? null : (
        <span className="pg-by">{by}</span>
      )}
    </section>
  );
}

/** A heading between h1 and h3, whatever number the field holds. */
const headingLevel = (level: number): "h1" | "h2" | "h3" => {
  const bounded = Math.min(3, Math.max(1, Math.round(Number(level) || 2)));
  return `h${bounded}` as "h1" | "h2" | "h3";
};

/** The rows of a list prop, whatever a call put in it. */
const rows = <T,>(value: readonly T[] | undefined): readonly T[] =>
  Array.isArray(value) ? value : [];

export const PAGE_CONFIG: Config<PageBlockProps, { title: string }> = {
  root: {
    fields: { title: { type: "text", label: "Page title" } },
    defaultProps: { title: DEFAULT_TITLE },
    render: ({ children }) => <div className="pg-page">{children}</div>,
  },
  components: {
    Hero: {
      label: "Hero",
      fields: {
        title: { type: "text", label: "Title" },
        description: { type: "textarea", label: "Description" },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.Hero,
      render: ({ id, by, title, description }) => (
        <Block id={id} type="Hero" by={by}>
          <h1 className="pg-hero-title">{title}</h1>
          <p className="pg-hero-text">{description}</p>
        </Block>
      ),
    },
    Heading: {
      label: "Heading",
      fields: {
        text: { type: "text", label: "Text" },
        level: {
          type: "select",
          label: "Level",
          options: [
            { label: "H1", value: 1 },
            { label: "H2", value: 2 },
            { label: "H3", value: 3 },
          ],
        },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.Heading,
      render: ({ id, by, text, level }) => {
        const Tag = headingLevel(level);
        return (
          <Block id={id} type="Heading" by={by}>
            <Tag className="pg-heading">{text}</Tag>
          </Block>
        );
      },
    },
    Text: {
      label: "Text",
      fields: {
        text: { type: "textarea", label: "Text" },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.Text,
      render: ({ id, by, text }) => (
        <Block id={id} type="Text" by={by}>
          <p className="pg-text">{text}</p>
        </Block>
      ),
    },
    Features: {
      label: "Features",
      fields: {
        items: {
          type: "array",
          label: "Items",
          arrayFields: { title: { type: "text" }, text: { type: "textarea" } },
          defaultItemProps: {
            title: "Feature",
            text: "What it does for the reader.",
          },
          getItemSummary: (item) => item.title,
        },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.Features,
      render: ({ id, by, items }) => (
        <Block id={id} type="Features" by={by}>
          <ul className="pg-features">
            {rows(items).map((item, index) => (
              <li key={index} className="pg-feature">
                <b>{item?.title}</b>
                <span>{item?.text}</span>
              </li>
            ))}
          </ul>
        </Block>
      ),
    },
    Pricing: {
      label: "Pricing",
      fields: {
        tiers: {
          type: "array",
          label: "Tiers",
          arrayFields: {
            name: { type: "text" },
            price: { type: "text" },
            note: { type: "text" },
          },
          defaultItemProps: {
            name: "Team",
            price: "$12",
            note: "per person, per month",
          },
          getItemSummary: (tier) => tier.name,
        },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.Pricing,
      render: ({ id, by, tiers }) => (
        <Block id={id} type="Pricing" by={by}>
          <ul className="pg-tiers">
            {rows(tiers).map((tier, index) => (
              <li key={index} className="pg-tier">
                <b>{tier?.name}</b>
                <span className="pg-price">{tier?.price}</span>
                {tier?.note === undefined ? null : (
                  <span className="pg-note">{tier.note}</span>
                )}
              </li>
            ))}
          </ul>
        </Block>
      ),
    },
    CTA: {
      label: "CTA",
      fields: {
        label: { type: "text", label: "Label" },
        href: { type: "text", label: "Link" },
        note: { type: "text", label: "Note" },
        by: { type: "text", label: "Inserted by", visible: false },
      },
      defaultProps: BLOCK_DEFAULTS.CTA,
      render: ({ id, by, label, href, note }) => (
        <Block id={id} type="CTA" by={by}>
          <a className="pg-cta" href={href}>
            {label}
          </a>
          {note === undefined || note === "" ? null : (
            <span className="pg-note">{note}</span>
          )}
        </Block>
      ),
    },
  },
};
