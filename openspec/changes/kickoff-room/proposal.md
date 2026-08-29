## Why

The entry needs one product whose wow is a chain, not a single embed: one instruction, four artifacts landing in four real editors while the person keeps working. Kickoff is that room; Tandem and Handoff show the patterns one at a time, Kickoff shows them composed. This change builds the room; each surface is its own change.

## What Changes

- New route `/kickoff`: one pane per surface, draggable and resizable from the pane header, a header with the launch name, the focused pane and the WebMCP status, a footer naming every editor and its license.
- The surface contract every pane implements: an eagerly mounted Tools part (the whole tool set registers in one tool-set change), a lazily loaded client-only View, an adapter between them (what tests fake), a `summary()` for the room snapshot, a selection state driving the surface's selection scope, and `highlight(ids)` for the agent's marks.
- `kickoff.snapshot`: the read-only, untrusted read of the whole room, with a revision that moves on every mutation from any caller. `kickoff.focus_pane`: the agent points at a pane before it edits.
- Persistence in `kickoff:v1`, the empty room with "Load the sample launch", "Start over" (human, confirmed), the panel catalog with a group per surface and the withheld list (`page.publish`, `diagram.export`, `plan.send_invites`, `kickoff.reset`), the room's confirm dialog (decline first, reason relayed), and the machine-actor `as` argument on every mutating tool.
- Surfaces: `brief-surface`, `diagram-surface`, `page-surface` are the core; `plan-surface` is stretch.

## Capabilities

### New Capabilities
- `kickoff-surface-contract`: eager tools, lazy view, adapter readiness, live reads, agent marks, `as`, selection scope, confirm on destructive tools.
- `kickoff-room`: the route, pane layout, focus model, persistence, sample launch, start over, panel catalog, confirm dialog, budget, attribution.
- `kickoff-snapshot`: the cross-surface read and its revision.

### Modified Capabilities
- none

## Impact

- New dependency: react-grid-layout 2.2.4 (MIT); editors arrive with their surface changes.
- New localStorage key `kickoff:v1`; nothing leaves the tab.
- Panel and confirmation come from the vendored `react-model-context`; the room reuses the site shell's dialog and test setup where they exist.
- README gains an attribution section.

## Non-goals

- No server, no sharing over the network, no cross-tab sync, no accounts.
- No React Flow pane, no second standalone embed page; Excalidraw is one pane of four.
- Not a dashboard framework: the contract serves these four panes.

## Demo beat

A half-written brief. "Sketch the architecture from the brief, draft the landing page." The diagram fills with labelled boxes and bound arrows, the page grows a hero, a pricing section and a call to action - while the cursor keeps typing in the brief. The panel shows the tools in four groups and `page.publish` under withheld: publishing stays a human click.
