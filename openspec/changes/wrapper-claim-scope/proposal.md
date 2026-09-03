## Why

The library's "one import and one wrapper, no other app code" is true of
`<AutoTools>`, the deriver's React wrapper for a page with no tools of its own.
On the site it stands beside the products: the README says a product takes one
import and one wrapper to put its state under `document.modelContext`, and the
landing's subhead and first step describe the deriver as the way the library
works, next to a card of Handoff's tools. Handoff and Kickoff register authored
tool sets from `useWebMCPTools`, hundreds of lines each, and a reader takes the
wrapper claim as theirs. The wording has to say which path is which.

## What Changes

- The README's opening states that each product registers its tools from
  hooks, and that a page with no tools of its own gets them from one import and
  one wrapper through the deriver.
- The landing's subhead states both paths; the code card's foot scopes the
  wrapper to a page with no tools of its own; the first "How it works" step
  names hooks and the deriver instead of the deriver alone.
- `site-landing` is modified accordingly (the subhead's statement, the first
  step, the scenario that lists the steps); the headline, the code block and
  the order of the steps are unchanged.
- `test/landing.test.tsx` follows the first step's new title.

## Capabilities

No new capability; the `site-landing` requirement "The root presents the
library" changes its wording.

## Non-goals

No design change on the landing; no route that mounts `<AutoTools>`; no change
to the products, their tools or the seed inside this change (the build-plan
seed is refreshed after the archive, as for every change); the video and the
submission text are handled outside the repository.

## Demo beat

A judge reading the landing or the README learns in one sentence that the
products' tools are authored and that the wrapper is the path for a page with
none, and the card beside Handoff's tools no longer reads as their source.
