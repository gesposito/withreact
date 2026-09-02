## Why

The two seeded boards — the sample tracker and the build plan — ship a machine worker named after one specific coding-agent product. The worker stands for a role: a coding agent's terminal reaching the open tab through DevTools. A product name sitting in the workers strip of a demo that argues for an open browser standard reads as an endorsement of that product, and a judge who uses another coding agent sees a board that is not about them.

## What Changes

- The sample tracker's machine worker is named "Coding agent".
- The build-plan seed generator names its machine actor "Coding agent", and `public/seed/handoff.json` is regenerated.
- The `as: "Claude Code"` examples stay as they are: they are one caller signing one call, which is exactly what `as` is for.

## Non-goals

- Renaming the browser's agent, which takes its name from the client (`Chrome`, `ChatGPT`, else `Agent`).
- Changing the `as` examples in the tool descriptions, the how-to dialog, the README or the QA driver.
- Any change to how `as` is validated, stored or displayed.

## Demo beat

The workers strip on a seeded board reads "You", the browser's agent, and "Coding agent" — three roles, no product names — and the first `as` call in the drawer shows a caller naming itself alongside them.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `tracker-state`: "Sample tracker" names the sample's machine worker "Coding agent".
- `tracker-tools`: "tracker.snapshot" lists "Coding agent" among the sample's workers.
- `tracker-seed`: "Item from a change" assigns a partly done change to "Coding agent".

## Impact

- Changed: `src/tracker/lib/tracker.ts` (`sampleTracker`), `scripts/seed-from-openspec.ts` (`MACHINE`), `public/seed/handoff.json` (regenerated), `test/tracker/seed.test.ts`, `test/tracker/model.test.ts`, `test/tracker/tools-core.test.tsx`.
- Unchanged: `src/tracker/components/TrackerTools.tsx`, `src/kickoff/lib/surface.tsx`, `src/tracker/components/HowTo.tsx`, `README.md`, `scripts/qa/tracker.mjs` and every test that signs its own call with `as`.
