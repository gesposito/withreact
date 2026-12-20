// What the tracker knows about its own tools that the registry does not
// carry: which scope each belongs to, which badges it earns, why a scope is
// off, a sample argument object for the console, and the label the confirm
// button takes per asking tool; plus the panel catalog built from those and
// the console's readable result lines. Names here are the names registered in
// TrackerTools; keep the two in step.
import type { PanelBadge, PanelCatalog } from "react-model-context/panel";
import { isStatus, STATUS_LABEL } from "./tracker";

export type ScopeKey = "core" | "review" | "blocked";

export interface CatalogEntry {
  name: string;
  scope: ScopeKey;
  badges: PanelBadge[];
  /** Sample arguments for the console. */
  sample: Record<string, unknown>;
}

export const TOOL_CATALOG: readonly CatalogEntry[] = [
  {
    name: "tracker.snapshot",
    scope: "core",
    badges: ["read-only"],
    sample: {},
  },
  {
    name: "item.create",
    scope: "core",
    badges: [],
    sample: { title: "Add a retry to the webhook sender", priority: 2 },
  },
  {
    name: "item.claim",
    scope: "core",
    badges: ["asks-you"],
    sample: { id: "t4" },
  },
  {
    name: "item.progress",
    scope: "core",
    badges: [],
    sample: { id: "t1", text: "Narrowed it down to the iframe wait" },
  },
  {
    name: "item.request_review",
    scope: "core",
    badges: [],
    sample: {
      id: "t1",
      summary: "Waits for the 3-D Secure frame before asserting",
    },
  },
  {
    name: "item.block",
    scope: "core",
    badges: [],
    sample: { id: "t4", reason: "Needs the rate-limit config from infra" },
  },
  {
    name: "item.reprioritize",
    scope: "core",
    badges: ["asks-you"],
    sample: { id: "t5", priority: 1 },
  },
  {
    name: "item.link",
    scope: "core",
    badges: [],
    sample: { id: "t2", app: "/kickoff/page" },
  },
  {
    name: "tracker.archive_done",
    scope: "core",
    badges: ["asks-you", "destructive"],
    sample: {},
  },
  {
    name: "sprint.start",
    scope: "core",
    badges: ["form"],
    sample: { name: "Sprint 43", minutes: 45 },
  },
  {
    name: "review.approve",
    scope: "review",
    badges: ["asks-you"],
    sample: { id: "t2" },
  },
  {
    name: "review.request_changes",
    scope: "review",
    badges: [],
    sample: { id: "t2", text: "The codemod example still uses the v1 import" },
  },
  { name: "blocked.list", scope: "blocked", badges: ["read-only"], sample: {} },
  {
    name: "blocked.unblock",
    scope: "blocked",
    badges: [],
    sample: { id: "t3", text: "The DBA signed off on the index" },
  },
];

/** Capabilities the page never registers, listed so the withheld pattern is visible. */
export const WITHHELD: ReadonlyArray<{ name: string; why: string }> = [
  { name: "item.close", why: "closing stays human" },
  { name: "item.reopen", why: "reopening stays human" },
  { name: "tracker.load_seed", why: "seeding stays human" },
];

/** The names the snapshot lists as withheld. */
export const WITHHELD_NAMES: readonly string[] = WITHHELD.map(
  (entry) => entry.name,
);

export const SCOPE_TITLE: Record<ScopeKey, string> = {
  core: "core",
  review: "review · when something is in review",
  blocked: "blocked · when something is blocked",
};

/** The reason shown on a scope's tools while the scope is off. */
export const SCOPE_HINT: Record<Exclude<ScopeKey, "core">, string> = {
  review: "nothing in review",
  blocked: "nothing blocked",
};

/** The confirm button of the dialog each asking tool opens; "Confirm" for any other. */
export const CONFIRM_LABELS: Record<string, string> = {
  "item.claim": "Hand it over",
  "item.reprioritize": "Change priority",
  "tracker.archive_done": "Archive done items",
  "review.approve": "Approve",
};

/** The workers strip's tagline. */
export const SHARED_HINT = "shared in the tab by every caller of its tools";

/** The machine chip's title. */
export const MACHINE_HINT =
  "a machine agent: reaches the open tab through DevTools";

const byName = new Map(TOOL_CATALOG.map((entry) => [entry.name, entry]));

export const catalogEntry = (name: string): CatalogEntry | undefined =>
  byName.get(name);

const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * The panel's catalog: core, then the review and blocked scopes with the
 * reason shown while each is off, and the three tools that stay the person's
 * under never. The scoped rows carry the count of items in that state as a tag.
 */
export const trackerCatalog = (
  inReview: number,
  blocked: number,
): PanelCatalog => ({
  groups: [
    { key: "core", title: SCOPE_TITLE.core },
    { key: "review", title: SCOPE_TITLE.review, hint: SCOPE_HINT.review },
    { key: "blocked", title: SCOPE_TITLE.blocked, hint: SCOPE_HINT.blocked },
  ],
  entries: TOOL_CATALOG.map(({ name, scope, badges, sample }) => {
    if (scope === "review" && inReview > 0)
      return {
        name,
        group: scope,
        badges,
        sample,
        tag: `${inReview} in review`,
      };
    if (scope === "blocked" && blocked > 0)
      return { name, group: scope, badges, sample, tag: `${blocked} blocked` };
    return { name, group: scope, badges, sample };
  }),
  withheld: [...WITHHELD],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The console's line for a tracker tool's result: `t3 · in review`, `2 items archived`, `8 items · rev 4`; undefined leaves the panel's JSON summary. */
export function describeTrackerResult(
  _tool: string,
  result: unknown,
): string | undefined {
  const r = isRecord(result) ? result : {};
  if (isRecord(r.item) && typeof r.item.id === "string") {
    const status = isStatus(r.item.status)
      ? ` · ${STATUS_LABEL[r.item.status].toLowerCase()}`
      : "";
    return `${r.item.id}${status}`;
  }
  if (typeof r.removed === "number")
    return plural(r.removed, "item") + " archived";
  if (isRecord(r.counts)) {
    const total = Object.values(r.counts).reduce<number>(
      (sum, n) => sum + (typeof n === "number" ? n : 0),
      0,
    );
    return typeof r.revision === "number"
      ? `${plural(total, "item")} · rev ${r.revision}`
      : plural(total, "item");
  }
  if (Array.isArray(r.items)) return plural(r.items.length, "item");
  if (typeof r.minutes === "number") return `${r.minutes} min`;
  return undefined;
}
