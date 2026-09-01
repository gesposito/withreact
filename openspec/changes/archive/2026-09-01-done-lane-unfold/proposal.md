## Why

The build plan the tracker seeds is finished: every change of both repositories is archived, so "Load the build plan" fills the queue with done items only, and the done lane folds all of them behind its count. A judge who loads the plan sees "0 open · 16 done" over an empty board. The fold was designed for a queue with open work above it; a queue with none has to draw its finished cards.

## What Changes

- Until the person folds or unfolds it, the done lane follows the open count: unfolded while no item is open, folded behind its count otherwise.
- Once the person toggles the lane, their choice holds while the queue is on screen, whatever the count does.
- Nothing else in the queue moves: lane order, the Archive control, the summary line and the composer stay as they are.

## Non-goals

- Remembering the fold across visits or tabs; the fold is not stored.
- Changing what the done lane holds, how items get there, or the `tracker.archive_done` tool.

## Demo beat

The person presses "Load the build plan" on the finished project: sixteen done cards appear at once, the ones built on this site linking to the app where the work happened, instead of a count with nothing under it.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `tracker-ui`: "Queue in lanes" — the done lane starts unfolded when no item is open and follows the open count until the person toggles it.

## Impact

- Changed: `src/tracker/components/Queue.tsx`, `test/tracker/queue.test.tsx`.
- No new dependency, no storage, no tool change.
