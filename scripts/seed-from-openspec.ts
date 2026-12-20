// Writes the build plan the tracker imports on a first visit: one item per
// OpenSpec change of the library repository and of this one, with the status
// each change's tasks are in. Run it with `bun run seed`; the file it writes,
// public/seed/handoff.json, is committed, so a hosted build needs nothing but
// this repository.
//
// The generator is deterministic: the same changes produce the same bytes
// apart from `generatedAt`. With the library checkout missing it keeps that
// repository's items from the file already committed, says so, and exits 0.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  mkdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  itemId,
  noteId,
  type Item,
  type Note,
  type Priority,
  type Actor,
} from "../src/tracker/lib/tracker";

/** This repository, and the library repository checked out beside it. */
export const SITE_REPO = "withreact";
export const PACKAGES_REPO = "react-model-context";

/** Where the seed is written, relative to this repository's root. */
export const SEED_FILE = join("public", "seed", "handoff.json");

const HUMAN: Actor = { kind: "human", name: "You" };
const MACHINE: Actor = { kind: "machine", name: "Coding agent" };

/** The changes that carry the entry: everything else is P2, the two that can slip are P3. */
export const PRIORITY_MAP: Record<string, Priority> = {
  "core-registry": 1,
  "react-bindings": 1,
  "site-shell": 1,
  "handoff-tracker": 1,
  "kickoff-room": 1,
  "plan-surface": 3,
  "qa-drivers": 3,
};

export const priorityFor = (name: string): Priority => PRIORITY_MAP[name] ?? 2;

/** Where this repository's changes are worked on; the library's changes link nowhere on this site. */
export function appFor(name: string): string | null {
  if (name === "site-shell" || name === "handoff-tracker") return "/handoff";
  if (name === "kickoff-room") return "/kickoff";
  const surface = /^([a-z]+)-surface$/.exec(name);
  return surface ? `/kickoff/${surface[1]}` : null;
}

/** One change as the seed reads it. */
export interface ChangeInfo {
  name: string;
  dir: string;
  createdAt: number;
  /** The date its folder moved under `archive/`, or null while it is active. */
  archivedAt: number | null;
  checked: number;
  total: number;
  /** The first sentence of the proposal's Why. */
  why: string;
  /** `packages/model-context`: the package a library change lands in, when its proposal names one. */
  packagePath: string | null;
}

/** The first sentence of `text`, trimmed; a paragraph without a full stop comes back whole. */
export function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const stop = /[.!?](\s|$)/.exec(flat);
  return stop ? flat.slice(0, stop.index + 1) : flat;
}

/** The proposal's Why, as one sentence. */
export function whyOf(proposal: string): string {
  const why = /^##\s+Why\s*$/m.exec(proposal);
  if (!why) return "";
  const rest = proposal.slice(why.index + why[0].length);
  const next = /^##\s+/m.exec(rest);
  return firstSentence(next ? rest.slice(0, next.index) : rest);
}

/** How many of the change's tasks are checked, and how many there are. */
export function countTasks(tasks: string): { checked: number; total: number } {
  const boxes = tasks.match(/^\s*-\s+\[[ xX]\]/gm) ?? [];
  const checked = boxes.filter((box) => /\[[xX]\]/.test(box)).length;
  return { checked, total: boxes.length };
}

/** `packages/model-context` as the proposal or the design names it. */
export function packagePathIn(text: string): string | null {
  return /packages\/[a-z0-9-]+/.exec(text)?.[0] ?? null;
}

/** `2026-08-30-site-shell` → the date and the change's name. */
export function splitArchived(
  folder: string,
): { name: string; archivedAt: number } | null {
  const match = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(folder);
  return match
    ? { name: match[2], archivedAt: Date.parse(`${match[1]}T00:00:00Z`) }
    : null;
}

