## Context

The page keeps its structure, CSS module and tokens. The changes are copy, the
code card's content and one section that reuses the card grid of "The demo".

## Decisions

- The code card quotes `BriefTools.tsx`, the file behind the brief's tools, so
  the proof on the landing is the same API the products use; the excerpt keeps
  the call's shape (`useWebMCPTools([ defineTool({ … }) ], { owner })`) and
  elides the body of `execute`.
- The packages section reuses `ldCards` and `ldCard`, four cards in the grid,
  each ending in the same "Read the README" link to the library repository,
  whose README opens on the package table.
- The aside keeps the strings the tests pin (`/auto.js`, "script tag or a
  bookmarklet") and gains the wrapper, so the deriver's two forms sit together.
- The new scenario name, "Four packages", is the test's name too.

## Risks

None at runtime: strings, one static section, and test expectations.
