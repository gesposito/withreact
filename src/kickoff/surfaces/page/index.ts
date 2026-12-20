"use client";

// The Page as the room mounts it: tools that register with the room, a page
// builder that arrives as its own chunk once the browser has painted, the rows
// the panel draws for the pane, and the page a launch starts from.
import dynamic from "next/dynamic";
import { SAMPLE_LAUNCH_NAME, SURFACE_TITLE } from "@/kickoff/lib/room";
import type { Surface } from "@/kickoff/lib/surface";
import { emptyPage, makeBlock, withContent, type PageSlot } from "./adapter";
import { PageTools } from "./PageTools";

// The Puck bundle is never part of the room's first load and never renders on
// the server; the pane holds its place with the room's skeleton until it lands.
const PageView = dynamic(() => import("./PageView"), { ssr: false });

/** What the panel's console offers as a first call: a tier the agent can price. */
const INSERT_SAMPLE = {
  type: "Pricing",
  props: {
    tiers: [{ name: "Team", price: "$12", note: "per person, per month" }],
  },
};

/** The page a launch starts from: nothing on it until someone writes. */
const blankPage = (): PageSlot => ({
  data: emptyPage(),
  seq: 0,
  published: null,
});

/**
 * What the sample launch puts in this pane: the hero a landing page opens on,
 * under the launch's own name. Everything below it is the person's and their
 * agent's to add.
 */
const samplePage = (): PageSlot => ({
  data: withContent(emptyPage(SAMPLE_LAUNCH_NAME), [
    makeBlock("Hero", "Hero-1", {
      title: "Aurora ships on Thursday",
      description:
        "One week from kickoff to launch. This is the page it lands on.",
    }),
  ]),
  seq: 1,
  published: null,
});

export const pageSurface: Surface = {
  id: "page",
  title: SURFACE_TITLE.page,
  credit: {
    pane: SURFACE_TITLE.page,
    name: "Puck",
    license: "MIT",
    href: "https://github.com/puckeditor/puck",
  },
  Tools: PageTools,
  View: PageView,
  catalog: {
    entries: [
      { name: "page.get", badges: ["read-only"], sample: {} },
      { name: "page.insert_block", badges: [], sample: INSERT_SAMPLE },
      {
        name: "page.update_block",
        badges: [],
        sample: { id: "Hero-1", props: { title: "Ship on Thursday" } },
      },
      { name: "page.focus_block", badges: [], sample: { id: "Hero-1" } },
      {
        name: "page.remove_block",
        badges: ["asks-you", "destructive"],
        sample: { id: "Hero-1" },
      },
    ],
    withheld: [{ name: "page.publish", why: "publishing stays human" }],
  },
  initial: blankPage,
  sample: samplePage,
};
