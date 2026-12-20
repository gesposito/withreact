"use client";

// The Brief as the room mounts it: tools that register with the room, an
// editor that arrives as its own chunk once the browser has painted, the rows
// the panel draws for the pane, and the document the sample launch starts from.
import dynamic from "next/dynamic";
import { SURFACE_TITLE } from "@/kickoff/lib/room";
import type { Surface } from "@/kickoff/lib/surface";
import type { BriefSlot } from "./adapter";
import { BriefTools } from "./BriefTools";
import { markdownToDoc } from "./markdown";

// The Tiptap bundle is never part of the room's first load and never renders on
// the server; the pane holds its place with the room's skeleton until it lands.
const BriefView = dynamic(() => import("./BriefView"), { ssr: false });

/**
 * What the sample launch puts in this pane: the four sections a kickoff starts
 * from. The launch has its name in the room's header, so the brief opens on its
 * first section rather than on a title.
 */
export const SAMPLE_BRIEF = [
  "## Goal",
  "Ship the new pricing page and the story behind it in one week.",
  "",
  "## Audience",
  "Teams of five to fifty who already pay us for something else.",
  "",
  "## Scope",
  "- The pricing page itself",
  "- One launch post",
  "- A walkthrough for support",
  "",
  "## Risks",
].join("\n");

export const briefSurface: Surface = {
  id: "brief",
  title: SURFACE_TITLE.brief,
  credit: {
    pane: SURFACE_TITLE.brief,
    name: "Tiptap",
    license: "MIT",
    href: "https://github.com/ueberdosis/tiptap",
  },
  Tools: BriefTools,
  View: BriefView,
  catalog: {
    entries: [
      { name: "brief.get", badges: ["read-only"], sample: {} },
      {
        name: "brief.insert",
        badges: [],
        sample: {
          content:
            "- The pricing page slips past Thursday\n- Fonts blocked by the content policy",
          after_heading: "Risks",
        },
      },
      {
        name: "brief.set_heading",
        badges: [],
        sample: { match: "Open questions", level: 2 },
      },
      { name: "brief.clear", badges: ["asks-you", "destructive"], sample: {} },
      {
        name: "brief.sign_off",
        badges: ["form"],
        sample: { note: "Scope agreed with design" },
      },
    ],
    selection: [
      {
        name: "brief.replace_selection",
        badges: [],
        sample: { text: "we ship on **Thursday**" },
      },
    ],
    withheld: [
      { name: "brief.export", why: "sending the brief on stays human" },
    ],
  },
  initial: (): BriefSlot => ({ doc: markdownToDoc(""), signedOff: null }),
  sample: (): BriefSlot => ({
    doc: markdownToDoc(SAMPLE_BRIEF),
    signedOff: null,
  }),
};
