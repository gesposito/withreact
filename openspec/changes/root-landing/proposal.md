## Why

The bare URL in the video, the Devpost entry and every conversation is `https://webmcp.withreact.com`, and today it opens a tracker with no explanation of what the entry is. Judges arrive there cold. The root should be the front door of the library and its demo, with the tracker one click away, and the site should read as one tool rather than a set of playful apps: one text face, tight headlines, mono section labels.

## What Changes

- **BREAKING** Handoff moves from `/` to `/handoff`. Nothing redirects: the root becomes the landing page, whose first action opens Handoff. Every route reference in the nav, the tests, the QA drivers, the README, the docs and the OpenSpec context follows.
- A landing page at `/`: what react-model-context is, the one import and one wrapper, how the deriver and the registry work, the same deriver as a script tag or bookmarklet, the two products with their routes, the three callers of a page's tools, the build numbers, the repositories. It mounts the shared header (nav and WebMCP status pill) and registers no tool.
- The site drops its display face. Shantell Sans goes; Albert Sans sets body and headlines (headlines heavier, tracked tight) and DM Mono in uppercase sets section labels. The `--font-display-stack` token stays as the headline hook and resolves to Albert Sans.

## Capabilities

### New Capabilities
- `site-landing`: the landing page at the root: its content, its links, its header, and that it registers no tool.

### Modified Capabilities
- `site-shell`: the nav links Handoff at `/handoff`; the root is the landing page; the theme is two faces, a text face and a mono face, no display face.
- `tracker-links`: a card's link label reads `Handoff` for `/handoff`, not `/`.

## Non-goals

No redirect from `/` to `/handoff`; no tools on the landing page; no changes to either product's tools, state or storage; no npm install command (nothing is published); no dark theme; no new packages; the copy follows the site's wording rules and invents no claim.

## Demo beat

A judge opens the URL and sees, above the fold, the eyebrow "WebMCP · document.modelContext", the headline "One import and one wrapper.", the eight-line code block, and two buttons: Open the demo and Read the code. The WebMCP pill in the header reads Chrome or none, as on every page. One click lands on Handoff exactly as before.

## Impact

`src/app/page.tsx` (new landing), `src/app/handoff/page.tsx` (the tracker), `src/app/layout.tsx` (fonts), `src/app/globals.css` (tokens and 18 headline selectors), `src/components/SiteNav.tsx`, the card link label in the tracker, `test/site-nav.test.tsx`, `test/shell.test.tsx`, `test/layout.test.tsx`, a new landing test, `scripts/qa/tracker.mjs`, `scripts/qa/devtools-mcp.mjs`, `README.md`, `CLAUDE.md`, `docs/qa/*.md`, `openspec/config.yaml`. Outside the repository: the recording driver's Handoff URL and the Devpost testing instructions.
