## Context

Three tracked things are process residue: one review report, one sentence, one
missing ignore rule. The change is housekeeping and touches no code.

## Decisions

- The report is removed with `git rm --cached`, so the owner's working copy
  keeps it while the tree does not.
- The ignore rule uses `openspec/changes/**/review.md`, so a report at any
  depth under `openspec/changes/` stays local, archived or not.
- The config sentence keeps the three rules that guide future changes (the
  four editors as equal panes with no headline; a confirm dialog only where the
  decision is the person's: destructive tools, taking work off a person, and a
  proposal recorded as their decision; one standalone embed demo) and drops
  the list of rejected framings, which was positioning, not a rule.

## Risks

None at runtime. The report remains in the repository's history; a judge
browsing the tree does not see it, `git log -p` does.
