// The panel's catalog for the tracker, the console's result lines, and the
// label a link carries on a card and on the queue head's chip.
import { describe, expect, it } from "vitest";
import {
  PANE_LABEL,
  PRODUCT_LABEL,
  routeLabel,
  splitRoute,
} from "@/lib/routes";
import {
  CONFIRM_LABELS,
  describeTrackerResult,
  SCOPE_HINT,
  TOOL_CATALOG,
  trackerCatalog,
  WITHHELD,
  WITHHELD_NAMES,
} from "@/tracker/lib/catalog";
import { itemView, sampleTracker } from "@/tracker/lib/tracker";

describe("Requirement: Panel catalog for the tracker", () => {
  it("groups the tools as core, review and blocked with the reason each scope is off", () => {
    const catalog = trackerCatalog(0, 0);
    expect(catalog.groups?.map((group) => group.key)).toEqual([
      "core",
      "review",
      "blocked",
    ]);
    expect(catalog.groups?.[1]).toEqual({
      key: "review",
      title: "review · when something is in review",
      hint: SCOPE_HINT.review,
    });
    expect(catalog.groups?.[2]).toEqual({
      key: "blocked",
      title: "blocked · when something is blocked",
      hint: SCOPE_HINT.blocked,
    });
    expect(SCOPE_HINT).toEqual({
      review: "nothing in review",
      blocked: "nothing blocked",
    });
  });

  it("Scenario: Scope tag — the review rows carry the count while something is in review", () => {
    const catalog = trackerCatalog(1, 0);
    const entry = (name: string) =>
      catalog.entries?.find((row) => row.name === name);
    expect(entry("review.approve")?.tag).toBe("1 in review");
    expect(entry("review.request_changes")?.tag).toBe("1 in review");
    expect(entry("blocked.list")?.tag).toBeUndefined();
    expect(
      trackerCatalog(0, 2).entries?.find((row) => row.name === "blocked.list")
        ?.tag,
    ).toBe("2 blocked");
  });

  it("badges the read-only, asks-you, destructive and form tools and gives every row a sample", () => {
    const badges = (name: string) =>
      TOOL_CATALOG.find((entry) => entry.name === name)?.badges;
    expect(badges("tracker.snapshot")).toEqual(["read-only"]);
    expect(badges("blocked.list")).toEqual(["read-only"]);
    expect(badges("item.claim")).toEqual(["asks-you"]);
    expect(badges("item.reprioritize")).toEqual(["asks-you"]);
    expect(badges("review.approve")).toEqual(["asks-you"]);
    expect(badges("tracker.archive_done")).toEqual(["asks-you", "destructive"]);
    expect(badges("sprint.start")).toEqual(["form"]);
    expect(badges("item.link")).toEqual([]);
    for (const entry of TOOL_CATALOG)
      expect(entry.sample, entry.name).toBeTypeOf("object");
  });

  it("describes a result as t3 · in review, 2 items archived, 8 items · rev 4 and 45 min", () => {
    const sample = sampleTracker(1_700_000_000_000, "Chrome");
    const inReview = sample.items.find((item) => item.status === "review")!;
    expect(
      describeTrackerResult("item.request_review", {
        ok: true,
        item: itemView(inReview),
      }),
    ).toBe(`${inReview.id} · in review`);
    expect(
      describeTrackerResult("tracker.archive_done", {
        ok: true,
        removed: 2,
        ids: ["t1", "t2"],
      }),
    ).toBe("2 items archived");
    expect(
      describeTrackerResult("tracker.archive_done", {
        ok: true,
        removed: 1,
        ids: ["t1"],
      }),
    ).toBe("1 item archived");
    expect(
      describeTrackerResult("tracker.snapshot", {
        counts: {
          inbox: 3,
          in_progress: 1,
          review: 1,
          blocked: 1,
          approved: 1,
          done: 1,
        },
        revision: 4,
      }),
    ).toBe("8 items · rev 4");
    expect(
      describeTrackerResult("blocked.list", { ok: true, items: [{}, {}] }),
    ).toBe("2 items");
    expect(
      describeTrackerResult("sprint.start", {
        ok: true,
        name: "Sprint 43",
        minutes: 45,
      }),
    ).toBe("45 min");
    expect(describeTrackerResult("item.create", { ok: false })).toBeUndefined();
  });
});

describe("Requirement: Withheld tools", () => {
  it("lists item.close, item.reopen and tracker.load_seed with the reason each stays the person's", () => {
    expect(WITHHELD_NAMES).toEqual([
      "item.close",
      "item.reopen",
      "tracker.load_seed",
    ]);
    expect(WITHHELD.map((entry) => entry.why)).toEqual([
      "closing stays human",
      "reopening stays human",
      "seeding stays human",
    ]);
    expect(trackerCatalog(0, 0).withheld).toEqual([...WITHHELD]);
    expect(
      TOOL_CATALOG.some((entry) => WITHHELD_NAMES.includes(entry.name)),
    ).toBe(false);
  });
});

describe("Requirement: Confirmation labels", () => {
  it("names the confirm control per asking tool and leaves the rest to Confirm", () => {
    expect(CONFIRM_LABELS["item.claim"]).toBe("Hand it over");
    expect(CONFIRM_LABELS["item.reprioritize"]).toBe("Change priority");
    expect(CONFIRM_LABELS["tracker.archive_done"]).toBe("Archive done items");
    expect(CONFIRM_LABELS["review.approve"]).toBe("Approve");
    expect(CONFIRM_LABELS["item.link"]).toBeUndefined();
  });
});

describe("Requirement: Card renders the link", () => {
  it("Scenario: Link label — /kickoff/page reads Kickoff · Page and /handoff reads Handoff", () => {
    expect(routeLabel("/kickoff/page")).toBe("Kickoff · Page");
    expect(routeLabel("/kickoff/brief")).toBe("Kickoff · Brief");
    expect(routeLabel("/kickoff")).toBe("Kickoff");
    expect(routeLabel("/handoff")).toBe("Handoff");
  });

  it("Scenario: A pane addressed in the room — /kickoff#page reads the same", () => {
    expect(routeLabel("/kickoff#page")).toBe("Kickoff · Page");
    expect(routeLabel("/kickoff#brief")).toBe("Kickoff · Brief");
  });

  it("shows the path itself for a route the site does not have", () => {
    expect(routeLabel("/nowhere")).toBe("/nowhere");
    expect(routeLabel("/kickoff#nowhere")).toBe("/kickoff#nowhere");
    expect(routeLabel("/kickoff/nowhere")).toBe("/kickoff/nowhere");
    expect(routeLabel("/kickoff/published")).toBe("/kickoff/published");
    expect(routeLabel("/kickoff/page#top")).toBe("/kickoff/page#top");
    expect(splitRoute("/kickoff#page")).toEqual({
      path: "/kickoff",
      fragment: "page",
    });
    expect(splitRoute("/kickoff")).toEqual({ path: "/kickoff", fragment: "" });
    expect(Object.keys(PRODUCT_LABEL)).toEqual(["/handoff", "/kickoff"]);
    expect(Object.keys(PANE_LABEL)).toEqual([
      "brief",
      "diagram",
      "page",
      "plan",
    ]);
  });
});
