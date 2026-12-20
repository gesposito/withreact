// The six blocks a page is made of: the types the editor offers, the props each
// one carries, and what a block holds before anyone writes in it. The list a
// caller reads in `page.get` and the fields the person edits come from this one
// config, so a block can never offer a prop the editor cannot show.
import { describe, expect, it } from "vitest";
import {
  BLOCK_DEFAULTS,
  BLOCK_PROPS,
  BLOCK_TYPES,
  blockTypeList,
  DEFAULT_TITLE,
  isBlockType,
  PAGE_CONFIG,
  type BlockType,
} from "@/kickoff/surfaces/page/config";

/** One block's config, read without the config's own per-type prop types. */
const componentOf = (type: BlockType) =>
  PAGE_CONFIG.components[type] as {
    label?: string;
    fields?: Record<string, { visible?: boolean }>;
    defaultProps?: Record<string, unknown>;
  };

describe("Requirement: Six block types", () => {
  it("Scenario: Types listed — the six types are named with their prop names", () => {
    expect(blockTypeList()).toEqual([
      { type: "Hero", props: ["title", "description"] },
      { type: "Heading", props: ["text", "level"] },
      { type: "Text", props: ["text"] },
      { type: "Features", props: ["items"] },
      { type: "Pricing", props: ["tiers"] },
      { type: "CTA", props: ["label", "href", "note"] },
    ]);
    expect(BLOCK_TYPES).toHaveLength(6);
  });

  it("gives every type a default for every prop it names", () => {
    for (const type of BLOCK_TYPES) {
      const defaults = BLOCK_DEFAULTS[type] as Record<string, unknown>;
      expect(Object.keys(defaults), type).toEqual([...BLOCK_PROPS[type]]);
      for (const prop of BLOCK_PROPS[type])
        expect(defaults[prop], `${type}.${prop}`).toBeDefined();
      expect(componentOf(type).defaultProps, type).toBe(defaults);
    }
  });

  it("offers every type in the editor, with a field the person edits each prop in", () => {
    for (const type of BLOCK_TYPES) {
      const component = componentOf(type);
      expect(component.label, type).toBe(type);
      for (const prop of BLOCK_PROPS[type]) {
        expect(
          Object.keys(component.fields ?? {}),
          `${type}.${prop}`,
        ).toContain(prop);
      }
    }
  });

  it("keeps the author out of the props a caller names and out of the editor's fields", () => {
    for (const type of BLOCK_TYPES) {
      expect(BLOCK_PROPS[type], type).not.toContain("by");
      expect(componentOf(type).fields?.by, type).toMatchObject({
        visible: false,
      });
    }
  });

  it("names the rows the two list blocks are made of", () => {
    expect(BLOCK_DEFAULTS.Features.items.length).toBeGreaterThan(0);
    expect(Object.keys(BLOCK_DEFAULTS.Features.items[0])).toEqual([
      "title",
      "text",
    ]);
    expect(BLOCK_DEFAULTS.Pricing.tiers.length).toBeGreaterThan(0);
    expect(Object.keys(BLOCK_DEFAULTS.Pricing.tiers[0])).toEqual([
      "name",
      "price",
      "note",
    ]);
  });

  it("offers a heading no deeper than the three levels the page draws", () => {
    const levels = componentOf("Heading").fields?.level as
      { options?: Array<{ value: number }> } | undefined;
    expect(levels?.options?.map((option) => option.value)).toEqual([1, 2, 3]);
    expect(BLOCK_DEFAULTS.Heading.level).toBe(2);
  });

  it("starts a page under a title of its own", () => {
    expect(PAGE_CONFIG.root?.defaultProps).toEqual({ title: DEFAULT_TITLE });
    expect(PAGE_CONFIG.root?.fields?.title).toMatchObject({ type: "text" });
  });

  it("answers only to the type names it offers", () => {
    for (const type of BLOCK_TYPES) expect(isBlockType(type)).toBe(true);
    expect(isBlockType("Video")).toBe(false);
    expect(isBlockType("hero")).toBe(false);
    expect(isBlockType(2)).toBe(false);
  });
});
