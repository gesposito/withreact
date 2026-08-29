## Context

See proposal.md. The prototype proved the five tools on react-big-calendar 1.20 with date-fns 4; it kept events in component state anchored to a fixed week. In the room the events live in the room store, the week is the current one, and the tools sit behind an adapter (kickoff-room D1). Stretch: built last.

## Goals / Non-Goals

**Goals:** the prototype's tools inside the contract; a live week; the schedule form as the pane's human press.

**Non-Goals:** attendees, invites, reminders, month view, time-zone selection.

## Decisions

- **Events in the room store, not in the calendar.** `surfaces.plan.events` is the source; the adapter is a thin view over the store (`events()`, `add`, `move`, `remove`, `highlight`) and the calendar re-renders from it. Tests need no calendar at all; the drag handler dispatches `move` into the store.
- **Current week.** `weekStart = startOfWeek(now, { weekStartsOn: 1 })` computed once per load; sample events are placed at day offsets so the demo works any week through the judging window.
- **Pure scheduling helpers.** `freeSlots`, `overlaps`, `parseWhen` as pure functions unit-tested from the prototype's cases.
- **Drag and drop addon.** `react-big-calendar/lib/addons/dragAndDrop` with the CJS default-import unwrap from the prototype; `draggableAccessor` always true; resizing enabled.
- **Form.** `<form toolname="plan.schedule_review">` with `title`, `day` (select), `time` (input type=time), `useAgentSubmit`; agent submits fill only; the person's submit dispatches `add` with `by: person`.
- **Lazy view.** `next/dynamic(() => import("./PlanView"), { ssr: false })`; calendar CSS imported in the View; loaded last.

## Tools

| name | scope | reads/writes | confirms | withheld |
|---|---|---|---|---|
| plan.get | always | reads (untrusted) | no | - |
| plan.find_free_slot | always | reads | no | - |
| plan.add_event | always | writes | no | - |
| plan.move_event | always | writes | no | - |
| plan.delete_event | always | writes, destructive | yes | - |
| plan.schedule_review | form (Chrome) | agent fills, person adds | human press | - |
| plan.send_invites | - | - | - | yes, "inviting people stays human" |
| plan.clear_week | - | - | - | yes, "a whole week is never one call" |

## Storage

`kickoff:v1` → `surfaces.plan = { events: [{ id, title, start: ISO, end: ISO, by }], seq: number }`.

## Third-party packages

| package | version | license |
|---|---|---|
| react-big-calendar | 1.20.0 | MIT |
| date-fns | 4.4.0 | MIT |
| @types/react-big-calendar (dev) | 1.16.3 | MIT |

## Risks / Trade-offs

- [Scheduling is a judge's own demo topic] → one pane of four, framed as the launch week, never a booking flow.
- [Fourth editor chunk] → loaded last; the room's default layout without Plan is 2x1 + 1 wide.
- [Time parsing across locales] → local ISO without offset in and out; `parseWhen` rejects anything else with INVALID_INPUT.

## Deviations

- **2026-08-29 (task 3.1) — the week view carries no toolbar.** react-big-calendar
  draws a toolbar that navigates to other weeks, and `plan.get` reports the range
  of the week the person is looking at. A pane that could be navigated out of the
  launch week would answer for a week nothing else in the room knows about, so
  `toolbar={false}` and the pane stays on the Monday it opened on. `plan.get`
  answers with the events inside that range; the pane's summary carries every
  event it holds, so `kickoff.snapshot` hides none of them.
- **2026-08-29 (task 3.1) — the events live in the pane's own store, not in the
  calendar.** react-big-calendar draws the list it is handed rather than holding
  one, so `surfaces.plan` is fed from a small external store the tools write, the
  drop handler writes and the calendar renders from — the seam the other three
  panes get from their editors' own documents.
- **2026-08-29 (task 4.2) — Chrome 152 answers the declarative form's own call
  with the person's press.** A call on `plan.schedule_review` over the DevTools
  domain fills the fields and then stays open until a submit reaches the form,
  and Chrome marks that submit as the agent's. So the first press answers the
  agent's call with `{ ok: true, filled: true }` and books nothing, and the
  person's own press — with no call open — is the one that books. The driver run
  walks both presses; the spec's requirement is unchanged, and the vitest test
  proves the two submits apart from each other.
