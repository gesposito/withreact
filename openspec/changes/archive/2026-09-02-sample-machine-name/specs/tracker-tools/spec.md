## MODIFIED Requirements

### Requirement: tracker.snapshot
`tracker.snapshot({})` SHALL return the revision, the total, counts per status, the lanes in display order, the items per status in queue order as item views, the sprint (name, minutes, startedAt, endsAt, remainingSeconds, over) or null, the human, the browser's agent, the workers with how many open items each holds, and the withheld tool names.

#### Scenario: Snapshot of the sample
- **GIVEN** the sample is loaded
- **WHEN** `tracker.snapshot({})` runs
- **THEN** `total` is 8, `byStatus.review` has one item, `workers` includes `Coding agent` holding 1, and `withheld` is `["item.close", "item.reopen", "tracker.load_seed"]`
