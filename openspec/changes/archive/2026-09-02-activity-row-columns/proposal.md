## Why

The activity drawer's row is a six-cell grid (time, status, tool, caller, message, duration) laid out on five columns, so the sixth cell wraps and the message cell — the one that carries `you said: "…"` after a decline — lands in the narrow duration slot and is ellipsised. The decline reason reaching the agent is one of the entry's arguments, and the person cannot read it in the page (seen while recording the demo on 2026-09-01).

## What Changes

- `.call` declares one column per cell: time, status, tool, caller, the message as the wide column, duration.
- A test pins the column count to the cell count, so the row cannot silently wrap again.

## Non-goals

- Restyling the drawer; changing what a row shows or the order of its cells.
- The narrow layout below 1200px, which already stacks the row.

## Demo beat

The person declines with "I am mid-way through this one"; the drawer's row shows the whole sentence beside the tool name, and the agent's next message quotes it.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `site-shell`: "Shared activity drawer" gains the scenario that a declined call's reason is readable in its row.

## Impact

- Changed: `src/app/globals.css` (`.call`), `test/activity-drawer.test.tsx`, `src/tracker/components/activity.tsx` and `test/tracker/app.test.tsx` (the tracker's formatter repeated the touched ids the shared drawer already renders, spending the message cell's width on them twice).
