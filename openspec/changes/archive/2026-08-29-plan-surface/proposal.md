## Why

"Schedule the launch review for Thursday" closes the headline beat with a fourth artifact in a fourth editor, and the person dragging that event is the cleanest proof that reads are live. This is the stretch surface: it ships only if the three core surfaces are done, and the room is complete without it.

**Stretch change**: build after `brief-surface`, `diagram-surface` and `page-surface` are closed.

## What Changes

- The Plan surface for the Kickoff room, conforming to `kickoff-surface-contract`: a react-big-calendar week view with drag and drop, anchored on the current week, rendered client-only, events stored in `surfaces.plan`.
- Tools: `plan.get` (read), `plan.find_free_slot` (read), `plan.add_event`, `plan.move_event`, `plan.delete_event` (asks).
- One declarative form `plan.schedule_review`: the agent fills title, day and time; the person presses Schedule.
- Withheld: `plan.send_invites` ("inviting people stays human") and `plan.clear_week` ("a whole week is never one call").
- Summary for `kickoff.snapshot`: events with id, title and start.

## Capabilities

### New Capabilities
- `plan-surface`: the Plan pane, its five tools, its form, its summary and its persistence.

### Modified Capabilities
- none

## Impact

- New dependencies: react-big-calendar 1.20.0, date-fns 4.4.0 (MIT).
- Adds `surfaces.plan` to `kickoff:v1`; adds a fourth pane to the default layout.
- Depends on `kickoff-room`.

## Non-goals

- No invitations, attendees, reminders, time zones beyond the browser's, recurring events, or month view.
- Not a booking or scheduling product: the plan is the launch week's few events.

## Demo beat

The agent calls `plan.find_free_slot` for Thursday, adds "Launch review" at 15:00; it glows. The person drags it to Friday; the agent's next `plan.get` shows Friday and it says so. The Schedule form sits filled by the agent, waiting for the person's press.
