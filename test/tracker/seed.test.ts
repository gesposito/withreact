// The build plan generator, over fixture change folders: a change part done,
// one finished, one archived, the links, the order, the bytes it repeats, and
// what it keeps when the library checkout is not there.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  appFor,
  buildSeed,
  countTasks,
  detailFor,
  itemFor,
  keptFrom,
  PACKAGES_REPO,
  priorityFor,
  readChanges,
  SEED_FILE,
  SITE_REPO,
  splitArchived,
  whyOf,
  type ChangeInfo,
  type Seed,
} from "../../scripts/seed-from-openspec";
import { deserialize } from "@/tracker/lib/tracker";

// The jsdom environment gives `import.meta.url` an http base, so the fixtures
// are addressed from the runner's root, which is this repository.
const fixture = (repo: string): string =>
  join(process.cwd(), "test", "fixtures", "seed", repo);

/** A fixed creation date per change, so the fixtures do not depend on git or on mtimes. */
const CREATED: Record<string, number> = {
  "handoff-tracker": Date.parse("2026-08-20T00:00:00Z"),
  "brief-surface": Date.parse("2026-08-21T00:00:00Z"),
  "kickoff-room": Date.parse("2026-08-22T00:00:00Z"),
  "qa-drivers": Date.parse("2026-08-23T00:00:00Z"),
  "site-shell": Date.parse("2026-08-19T00:00:00Z"),
  "core-registry": Date.parse("2026-08-10T00:00:00Z"),
  "react-bindings": Date.parse("2026-08-11T00:00:00Z"),
};

const createdAt = (dir: string): number => {
  const name = dir.split("/").pop() ?? "";
  return CREATED[name.replace(/^\d{4}-\d{2}-\d{2}-/, "")] ?? 0;
};

const changesOf = (repo: string): ChangeInfo[] =>
  readChanges(fixture(repo), createdAt);

const seed = (): Seed =>
  buildSeed({
    packages: { changes: changesOf("packages"), head: "aaaaaaa" },
    site: { changes: changesOf("site"), head: "bbbbbbb" },
    generatedAt: "2026-08-29T12:00:00.000Z",
  });

const titled = (built: Seed, title: string) =>
  built.items.find((item) => item.title === title)!;

describe("Requirement: Item from a change", () => {
  it("Scenario: Partially done change — in progress, assigned to Coding agent, with a note counting the tasks", () => {
    const item = titled(seed(), `${SITE_REPO} / handoff-tracker`);

    expect(item.status).toBe("in_progress");
    expect(item.assignee).toEqual({ kind: "machine", name: "Coding agent" });
    expect(item.notes.at(-1)?.text).toBe("10/13 tasks");
    expect(item.notes.at(-1)?.kind).toBe("progress");
    expect(item.createdAt).toBe(CREATED["handoff-tracker"]);
  });

  it("Scenario: Archived change — done with closedAt on the archive date and a Closed note by You", () => {
    const item = titled(seed(), `${SITE_REPO} / site-shell`);

    expect(item.status).toBe("done");
    expect(item.closedAt).toBe(Date.parse("2026-08-30T00:00:00Z"));
    expect(item.notes.at(-1)?.text).toBe("Closed");
    expect(item.notes.at(-1)?.by).toEqual({ kind: "human", name: "You" });
  });

  it("puts a change with every task checked in review, and one with none in the inbox", () => {
    const built = seed();
    const complete = titled(built, `${SITE_REPO} / kickoff-room`);
    const fresh = titled(built, `${SITE_REPO} / brief-surface`);

    expect(complete.status).toBe("review");
    expect(complete.notes.at(-1)?.text).toBe(
      "all 14 tasks checked; archive pending",
    );
    expect(complete.notes.at(-1)?.kind).toBe("review");
    expect(fresh.status).toBe("inbox");
    expect(fresh.assignee).toBeNull();
    expect(fresh.notes).toHaveLength(0);
  });

  it("titles an item by repository and change, and details it with the Why's first sentence and the task count", () => {
    const item = titled(seed(), `${SITE_REPO} / handoff-tracker`);

    expect(item.detail).toBe("Handoff is the hub of the site. · 10/13 tasks");
    expect(whyOf("## Why\n\nOne. Two.\n\n## What Changes\n")).toBe("One.");
    expect(countTasks("- [x] a\n- [ ] b\n- [X] c\n")).toEqual({
      checked: 2,
      total: 3,
    });
    expect(splitArchived("2026-08-30-site-shell")).toEqual({
      name: "site-shell",
      archivedAt: Date.parse("2026-08-30T00:00:00Z"),
    });
  });

  it("takes the priority from the map and leaves everything else at P2", () => {
    const built = seed();

    expect(titled(built, `${SITE_REPO} / handoff-tracker`).priority).toBe(1);
    expect(titled(built, `${SITE_REPO} / kickoff-room`).priority).toBe(1);
    expect(titled(built, `${SITE_REPO} / qa-drivers`).priority).toBe(3);
    expect(titled(built, `${PACKAGES_REPO} / core-registry`).priority).toBe(1);
    expect(priorityFor("brief-surface")).toBe(2);
    expect(priorityFor("plan-surface")).toBe(3);
  });
});

