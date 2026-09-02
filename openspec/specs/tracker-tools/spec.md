# tracker-tools Specification

## Purpose
The tools the tracker exposes to the browser's agent and to machine agents: what each takes and returns, which ask the person, which exist only in a scope, which are withheld, and how a call is attributed.

## Requirements

### Requirement: Mutations validate first and answer typed errors
Every mutating tool SHALL run the model's `validate` before changing anything and SHALL return `{ ok: false, error: { code, message } }` with the verdict's code (`NOT_FOUND`, `INVALID_TRANSITION`, `INVALID_INPUT`) instead of throwing; a schema violation SHALL come back as `INVALID_INPUT`.

#### Scenario: Progress on a done item
- **GIVEN** `t6` is done
- **WHEN** `item.progress({ id: "t6", text: "x" })` runs
- **THEN** the result is `{ ok: false, error: { code: "INVALID_TRANSITION", … } }` and the tracker is unchanged

### Requirement: Single-item results
Every accepted single-item mutation SHALL return `{ ok: true, item, summary, revision }` where `item` is the item view (fields plus the latest note and the note count, without the thread), `summary` is one line `t4 · P1 · In progress · <title> · <assignee>`, and `revision` is the tracker's; the call SHALL wait for the page to commit and SHALL mark the item as touched.

#### Scenario: Result after claim
- **WHEN** `item.claim({ id: "t4" })` succeeds
- **THEN** the result's `item.status` is `in_progress`, `summary` starts with `t4 · `, and the call's touched ids are `["t4"]`

### Requirement: Annotations
`tracker.snapshot` and `blocked.list` SHALL carry `readOnlyHint: true` and `untrustedContentHint: true`; every other tool SHALL carry an explicit `readOnlyHint: false`; `item.reprioritize`, `tracker.archive_done` and `review.approve` SHALL also carry `consequentialHint: true`.

#### Scenario: Write is explicit
- **WHEN** the registered descriptors are listed
- **THEN** every mutating tool's annotations include `readOnlyHint: false`

### Requirement: Attribution with `as`
Every mutating tool but `tracker.archive_done` SHALL accept an optional `as` (1–60 characters); when present the call SHALL be attributed to a machine actor of that name, otherwise to the browser's agent named after the registry's client (`Chrome`, `ChatGPT`, else `Agent`).

#### Scenario: Machine claim
- **WHEN** `item.claim({ id: "t4", as: "Claude Code" })` succeeds
- **THEN** `t4` is assigned to `{ kind: "machine", name: "Claude Code" }`

#### Scenario: Browser agent on the native client
- **GIVEN** the registry's client is `chrome-native`
- **WHEN** `item.progress({ id: "t1", text: "x" })` runs
- **THEN** the note is signed by `{ kind: "agent", name: "Chrome" }`

### Requirement: tracker.snapshot
`tracker.snapshot({})` SHALL return the revision, the total, counts per status, the lanes in display order, the items per status in queue order as item views, the sprint (name, minutes, startedAt, endsAt, remainingSeconds, over) or null, the human, the browser's agent, the workers with how many open items each holds, and the withheld tool names.

#### Scenario: Snapshot of the sample
- **GIVEN** the sample is loaded
- **WHEN** `tracker.snapshot({})` runs
- **THEN** `total` is 8, `byStatus.review` has one item, `workers` includes `Coding agent` holding 1, and `withheld` is `["item.close", "item.reopen", "tracker.load_seed"]`

### Requirement: item.create
`item.create({ title, detail?, priority?, app?, as? })` SHALL add an unassigned inbox item created by the caller, priority 2 by default, and return the single-item result.

#### Scenario: Create with defaults
- **WHEN** `item.create({ title: "Add a retry" })` runs
- **THEN** the new item is in the inbox, P2, unassigned, created by the caller, and the result's `item.id` is the next id

### Requirement: item.claim asks only when the item is the person's
`item.claim({ id, as? })` SHALL take the item onto the caller's desk; when the item is assigned to the human it SHALL first ask the person with a title "<caller> wants to take <id> from you" and a diff, and a decline SHALL return `{ ok: false, error: { code: "DECLINED", message, reason } }`; taking an item another agent holds SHALL not ask and SHALL leave the takeover note; the result SHALL carry `previousAssignee`.

#### Scenario: Declined with a reason
- **GIVEN** `t1` is assigned to You
- **WHEN** Chrome calls `item.claim({ id: "t1" })` and the person declines with "finishing it now"
- **THEN** the result is `DECLINED` with `reason` "finishing it now" and `t1` is still Yours

#### Scenario: Takeover from another agent does not ask
- **GIVEN** `t2` is assigned to ChatGPT
- **WHEN** Chrome calls `item.claim({ id: "t2" })`
- **THEN** no confirmation is requested and `t2` is Chrome's with a "Taken over from ChatGPT" note

