# plan-surface Specification

## Purpose
The Plan pane of the Kickoff room: the launch week's calendar, where the agent finds time and adds or moves events while the person drags them, and where inviting people stays with the person.

## Requirements

### Requirement: plan.get reads the week
`plan.get` SHALL take no arguments, carry `readOnlyHint: true` and `untrustedContentHint: true`, and return `{ revision, range: { start, end }, workingHours, timezone, events: [{ id, title, start, end, weekday, durationMinutes, by }], withheld }` for the visible week, times as local ISO 8601 without offset, sorted by start.

#### Scenario: Human drag visible to the next read
- **GIVEN** the person dragged "Launch review" from Thursday 15:00 to Friday 11:00
- **WHEN** an agent calls `plan.get`
- **THEN** that event's `start` is Friday 11:00 and `weekday` is "Friday"

### Requirement: plan.find_free_slot lists open windows
`plan.find_free_slot` SHALL take `{ durationMinutes? (5-480, default 60), from?, days? (1-14, default 5), limit? (1-20, default 5) }`, carry `readOnlyHint: true`, and return `{ ok: true, slots: [{ start, end, weekday, minutes }], count }` for windows inside working hours (Mon-Fri 09:00-18:00) that fit the duration, chronologically; an unparseable `from` SHALL return `INVALID_INPUT`.

#### Scenario: Thursday afternoon
- **GIVEN** Thursday holds one event 11:00-12:30
- **WHEN** an agent calls `plan.find_free_slot` with `{ durationMinutes: 60, from: <Thursday>, days: 1 }`
- **THEN** the slots are 09:00-11:00 and 12:30-18:00

### Requirement: plan.add_event adds without overlapping
`plan.add_event` SHALL take `{ title (1-120), start, end?, durationMinutes? (default 60), allowOverlap?, as? }`, carry `readOnlyHint: false`, refuse an overlap with `{ ok: false, error: { code: "CONFLICT" }, conflicts }` unless `allowOverlap`, otherwise add the event with `by`, record the edit, highlight it and return `{ ok: true, event, overlapping, revision }`; an end before or at the start SHALL return `INVALID_INPUT`.

#### Scenario: Add the launch review
- **WHEN** an agent calls `plan.add_event` with `{ title: "Launch review", start: <Thursday 15:00>, durationMinutes: 45 }`
- **THEN** the event is on Thursday 15:00-15:45, marked as the agent's, and glows

#### Scenario: Conflict refused
- **WHEN** the requested time overlaps "Roadmap planning"
- **THEN** nothing is added and the result lists that event under `conflicts`

### Requirement: plan.move_event keeps duration
`plan.move_event` SHALL take `{ id, start, end?, allowOverlap?, as? }`, carry `readOnlyHint: false`, move the event keeping its duration unless `end` is given, refuse overlaps as `plan.add_event` does, record the edit, highlight it and return `{ ok: true, event, previous }`; an unknown id SHALL return `NOT_FOUND`.

#### Scenario: Move to Friday
- **WHEN** an agent moves `e7` to Friday 11:00
- **THEN** the event ends Friday 11:45 and `previous` carries the Thursday times

### Requirement: plan.delete_event asks first
`plan.delete_event` SHALL take `{ id, as? }`, carry `readOnlyHint: false` and `consequentialHint: true`, confirm with the person showing the event and its time, and on confirmation remove it and return `{ ok: true, removed }`; a decline SHALL return the decline failure with the reason and change nothing; an unknown id SHALL return `NOT_FOUND` without asking.

#### Scenario: Declined
- **WHEN** the person declines with "we still need the standup"
- **THEN** the event stays and the result carries "we still need the standup"

### Requirement: Scheduling the review is a form the person submits
The pane SHALL carry a declarative form `plan.schedule_review` with `title` (default "Launch review"), `day` (Mon-Fri) and `time` fields; an agent's submit SHALL fill the fields and answer `{ ok: true, filled: true }` without adding; the person's submit SHALL add the event as theirs. On clients without declarative forms the button SHALL still work for the person.

#### Scenario: Agent fills, person schedules
- **WHEN** an agent submits `{ title: "Launch review", day: "Thursday", time: "15:00" }` and the person presses Schedule
- **THEN** the fields show those values before the press and `plan.get` lists the event with `by` the person after it

### Requirement: Invitations and clearing stay human
No tool SHALL send invitations or clear the week; the panel SHALL list `plan.send_invites` and `plan.clear_week` as withheld with their reasons.

#### Scenario: Withheld listed
- **WHEN** the panel opens
- **THEN** both names appear under withheld and neither is in `getTools()`

### Requirement: The plan summarises itself for the room
The surface's summary SHALL be `{ events: [{ id, title, start }] }` with at most 50 events.

#### Scenario: Summary in the snapshot
- **WHEN** `kickoff.snapshot` runs after the sample loads
- **THEN** `surfaces.plan.events` has three entries

### Requirement: The week is the current week and persists
The visible week SHALL start on the Monday of the week the room is opened; events SHALL be saved to `surfaces.plan.events` as ISO strings within 300 ms of a change and restored on load; the sample launch SHALL place three events relative to that week.

#### Scenario: Reload
- **WHEN** the person reloads after adding and dragging events
- **THEN** the same events are shown at their moved times

### Requirement: The calendar loads lazily in the browser only
The react-big-calendar bundle SHALL load after the room's first paint and never on the server; before it is ready the tools answer as `kickoff-surface-contract` requires.

#### Scenario: Before ready
- **WHEN** `plan.add_event` is called before the calendar mounted
- **THEN** the result code is `NOT_READY`
