## Context

Two lines seed a machine worker's name:

- `src/tracker/lib/tracker.ts`, in `sampleTracker`: `const machine: Actor = { kind: "machine", name: "Claude Code" };`
- `scripts/seed-from-openspec.ts`: `const MACHINE: Actor = { kind: "machine", name: "Claude Code" };`

Everything else that carries the string is an example of one caller signing one call — the `as` parameter's description in `TrackerTools.tsx` and `surface.tsx`, the how-to dialog, the README's Handoff section, the QA driver's own signature — or a test or spec scenario that passes it as a call argument. See proposal.md for why the seeded name is the one that has to move.

## Goals / Non-Goals

**Goals:**
- The two seeded boards name their machine worker after the role it plays.
- The `as` examples keep naming a real caller, so the parameter still reads as a signature.

**Non-Goals:**
- A configurable or client-derived name for the seeded worker; it is a fixture.
- Any change to actor identity, labelling or the workers strip.

## Decisions

**D1. "Coding agent", not "Agent".** The seeded worker stands for a coding agent's terminal reaching the tab through DevTools, which is a role, not a product; a product name in the workers strip reads as an endorsement. "Agent" alone is taken: `AGENT_NAME` in `src/tracker/lib/results.ts` falls back to `Agent` for every client but `chatgpt-shim` and `chrome-native`, so a board seeded with "Agent" would put two chips of that label side by side — one an agent actor, one a machine actor — and the strip's job is to tell callers apart. "Coding agent" is distinct from every client label (`Chrome`, `ChatGPT`, `Agent`) and fits the chip.

**D2. Seeded defaults move, examples stay.** An example of `as` names whoever is calling; a reader who copies `as: "Claude Code"` into a terminal is doing exactly what the parameter is for, and blanking it to a role would make the example say less. The line the person cannot choose — the name the page hands them on a fresh board — is the one that has to be neutral. So the split is by origin, not by string: seeded default renamed, call arguments left alone.

**D3. Tests split the same way.** `test/tracker/model.test.ts` shares one `machine` actor between reducer tests that sign their own actions and the sample assertions; those two uses part company here, so the sample gets its own constant and the reducer tests keep theirs. `test/tracker/tools-core.test.tsx` keeps its `machine` constant (every use is a call the test signs with `as`) and only the sample's snapshot assertion moves. `test/tracker/workers.test.tsx` builds its own tracker and signs its own calls, so it does not move at all.

**D4. The seed file is regenerated, not edited.** `public/seed/handoff.json` is generator output; `bun run seed` rewrites it, and its `generatedAt` and `sources[].head` change on every run by design.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Unchanged: `handoff-tracker:v1`, the tracker's existing localStorage key and version. A board already in a person's tab keeps the actor its items were stored with; only a newly loaded sample or build plan carries the new name.

## Third-party packages

None added.

## Risks / Trade-offs

- [A stored board and a freshly loaded one show two machine chips, one per name] → only for someone who loaded a board before this change and loads another after it; the strip is meant to show one chip per distinct caller, so it is correct, and clearing or reloading the board resolves it.
- [The README and the how-to still show `as: "Claude Code"` beside a board whose chip reads "Coding agent"] → intended: the example is a caller naming itself, and the pair shows that `as` is free text.
- [Running that example against a seeded board adds a fourth chip carrying the product name, beside You, the browser's agent and "Coding agent"] → intended: a caller naming itself gets its own chip, which is what the strip is for.