describe("Requirement: App links in the seed", () => {
  it("Scenario: Surface link — brief-surface links to /kickoff/brief", () => {
    const built = seed();

    expect(titled(built, `${SITE_REPO} / brief-surface`).app).toBe(
      "/kickoff/brief",
    );
    expect(titled(built, `${SITE_REPO} / kickoff-room`).app).toBe("/kickoff");
    expect(titled(built, `${SITE_REPO} / handoff-tracker`).app).toBe(
      "/handoff",
    );
    expect(titled(built, `${SITE_REPO} / site-shell`).app).toBe("/handoff");
    expect(titled(built, `${SITE_REPO} / qa-drivers`).app).toBeNull();
    expect(appFor("page-surface")).toBe("/kickoff/page");
  });

  it("leaves the library's items unlinked and names the package path in their detail", () => {
    const built = seed();
    const core = titled(built, `${PACKAGES_REPO} / core-registry`);

    expect(core.app).toBeNull();
    expect(core.detail).toContain("packages/model-context");
    expect(titled(built, `${PACKAGES_REPO} / react-bindings`).detail).toContain(
      "packages/react-model-context",
    );
  });
});

describe("Requirement: Seed file", () => {
  it("Scenario: Codec reads the seed — every change is an item and the counters exceed the highest ids", () => {
    const built = seed();
    const read = deserialize(JSON.stringify(built));

    expect(read).not.toBeNull();
    expect(read!.items).toHaveLength(7);
    expect(read!.sprint).toBeNull();
    expect(read!.nextId).toBe(built.items.length + 1);
    expect(read!.nextNoteId).toBeGreaterThan(
      read!.items.flatMap((item) => item.notes).length,
    );
    expect(read!.items.map((item) => item.title)).toEqual(
      built.items.map((item) => item.title),
    );
  });

  it("orders the library's changes first, then this repository's, by creation date then name", () => {
    expect(seed().items.map((item) => item.title)).toEqual([
      `${PACKAGES_REPO} / core-registry`,
      `${PACKAGES_REPO} / react-bindings`,
      `${SITE_REPO} / site-shell`,
      `${SITE_REPO} / handoff-tracker`,
      `${SITE_REPO} / brief-surface`,
      `${SITE_REPO} / kickoff-room`,
      `${SITE_REPO} / qa-drivers`,
    ]);
  });

  it("names both repositories and their commits as its sources, and no path", () => {
    const built = seed();

    expect(built.sources).toEqual([
      { repo: PACKAGES_REPO, head: "aaaaaaa" },
      { repo: SITE_REPO, head: "bbbbbbb" },
    ]);
    expect(JSON.stringify(built)).not.toContain("/Users");
    expect(JSON.stringify(built)).not.toContain("fixtures");
  });
});

describe("Requirement: Generator is safe to run anywhere", () => {
  it("writes the same bytes for the same changes, apart from generatedAt", () => {
    const first = JSON.stringify({ ...seed(), generatedAt: "" });
    const second = JSON.stringify({ ...seed(), generatedAt: "" });

    expect(second).toBe(first);
  });

  it("Scenario: Sibling missing — the library's items are kept and this repository's are refreshed", () => {
    const previous = seed();
    const refreshed = buildSeed({
      packages: null,
      site: { changes: changesOf("site"), head: "ccccccc" },
      keptPackages: keptFrom(previous),
      generatedAt: "2026-08-31T12:00:00.000Z",
    });

    const kept = refreshed.items.filter((item) =>
      item.title.startsWith(`${PACKAGES_REPO} / `),
    );
    expect(kept.map((item) => item.title)).toEqual([
      `${PACKAGES_REPO} / core-registry`,
      `${PACKAGES_REPO} / react-bindings`,
    ]);
    expect(kept.map((item) => item.id)).toEqual(["t1", "t2"]);
    expect(kept[0].detail).toBe(previous.items[0].detail);
    expect(refreshed.sources).toEqual([
      { repo: PACKAGES_REPO, head: "aaaaaaa" },
      { repo: SITE_REPO, head: "ccccccc" },
    ]);
    expect(deserialize(JSON.stringify(refreshed))).not.toBeNull();
  });

  it("builds this repository's items alone when nothing was kept", () => {
    const only = buildSeed({
      packages: null,
      site: { changes: changesOf("site"), head: "ddddddd" },
      generatedAt: "",
    });

    expect(
      only.items.every((item) => item.title.startsWith(`${SITE_REPO} / `)),
    ).toBe(true);
    expect(only.sources).toEqual([{ repo: SITE_REPO, head: "ddddddd" }]);
  });

  it("details a change whose proposal names no package with what it has", () => {
    const change: ChangeInfo = {
      name: "agent-collaboration",
      dir: "",
      createdAt: 0,
      archivedAt: null,
      checked: 0,
      total: 4,
      why: "Agents and people share one page.",
      packagePath: null,
    };

    expect(detailFor(change)).toBe(
      "Agents and people share one page. · 0/4 tasks",
    );
    expect(
      itemFor(change, PACKAGES_REPO, { nextId: 3, nextNoteId: 5 }).id,
    ).toBe("t3");
  });
});

describe("Requirement: First load imports the seed", () => {
  it("has a committed seed file the codec reads", () => {
    const path = join(process.cwd(), SEED_FILE);
    expect(existsSync(path), `${SEED_FILE} is committed`).toBe(true);

    const built = deserialize(readFileSync(path, "utf8"));
    expect(built).not.toBeNull();
    expect(built!.items.length).toBeGreaterThan(0);
    expect(
      built!.items.some((item) => item.title.startsWith(`${PACKAGES_REPO} / `)),
    ).toBe(true);
    expect(
      built!.items.some((item) => item.title.startsWith(`${SITE_REPO} / `)),
    ).toBe(true);
  });
});
