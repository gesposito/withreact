# tracker-state Specification

## Purpose
The tracker's model: what an item is, who can act on it, which moves are allowed from each status, how the state is validated, reduced and persisted, and the sample that fills an empty tracker.

## Requirements

### Requirement: Statuses, lanes and priorities
An item SHALL be in exactly one of six statuses — inbox, in progress, in review, blocked, approved, done — and SHALL have a priority of 1 (urgent), 2 (normal) or 3 (low). The queue order SHALL be lane order (in progress, in review, blocked, inbox, approved, done), then priority ascending, then creation time, then id.

#### Scenario: Queue order
- **GIVEN** an inbox P1 item created first, an in-progress P3 item, and a done P1 item
- **WHEN** the queue is sorted
- **THEN** the order is in-progress P3, inbox P1, done P1

### Requirement: Actors
Every creator, assignee and note author SHALL be an actor with a kind — human, agent, machine — and a name. The human SHALL be labelled "You"; an agent or machine actor SHALL be labelled by its name, or by its kind when the name is blank. Two actors with the same kind and label SHALL count as the same worker.

#### Scenario: Blank machine name
- **WHEN** a machine actor with name "  " is labelled
- **THEN** the label is "Machine"

#### Scenario: Same worker
- **WHEN** `{ kind: "agent", name: "Chrome" }` and `{ kind: "agent", name: "Chrome" }` are compared
- **THEN** they are the same actor

### Requirement: Items and notes carry stable ids
Item ids SHALL be `t<n>` and note ids `n<n>`, each from a counter that only increases and survives reloads; a note SHALL record its author, time, text and kind (progress, review, block, unblock, decision).

#### Scenario: Ids after reload
- **GIVEN** a stored tracker whose highest item id is `t12` and whose stored counter says 5
- **WHEN** it is read back
- **THEN** the next created item is `t13`

### Requirement: Allowed transitions
Each item action SHALL be allowed only from these statuses: claim from inbox or in progress; release from in progress; progress from any status but done; request review from in progress; approve and request changes from in review; block from inbox, in progress or in review; unblock from blocked; reprioritize from any status but done; close from inbox, in progress, in review or approved; reopen from done. An action from any other status SHALL be refused with `INVALID_TRANSITION` and a message naming the item's status and the statuses the action needs.

#### Scenario: Claim a blocked item
- **GIVEN** `t3` is blocked
- **WHEN** claim is validated for `t3`
- **THEN** the verdict is `INVALID_TRANSITION` with a message saying `t3` is blocked and claim needs inbox or in progress

#### Scenario: Every transition from every status
- **WHEN** every item action is validated from every status
- **THEN** the verdict is `ok` exactly for the statuses listed above and `INVALID_TRANSITION` for the rest

### Requirement: Validation codes and input rules
`validate` SHALL answer `NOT_FOUND` for an unknown item id (naming `tracker.snapshot` as where ids come from), `INVALID_INPUT` for a blank title, sprint name, text, summary or reason, and `INVALID_TRANSITION` for claiming an item already assigned to the same actor, releasing an item with no assignee, or reprioritizing to the priority the item already has.

#### Scenario: Unknown id
- **WHEN** progress is validated for `t99` on a tracker without it
- **THEN** the verdict is `NOT_FOUND`

#### Scenario: Same priority
- **GIVEN** `t5` is P2
- **WHEN** reprioritize to 2 is validated
- **THEN** the verdict is `INVALID_TRANSITION`

### Requirement: Reducer is pure and revisioned
`reduce` SHALL return the same state object for any action `validate` refuses, and for every accepted change SHALL return a new state with `revision` incremented by one and the touched item's `updatedAt` set to the action's time.

#### Scenario: Refused action leaves the state
- **WHEN** an action with verdict `INVALID_TRANSITION` is reduced
- **THEN** the returned state is the same object and the revision is unchanged

### Requirement: Claim, release, review and block semantics
Claim SHALL set the item in progress and assigned to the actor, leaving a decision note "Taken over from <previous>" when it replaces an assignee and no note from the inbox. Release SHALL return the item to the inbox unassigned. Request review SHALL move it to in review with a review note; request changes SHALL move it back to in progress keeping the assignee. Block SHALL set the status, the reason and a block note; unblock SHALL clear the reason and return the item to in progress when it has an assignee, to the inbox otherwise.

#### Scenario: Takeover note
- **GIVEN** `t1` is in progress and assigned to You
- **WHEN** Chrome claims it
- **THEN** `t1` is assigned to Chrome and its last note is a decision "Taken over from You" by Chrome

#### Scenario: Unblock without assignee
- **GIVEN** `t4` is blocked and unassigned
- **WHEN** it is unblocked
- **THEN** it is in the inbox with no blocked reason and an unblock note

### Requirement: Decisions are the human's and name the proposer
Approve and reprioritize SHALL record a decision note by the acting actor; when the action carries `askedBy`, the note text SHALL end with "· asked by <proposer>" while the note's author stays the actor.

#### Scenario: Approval asked by an agent
- **WHEN** approve is reduced with `by` You and `askedBy` Chrome
- **THEN** the item is approved and its last note is "Approved · asked by Chrome" signed by You

### Requirement: Close, reopen and archive
Close SHALL set done with `closedAt` and a decision note "Closed"; reopen SHALL return the item to the inbox unassigned with "Reopened"; archive-done SHALL remove every done item and leave the state untouched when there is none.

#### Scenario: Archive with nothing done
- **GIVEN** no item is done
- **WHEN** archive-done is reduced
- **THEN** the same state object is returned

### Requirement: Sprint
Start-sprint SHALL record a name, a start time and whole minutes clamped to 1–480; end-sprint SHALL clear it. Remaining time SHALL be zero once the clock ran out and null between sprints.

#### Scenario: Clamped minutes
- **WHEN** a sprint starts with 900 minutes
- **THEN** the stored sprint has 480 minutes

### Requirement: Persistence is tolerant
The tracker SHALL be stored under `handoff-tracker:v1` without the `hydrated` flag; reading SHALL drop any item lacking an id, title, valid status or creator, keep only the first item carrying a given id, default missing fields, clamp a stored sprint's minutes to the bounds the reducer applies, recompute counters from the highest ids, and yield an empty tracker for malformed input. Storage errors SHALL be ignored (the in-memory tracker keeps working).

#### Scenario: Malformed input
- **WHEN** `"{not json"` is read
- **THEN** the result is null and the tracker starts empty

#### Scenario: Round trip
- **WHEN** the sample is serialized and read back
- **THEN** every item, note and the counters are equal

### Requirement: Hydration after mount
The first client render SHALL match the server's (an empty, unhydrated tracker); the stored tracker SHALL be read after mount and every later change SHALL be written back.

#### Scenario: Stored tracker appears after mount
- **GIVEN** localStorage holds a tracker with two items
- **WHEN** the page mounts
- **THEN** the first render shows no queue and the next shows two items

### Requirement: Workers and holdings
`seenActors` SHALL list every distinct creator, assignee and note author in order of first appearance; the items an actor holds SHALL be the open items assigned to it.

#### Scenario: Holdings exclude done
- **GIVEN** a machine actor is assigned one in-progress and one done item
- **WHEN** its holdings are counted
- **THEN** the count is 1

### Requirement: Sample tracker
Loading the sample SHALL produce eight items across every status with notes by the human, the browser's agent (named after the client) and a machine agent "Coding agent".

#### Scenario: Sample shape
- **WHEN** the sample is loaded with agent name "Chrome"
- **THEN** there are 8 items, one in review assigned to Chrome, one blocked, one done and one approved assigned to Coding agent
