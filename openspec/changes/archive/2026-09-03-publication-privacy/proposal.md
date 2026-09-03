## Why

The pre-publication audit of 2026-09-03 found three internals in the tracked
tree that a public reader would see: an adversarial review report committed
into the `2026-09-02-root-landing` archive (the only tracked file that quotes a
home-directory pattern, and a page of QA notes rather than a spec artifact), a
sentence in the project context that cites a private planning document's
"do-not list", and an unignored `.claude/worktrees/` directory. None is a
secret; all are process residue the repository's own rules say tracked files
should not carry.

## What Changes

- `openspec/changes/archive/2026-09-02-root-landing/review.md` leaves the tree,
  and `.gitignore` ignores `openspec/changes/**/review.md` so a future review
  report stays local.
- `.gitignore` ignores `.claude/worktrees/`.
- `openspec/config.yaml` states the scope rules in its own words rather than
  citing the review or listing the framings it rejected.

No spec-level behaviour changes: no page, tool or seed is touched, hence
`skip_specs: true` in `.openspec.yaml`.

## Capabilities

No capability changes.

## Non-goals

No history rewrite: the report stays in past commits, which is accepted. No
change to `CLAUDE.md`, `AGENTS.md` or the archived proposals that mention the
do-not list; nothing on the site's pages; no seed change inside this change
(the build-plan seed is refreshed after the archive, as for every change).

## Demo beat

A judge browsing the archive sees specs, proposals, designs and tasks, and a
project context that reads as rules rather than as notes from a planning
meeting.
