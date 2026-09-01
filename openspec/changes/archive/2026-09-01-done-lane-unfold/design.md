## Context

The queue folds the done lane behind its count so open work stays in view (tracker-ui, "Queue in lanes"); the fold is a boolean in the queue component that starts folded. The tracker mounts the queue only once the store has hydrated and holds at least one item (the empty state takes its place otherwise), so the queue always renders with the real count; that count then moves with every call and click. See proposal.md for why the finished build plan makes this matter now.

## Goals / Non-Goals

**Goals:**
- Draw the finished cards when nothing is open, and keep drawing them as the count moves.
- Keep the person's own fold or unfold while the queue is on screen.
- Leave the queue's other behaviour and its tests untouched.

**Non-Goals:**
- Persisting the fold; the tracker's storage keeps items, not view state.
- Animating the fold or changing the lane's markup.

## Decisions

**D1. Derive the fold from the open count until the person toggles.** The component keeps `boolean | null`, named after what it decides (`doneChoice`, as the tracker's `panelChoice` does for the panel): `null` means "follow the count", and the lane is open exactly when no item is open; the person's click stores a boolean that wins from then on. Alternatives: initialise the state from the count once, at mount (`useState(open === 0)`), which freezes the first count — the last open item closing would leave the cards hidden, and an item filed into a finished plan would leave the lane open over it; an effect that unfolds the lane when the count reaches zero, which would override a fold the person just made on every transition to zero.

**D2. The `aria-expanded` toggle stays the single control.** The click stores the opposite of the current derived state, so a lane unfolded on its own folds on the first click, as the person expects.

**D3. The choice lives in the queue.** When the queue empties, the tracker swaps it for the empty state and the choice goes with it; the next queue follows the count again. Lifting the choice to the tracker would keep it across that swap, for a fold nobody can see in between; the spec asks only that the choice hold while the queue is on screen.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Nothing new; the tracker keeps `handoff-tracker:v1` as before and the fold is component state.

## Third-party packages

None added.

## Risks / Trade-offs

- [Filing an item while the lane is unfolded on its own folds it] → that is the queue's usual shape with open work; a fold or unfold the person made themselves is kept.
- [A person who folded the lane closes the last open item and sees no cards] → their fold holds by design; the count and the chevron still show where the cards are.
- [The queue empties and comes back, and the person's fold is gone] → the choice's reach is the queue on screen (D3); the lane follows the count again, which is the state the person first saw.
