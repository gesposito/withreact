# tracker-ui Specification

## Purpose
What the person sees and can do on Handoff — the header, the workers strip, the queue and its cards, the activity drawer, the how-to, the empty state — and what the agent panel lists for the tracker.

## Requirements

### Requirement: Header with sprint form or clock
The header SHALL show the Handoff mark, the site nav, the WebMCP status pill, a how-to button, and the sprint: the declarative form (name, minutes, Start) between sprints, and a ring, the name, an `mm:ss` countdown ("over" once out) and an End control while one runs.

#### Scenario: Form becomes clock
- **WHEN** the person submits the sprint form with "Sprint 43" and 45
- **THEN** the form is replaced by a running clock reading "Sprint 43" and a countdown, and End returns to the form

### Requirement: Workers strip
Under the header the page SHALL show one chip per caller of its tools: the human and the browser's agent always, every other seen actor once the state has seen it, each with the count of open items it holds; a machine actor's chip SHALL be visibly distinct; the browser agent's chip SHALL pulse while a call runs; the strip SHALL carry the line "shared in the tab by every caller of its tools".

#### Scenario: Machine chip appears
- **GIVEN** the strip shows You and Chrome
- **WHEN** a call attributed to "Claude Code" claims an item
- **THEN** a third chip "Claude Code" appears with count 1 and the machine styling

### Requirement: Queue in lanes
The queue SHALL list items in lane order with a lane heading and count per non-empty lane, the done lane folded behind its count with an "Archive" control, a summary "<open> open · <done> done · rev <revision>", and a "+ New item" composer (title and priority) that files into the inbox as the human. When no item is open the done lane SHALL start unfolded, so a plan whose work is all finished still draws its cards, and the person can fold it. Until the person folds or unfolds the lane it SHALL follow the open count; once the person has toggled it, their choice SHALL hold while the queue stays on screen.

#### Scenario: Done lane folded
- **GIVEN** two items are done
- **WHEN** the queue renders
- **THEN** the done lane shows "2" and its cards only after the person unfolds it

#### Scenario: Nothing open
- **GIVEN** every item is done
- **WHEN** the queue renders
- **THEN** the done lane's cards are drawn without the person unfolding it, and folding it is still the person's to do

#### Scenario: Open work folds the lane again
- **GIVEN** every item is done and the done lane is unfolded on its own
- **WHEN** the person files "Fix the build" with the composer
- **THEN** the new item is in the inbox lane and the done lane is folded behind its count

#### Scenario: Composer files as the human
- **WHEN** the person submits "Fix the build" with P1
- **THEN** a P1 inbox item "Fix the build" created by You appears

### Requirement: Card buttons are the allowed transitions
Each card SHALL show the priority (editable while the item is open), title, status, assignee chip, the latest note with author, kind and age, the blocked banner when blocked, and one button per transition `validate` allows the human from the item's status; release and request review SHALL appear only on the person's own items; close and reopen SHALL exist only on the card. Actions that need a text SHALL open an inline field (Enter sends, Escape closes).

#### Scenario: Buttons on a blocked item
- **GIVEN** `t3` is blocked
- **WHEN** its card renders
- **THEN** it offers Note and Unblock, and not Claim, Request review or Close

#### Scenario: Close only on the card
- **WHEN** the person presses Close on an approved item
- **THEN** the item is done with a "Closed" note by You, and no tool named `item.close` was involved

### Requirement: Touched items glow
For about two seconds after a call marks items as touched, their cards SHALL show a glow keyed to that call, restarting on the next call.

#### Scenario: Glow after a call
- **WHEN** a tool call touches `t4`
- **THEN** `t4`'s card carries the touched marker and loses it after the glow time

### Requirement: Activity drawer for the tracker
The drawer under the queue SHALL show every call with the tracker's argument summary (ids and machine names as code, titles and notes quoted, priorities as `P<n>`, `as <name>`, minutes) and the empty text "No calls yet. Ask the agent to look at the tracker, or run a tool from the panel."

#### Scenario: Claim row
- **WHEN** `item.claim({ id: "t4", as: "Claude Code" })` ran
- **THEN** the row shows `t4` and "as Claude Code"

### Requirement: Empty state and how-to
With no items the page SHALL offer "Load the build plan", "Load sample" and "How to try this"; the how-to dialog SHALL explain what an agent can do, what stays human (closing, reopening, seeding), the machine path with `as`, that `as` is a signature and not an identity check, the flag `chrome://flags/#enable-webmcp-testing`, and the panel's polyfill.

#### Scenario: Load sample
- **WHEN** the person presses "Load sample"
- **THEN** eight items appear and the browser agent's sample notes are signed with the client's name

### Requirement: Panel catalog for the tracker
The agent panel SHALL group the tracker's tools as core, review ("review · when something is in review", hint "nothing in review" while off) and blocked ("blocked · when something is blocked", hint "nothing blocked"), tag scoped rows with "<n> in review"/"<n> blocked" while on, badge read-only, asks-you, destructive and form tools, give each a sample argument object, list the withheld tools with their reasons, and describe results as `t3 · in review`, `2 items archived`, `8 items · rev 4`, `45 min`.

#### Scenario: Scope tag
- **GIVEN** one item is in review
- **WHEN** the panel renders
- **THEN** the `review.approve` row is live with tag "1 in review" and `blocked.list` shows "nothing blocked"

### Requirement: Confirmation labels
The confirm control SHALL read "Hand it over" for `item.claim`, "Change priority" for `item.reprioritize`, "Archive done items" for `tracker.archive_done`, "Approve" for `review.approve`, and "Confirm" otherwise.

#### Scenario: Archive dialog
- **WHEN** `tracker.archive_done` asks
- **THEN** the confirm control reads "Archive done items"
