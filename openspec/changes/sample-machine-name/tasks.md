Estimate: 0.5 h

## 1. The seeded worker's name

- [ ] 1.1 `src/tracker/lib/tracker.ts` (`sampleTracker`'s `machine`) and `scripts/seed-from-openspec.ts` (`MACHINE`) name the machine worker "Coding agent"; update the sample assertions in `test/tracker/model.test.ts` ("Scenario: Sample shape", the workers-and-holdings tests), `test/tracker/tools-core.test.tsx` ("Scenario: Snapshot of the sample") and `test/tracker/seed.test.ts` ("Scenario: Partially done change"), leaving every test that signs its own call `as: "Claude Code"`; verify `bun run test`, `bun run lint` and `bun run typecheck` — 0.25 h
- [ ] 1.2 `bun run seed` rewrites `public/seed/handoff.json` with the renamed worker; verify `bun run test` (the codec reads the file and `test/tracker/seed.test.ts` passes) and that the file's machine assignees read "Coding agent" — 0.25 h