### Requirement: item.progress, item.request_review, item.block
`item.progress({ id, text, as? })` SHALL append a progress note; `item.request_review({ id, summary, as? })` SHALL move an in-progress item to in review with the summary as a review note; `item.block({ id, reason, as? })` SHALL block the item with the reason. None SHALL ask the person.

#### Scenario: Request review turns the review scope on
- **GIVEN** no item is in review
- **WHEN** `item.request_review({ id: "t1", summary: "ready" })` succeeds
- **THEN** `t1` is in review and `review.approve` and `review.request_changes` are listed

### Requirement: item.reprioritize is the person's decision
`item.reprioritize({ id, priority, as? })` SHALL ask the person ("Raise/Lower <id> to P<n> · <title>?") and, on confirmation, SHALL apply the change as the human's with a decision note naming the proposer, returning the single-item result plus `proposedBy`; a decline SHALL return `DECLINED` with the reason.

#### Scenario: Confirmed by the person
- **WHEN** Chrome calls `item.reprioritize({ id: "t5", priority: 1 })` and the person confirms
- **THEN** `t5` is P1, its last note reads "Priority P3 → P1 · asked by Chrome" signed by You, and the result's `proposedBy` is Chrome

### Requirement: tracker.archive_done
`tracker.archive_done({})` SHALL return `{ ok: true, removed: 0, ids: [], revision, unchanged: true }` at once when nothing is done; otherwise it SHALL ask the person with the list of done items and "no undo", and on confirmation SHALL remove those of the listed items that are still done — never one closed while the dialog was open, nor one reopened since — returning `{ ok: true, removed, ids, revision }` naming exactly the items it removed, or the unchanged shape when none of the listed items is left to remove.

#### Scenario: Nothing to archive
- **GIVEN** no item is done
- **WHEN** `tracker.archive_done({})` runs
- **THEN** no confirmation is requested and `removed` is 0

#### Scenario: Closed while the dialog was open
- **GIVEN** `tracker.archive_done({})` has asked about `t1` alone
- **WHEN** the person closes `t2` on its card and then confirms
- **THEN** `t2` stays on the tracker, only `t1` is removed and the result's `ids` are `["t1"]`

### Requirement: review scope
`review.approve({ id, as? })` and `review.request_changes({ id, text, as? })` SHALL be registered only while at least one item is in review (on the native client they are unregistered otherwise; on the sticky shim they stay registered and answer `SCOPE_INACTIVE`). Approve SHALL ask the person and apply as the human's decision naming the proposer; request changes SHALL move the item back to in progress keeping its assignee.

#### Scenario: Approve declined
- **GIVEN** `t2` is in review
- **WHEN** Chrome calls `review.approve({ id: "t2" })` and the person declines with "check the imports first"
- **THEN** the result is `DECLINED` with that reason and `t2` is still in review

#### Scenario: Scope off on the native client
- **GIVEN** no item is in review on the native client
- **WHEN** the tools are listed
- **THEN** neither `review.approve` nor `review.request_changes` is listed

### Requirement: blocked scope
`blocked.list({})` and `blocked.unblock({ id, text, as? })` SHALL be registered only while at least one item is blocked. `blocked.list` SHALL return, most urgent first, each blocked item's view plus its whole note thread, `blockedSince`, `blockedForMs` and `afterUnblock` (`in_progress` or `inbox`); `blocked.unblock` SHALL clear the block with the note.

#### Scenario: List carries the thread
- **GIVEN** `t3` is blocked with two notes
- **WHEN** `blocked.list({})` runs
- **THEN** its entry has `thread` of length 2, a numeric `blockedForMs` and `afterUnblock` `in_progress`

### Requirement: sprint.start is a declarative form
`sprint.start` SHALL be a declarative form tool on the header's sprint form with fields `name` (required, ≤60) and `minutes` (1–480): an agent's call fills the fields and stays pending until the person presses Start, which answers `{ ok: true, name, minutes, endsAt }`; invalid fields SHALL answer `INVALID_INPUT`. A human submit SHALL start the sprint at once.

#### Scenario: Agent fills, person starts
- **WHEN** an agent calls `sprint.start({ name: "Sprint 43", minutes: 45 })` and the person presses Start
- **THEN** the call resolves with `name` "Sprint 43", `minutes` 45 and a numeric `endsAt`, and the header shows the running clock

### Requirement: Withheld tools
`item.close`, `item.reopen` and `tracker.load_seed` SHALL never be registered; the snapshot and the panel SHALL list them as withheld with the reason they stay the person's.

#### Scenario: Never registered
- **WHEN** the tools are listed with the sample loaded
- **THEN** no tool named `item.close`, `item.reopen` or `tracker.load_seed` is present

### Requirement: Tool counts
With an empty tracker the page SHALL register 10 tools (the snapshot, seven `item.*` including `item.link`, `tracker.archive_done`, `sprint.start`); with the sample loaded on the native client it SHALL register 14; a scope SHALL register and unregister as items move.

#### Scenario: Counts on the native client
- **GIVEN** the native client
- **WHEN** the page loads empty, then the sample is loaded
- **THEN** 10 tools are listed, then 14
