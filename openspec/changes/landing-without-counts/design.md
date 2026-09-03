## Context

The landing is a server component (`src/app/page.tsx`) with a CSS module
(`src/app/landing.module.css`). The counts are one string constant rendered in
the footer's second row beside a flex spacer; the size is one parenthesis in
the How-it-works aside. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- Remove the counts and the size with no other visible change.
- Keep the footer's rows aligned with each other.

**Non-Goals:**
- Any restyle; any change to the products.

## Decisions

- **Delete, don't blank.** The constant, its span, the spacer `div` and their
  CSS rules (`ldFootNums`, `ldFootGap`, at both breakpoints) go, rather than an
  empty span staying behind: the second row then holds one child, the challenge
  line, at the start of the row like the row above it. Alternative considered:
  keep the spacer so the line sits at the right edge; rejected — a lone
  right-aligned line reads as a caption for something that is not there.
- **The aside keeps `/auto.js`.** The spec scenario and `test/landing.test.tsx`
  check the path; the size was the only figure. "(`/auto.js`), with a status
  HUD" reads as before.
- **A negative test pins the decision.** One scenario renders the page and
  asserts its text matches none of: a number followed by "library tests" or
  "site tests", the phrase "spec-first changes", or a number followed by "KB".
  It fails the moment a count comes back.

Tools: none registered or changed. localStorage: none touched. Packages: none
added.

## Risks / Trade-offs

- [The footer loses its "built spec-first" evidence] → the repositories the
  footer links to carry the archive and the test suites, and the seed on
  `/handoff` still lists every archived change as an item.
