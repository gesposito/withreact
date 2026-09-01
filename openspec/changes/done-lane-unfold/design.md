## Context

The queue folds the done lane behind its count so open work stays in view (tracker-ui, "Queue in lanes"); the fold is a boolean in the queue component that starts folded. The store hydrates after mount, so the first render of every visit holds zero items: a fold decided at mount would see an empty queue and unfold for every stored tracker too. See proposal.md for why the finished build plan makes this matter now.

## Goals / Non-Goals

**Goals:**
- Draw the finished cards when nothing is open, on the first hydrated render.
- Keep the person's own fold or unfold for the visit.
- Leave the queue's other behaviour and its tests untouched.

**Non-Goals:**
- Persisting the fold; the tracker's storage keeps items, not view state.
- Animating the fold or changing the lane's markup.

## Decisions

**D1. Derive the fold from the open count until the person toggles.** The component keeps `boolean | null`: `null` means "follow the count" and the lane is open exactly when no item is open; the person's click stores a boolean that wins from then on. Alternatives: initialise the state from the count (`useState(open === 0)`), decided on the empty first render before hydration, so every stored tracker would start unfolded; an effect that unfolds the lane when the count reaches zero, which would override a fold the person just made on every transition to zero.

**D2. The `aria-expanded` toggle stays the single control.** The click stores the opposite of the current derived state, so a lane unfolded on its own folds on the first click, as the person expects.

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