/** When the change's folder first appeared in the repository's history; its proposal's mtime when git cannot say. */
export function gitCreatedAt(repoRoot: string, dir: string): number {
  try {
    const out = execFileSync(
      "git",
      ["log", "--diff-filter=A", "--reverse", "--format=%aI", "--", dir],
      {
        cwd: repoRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    const first = out.split("\n").find((line) => line.trim() !== "");
    if (first) return Date.parse(first.trim());
  } catch {
    // Not a git checkout, or git is not on the path.
  }
  const proposal = join(dir, "proposal.md");
  return existsSync(proposal) ? statSync(proposal).mtimeMs : 0;
}

const read = (path: string): string =>
  existsSync(path) ? readFileSync(path, "utf8") : "";

/** Every change of `repoRoot`, active and archived, ordered by creation date then name. */
export function readChanges(
  repoRoot: string,
  createdAt: (dir: string) => number = (dir) => gitCreatedAt(repoRoot, dir),
): ChangeInfo[] {
  const changesDir = join(repoRoot, "openspec", "changes");
  if (!existsSync(changesDir)) return [];
  const found: ChangeInfo[] = [];

  const add = (dir: string, name: string, archivedAt: number | null) => {
    const tasks = read(join(dir, "tasks.md"));
    if (tasks === "") return;
    const proposal = read(join(dir, "proposal.md"));
    const { checked, total } = countTasks(tasks);
    found.push({
      name,
      dir,
      createdAt: createdAt(dir),
      archivedAt,
      checked,
      total,
      why: whyOf(proposal),
      packagePath:
        packagePathIn(proposal) ?? packagePathIn(read(join(dir, "design.md"))),
    });
  };

  for (const entry of readdirSync(changesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "archive") continue;
    add(join(changesDir, entry.name), entry.name, null);
  }
  const archiveDir = join(changesDir, "archive");
  if (existsSync(archiveDir)) {
    for (const entry of readdirSync(archiveDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const split = splitArchived(entry.name);
      if (split)
        add(join(archiveDir, entry.name), split.name, split.archivedAt);
    }
  }
  return found.sort(
    (a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name),
  );
}

/** The detail line: why the change exists, where it lands, and how far it has come. */
export function detailFor(change: ChangeInfo): string {
  const parts = [
    change.why,
    change.packagePath,
    `${change.checked}/${change.total} tasks`,
  ];
  return parts
    .filter((part): part is string => typeof part === "string" && part !== "")
    .join(" · ");
}

/** A change's items are numbered as they are added, so the ids of the earlier repository's items never move. */
export interface Numbering {
  nextId: number;
  nextNoteId: number;
}

/** One tracker item for one change: the status follows the tasks, the link follows the repository. */
export function itemFor(
  change: ChangeInfo,
  repo: string,
  numbering: Numbering,
): Item {
  const id = itemId(numbering.nextId++);
  const note = (
    at: number,
    by: Actor,
    kind: Note["kind"],
    text: string,
  ): Note => ({
    id: noteId(numbering.nextNoteId++),
    at,
    by,
    text,
    kind,
  });
  const base = {
    id,
    title: `${repo} / ${change.name}`,
    detail: detailFor(change),
    priority: priorityFor(change.name),
    blockedReason: null,
    app: repo === SITE_REPO ? appFor(change.name) : null,
    createdBy: HUMAN,
    createdAt: change.createdAt,
  };

  if (change.archivedAt !== null) {
    const closed = note(change.archivedAt, HUMAN, "decision", "Closed");
    return {
      ...base,
      status: "done",
      assignee: MACHINE,
      notes: [closed],
      updatedAt: closed.at,
      closedAt: change.archivedAt,
    };
  }
  if (change.total > 0 && change.checked === change.total) {
    const review = note(
      change.createdAt,
      MACHINE,
      "review",
      `all ${change.total} tasks checked; archive pending`,
    );
    return {
      ...base,
      status: "review",
      assignee: MACHINE,
      notes: [review],
      updatedAt: review.at,
      closedAt: null,
    };
  }
  if (change.checked > 0) {
    const progress = note(
      change.createdAt,
      MACHINE,
      "progress",
      `${change.checked}/${change.total} tasks`,
    );
    return {
      ...base,
      status: "in_progress",
      assignee: MACHINE,
      notes: [progress],
      updatedAt: progress.at,
      closedAt: null,
    };
  }
  return {
    ...base,
    status: "inbox",
    assignee: null,
    notes: [],
    updatedAt: change.createdAt,
    closedAt: null,
  };
}

/** Where a repository's items came from: its name and the commit they were read at, never a path on anyone's disk. */
export interface SeedSource {
  repo: string;
  head: string;
}

/** The seed file: what the codec reads, plus when it was written and from what. */
export interface Seed {
  items: Item[];
  sprint: null;
  revision: number;
  nextId: number;
  nextNoteId: number;
  generatedAt: string;
  sources: SeedSource[];
}

export interface BuildInput {
  packages: { changes: ChangeInfo[]; head: string } | null;
  site: { changes: ChangeInfo[]; head: string };
  /** The library's items from the file already committed, used when its checkout is missing. */
  keptPackages?: { items: Item[]; source: SeedSource } | null;
  generatedAt: string;
}

/** The whole seed: the library's items first, then this repository's, renumbered from t1. */
export function buildSeed({
  packages,
  site,
  keptPackages,
  generatedAt,
}: BuildInput): Seed {
  const numbering: Numbering = { nextId: 1, nextNoteId: 1 };
  const items: Item[] = [];
  const sources: SeedSource[] = [];

  if (packages) {
    for (const change of packages.changes)
      items.push(itemFor(change, PACKAGES_REPO, numbering));
    sources.push({ repo: PACKAGES_REPO, head: packages.head });
  } else if (keptPackages) {
    for (const item of keptPackages.items) {
      const notes = item.notes.map((note) => ({
        ...note,
        id: noteId(numbering.nextNoteId++),
      }));
      items.push({ ...item, id: itemId(numbering.nextId++), notes });
    }
    sources.push(keptPackages.source);
  }
  for (const change of site.changes)
    items.push(itemFor(change, SITE_REPO, numbering));
  sources.push({ repo: SITE_REPO, head: site.head });

  return {
    items,
    sprint: null,
    revision: items.length,
    nextId: numbering.nextId,
    nextNoteId: numbering.nextNoteId,
    generatedAt,
    sources,
  };
}

/** The library's items and its source line from a seed already on disk. */
export function keptFrom(
  previous: Seed | null,
): { items: Item[]; source: SeedSource } | null {
  if (!previous) return null;
  const source = previous.sources.find((entry) => entry.repo === PACKAGES_REPO);
  if (!source) return null;
  const prefix = `${PACKAGES_REPO} / `;
  return {
    items: previous.items.filter((item) => item.title.startsWith(prefix)),
    source,
  };
}

export function readSeed(path: string): Seed | null {
  try {
    return existsSync(path)
      ? (JSON.parse(readFileSync(path, "utf8")) as Seed)
      : null;
  } catch {
    return null;
  }
}

export function headOf(repoRoot: string): string {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

/** Reads both repositories and writes the seed; returns what it wrote and whether the library was there. */
export function generate(
  siteRoot: string,
  packagesRoot: string,
  generatedAt: string,
): { seed: Seed; hadPackages: boolean } {
  const seedPath = join(siteRoot, SEED_FILE);
  const hadPackages = existsSync(join(packagesRoot, "openspec", "changes"));
  const seed = buildSeed({
    packages: hadPackages
      ? { changes: readChanges(packagesRoot), head: headOf(packagesRoot) }
      : null,
    site: { changes: readChanges(siteRoot), head: headOf(siteRoot) },
    keptPackages: hadPackages ? null : keptFrom(readSeed(seedPath)),
    generatedAt,
  });
  mkdirSync(dirname(seedPath), { recursive: true });
  writeFileSync(seedPath, `${JSON.stringify(seed, null, 2)}\n`);
  return { seed, hadPackages };
}

/** This repository's root, from this file's own location. */
export const siteRootFrom = (scriptUrl: string): string =>
  dirname(dirname(fileURLToPath(scriptUrl)));

// Only the command line runs the generator; a test importing it gets the helpers.
const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  const siteRoot = siteRootFrom(import.meta.url);
  const packagesRoot = join(dirname(siteRoot), PACKAGES_REPO);
  const { seed, hadPackages } = generate(
    siteRoot,
    packagesRoot,
    new Date().toISOString(),
  );
  if (!hadPackages) {
    console.log(
      `No ${PACKAGES_REPO} checkout beside ${basename(siteRoot)}: kept its items from the committed seed.`,
    );
  }
  console.log(
    `Wrote ${SEED_FILE}: ${seed.items.length} items from ${seed.sources.map((source) => source.repo).join(" and ")}.`,
  );
}
