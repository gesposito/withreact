## Context

The prototype's `/tracker` is a working Handoff on the same library: a pure model (`validate` + `reduce`, 258 checks), an external store hydrated from localStorage, one tools component, and views on the host app's tokens. This change ports it to `/`, adds the `app` link and the seed, and moves the checks into vitest. See proposal.md for motivation and the specs for the behaviour.

## Goals / Non-Goals

**Goals:**
- Port function by function against the specs; keep the model free of React and WebMCP.
- Keep the storage key and shape compatible with what the current deployment already wrote on this origin.
- Make the seed a committed file the page fetches, so hosted builds need nothing from the sibling repo.

**Non-Goals:**
- Changing the transition table or the tool names.
- Kickoff's anchors: this change defines the link format and the labels; the room decides what `#brief` scrolls to.

## Decisions

**D1. `app` is a string, site-relative, validated in the model.** `Item.app: string | null`; `validateApp` in the model (starts with one `/`, no scheme, no `//`, none of the characters the URL parser rewrites — a backslash, a tab, an LF, a CR — ≤ 200 chars, and resolving against an origin without leaving it, which is the check that decides it) so both the tool and the composer share the rule and an agent cannot plant an external link. The label comes from a route map in `src/lib/routes.ts` (`/` → Handoff, `/kickoff` → Kickoff, fragments `brief|diagram|page|plan` → pane names); unknown routes show the path. Alternative: an object `{ route, label }` set by the agent — rejected because the label would be agent-authored text rendered as a link.

**D2. `item.link` is a plain mutation, no confirmation.** Linking is not destructive and the do-not list forbids confirmations on non-destructive tools. It leaves a decision note so the card's history shows who linked what.

**D3. Seed as a stored tracker plus metadata.** The generator emits exactly what `deserialize` reads, with `generatedAt`/`sources` as extra keys the codec ignores. Import is `fetch("/seed/handoff.json")` after mount when `localStorage.getItem(STORAGE_KEY) === null`, then `hydrate`. An empty stored tracker (after Reset) means the person chose empty; the button covers that case. Alternative: bundling the JSON into the client — rejected, the file would be in the JS chunk and stale relative to the public file.

**D4. Status from task checkboxes and the archive folder.** `tasks.md` counts `- [x]`/`- [ ]`; `openspec/changes/archive/<date>-<name>/` marks done. No OpenSpec CLI call at generation time (the file format is stable and the CLI's JSON is not needed). Priority map and app map live in the script, not in `.openspec.yaml`, so OpenSpec's validation is untouched.

**D5. Same key, same codec, one new optional field.** `handoff-tracker:v1` stays; `readItem` defaults `app` to null. A visitor who used the current deployment's `/tracker` on this origin sees their items, not the seed, which is what "their tracker" should mean; "Load the build plan" is one click away.

**D6. The checks become `test/tracker/model.test.ts`.** The prototype's check script walks every transition; the same walk runs under vitest with `describe` per lifecycle so a failure names the requirement.

**D7. Tools tests use the library's fake.** `installFakeModelContext({ preset: "chrome152" })` per test, render `<TrackerTools>` inside the providers, call `document.modelContext.executeTool` through the fake, and read the store. Scope tests flip the sample between review/no-review and assert the listed names; the sticky-shim case uses the `chatgpt` preset and expects `SCOPE_INACTIVE`.

## Tools

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| tracker.snapshot | root | reads (untrusted) | no | |
| item.create | root | writes | no | |
| item.claim | root | writes | when the item is the person's | |
| item.progress | root | writes | no | |
| item.request_review | root | writes | no | |
| item.block | root | writes | no | |
| item.reprioritize | root | writes | always (consequential) | |
| item.link | root | writes | no | |
| tracker.archive_done | root | writes (destructive) | always, unless nothing is done | |
| sprint.start | root, declarative form | writes on the person's Start | the person presses Start | |
| review.approve | review (while ≥1 in review) | writes | always (consequential) | |
| review.request_changes | review | writes | no | |
| blocked.list | blocked (while ≥1 blocked) | reads (untrusted) | no | |
| blocked.unblock | blocked | writes | no | |
| item.close | — | — | — | withheld: closing stays human |
| item.reopen | — | — | — | withheld: reopening stays human |
| tracker.load_seed | — | — | — | withheld: seeding stays human |

Counts on the native client: 10 at load (9 + `item.link`), 14 with the sample.

## Storage

`handoff-tracker:v1` — `{ items, sprint, revision, nextId, nextNoteId }`; `Item` gains `app: string | null` (missing → null). Seed at `public/seed/handoff.json`, same shape plus `generatedAt`, `sources`.

## Third-party packages

No new runtime dependency. Dev: none beyond `site-shell`'s (vitest 4 MIT, jsdom 27 MIT, @testing-library/react 16.3 MIT). Library: `react-model-context` (MIT, vendored) — `useSnapshotTool`, `useWebMCPTools`, `ToolScope`, `useModelContextSupport`, `declined`, `defineSchema`, `ConfirmationHost`, `useTouched`, `useAgentPresence`; `react-model-context/jsx` — `useAgentSubmit`; `react-model-context/panel` — `AgentPanel`, `PanelCatalog`; `model-context/testing` — the fake.

## Risks / Trade-offs

- [The panel's tool count now includes `item.link`, changing the README numbers] → the README states 10/14 and the tests assert them.
- [Seed goes stale as changes progress] → `bun run seed` is a one-liner; the qa-drivers checklist runs it before every deploy; the file shows `generatedAt` in the how-to.
- [A returning visitor never sees the seed] → the empty state and the header menu offer it; the how-to says so.
- [Fragment routes that Kickoff does not implement yet] → labels fall back to the pane name; the link still lands on `/kickoff`.
- [Chrome's declarative form blocks page JS on `executeTool`] → nothing in the page calls `sprint.start`; the panel's console marks form tools as not runnable from the page.

## Migration Plan

Lands as `/` replacing the shell's placeholder; no data migration (the codec tolerates the old shape). Rollback: the placeholder page.

## Open Questions

- Whether the workers strip should list the seed's "Claude Code" assignee before any call was made in the tab (it will, since the state has seen it) — acceptable, and it reads as intended: the machine agent is a worker on this plan.

## Deviations

- 2026-08-29 (3.2, settled in review): a blocked card offers Note and Unblock but not Close. The tracker-ui scenario "Buttons on a blocked item" listed Close, while the transition table allows close only from inbox, in progress, in review or approved — and the same requirement's headline is that the card's buttons are the transitions `validate` allows. The table won, so the scenario now reads Note and Unblock; unblocking first puts the item where Close applies.
- 2026-08-29 (5.1): the machine-agent proof drove `document.modelContext.executeTool` over CDP from outside the page (Chrome 152 with WebMCP on, a browser the agent runs headless) rather than Puppeteer's `page.webmcp`. `qa-drivers` has not landed its driver yet, and the prototype's own script is not run from this repository. The path proved is the same one a coding agent in a terminal takes — a process outside the page calling the tab's registered tools — and it produced the counts and the read-back the task names: 10 tools at load, 14 with the sample, `item.claim` then `item.progress` as "Claude Code", the machine chip at 2 and the card signed by it. `qa-drivers` still owns the `page.webmcp` run before the deploy.
