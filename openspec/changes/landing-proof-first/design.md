## Context

The landing at `/` is a server component (`src/app/page.tsx`) with one client
header (`LandingHeader` over `SiteNav` and `StatusPill`) and a CSS module
(`src/app/landing.module.css`); it registers no tool. The Proof First direction
is a static HTML export from the design project: absolute values in inline
styles, its own `:root` block, and two runtime-only mechanisms — `<sc-if>` for
copy and status variants, and `style-hover` / `style-focus` attributes. See
proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- The design's structure, type scale and colour roles, on the site's tokens.
- Every sentence on the page true of the code that ships.
- A responsive page: the design has no breakpoints and the site is judged on a phone.

**Non-Goals:**
- Porting the design's runtime (`support.js`), its `:root` block, or its tool list.
- Any behaviour change to the products.

## Decisions

- **The panel mock shows Handoff, not the landing.** The design's card reads
  "this page · 6 tools" over `page.describe`, `steps.read`, `code.copy`,
  `demo.open`, `tools.list`, `repo.open`. None of those exist, and the
  `site-landing` spec requires the root to register nothing, so the card would
  claim a tool set the page is specified not to have. It is relabelled
  `Handoff · what the agent can see` / `14 tools with the sample` and lists six
  of Handoff's real tools with the markers `TrackerTools.tsx` gives them:
  `tracker.snapshot` read-only (`readOnlyHint: true`), `item.claim` asks you (it
  confirms when the human holds the item), `item.progress` and
  `item.request_review` plain, `review.approve` asks you, `tracker.archive_done`
  asks you and destructive (`consequentialHint: true`). The count is the
  README's: 10 tools on an empty tracker, 14 with the sample.
  Alternative considered: register six real tools on the landing so the card is
  literally this page; rejected — it contradicts the spec and puts decoration on
  a page with no state.

- **Kept from the spec, in the design's style.** The design drops content the
  `site-landing` spec requires. The "For a page you cannot edit" paragraph
  (script tag or bookmarklet, `/auto.js`, 52 KB, status HUD) returns as a fourth
  row of the How-it-works band, on the same grid as steps 01-03 but with an
  em-dash in the number column so it reads as the aside it is rather than a
  step 04. Kickoff's four editor tabs return under the card's "Open Kickoff →".
  The design's footer names the repositories but drops the numbers; one mono
  line carries them before the challenge line.

- **The status pill is the real component.** The design's two `<sc-if>` branches
  ("WebMCP Chrome" / "WebMCP none") are what `StatusPill` already renders from
  the registry, so the header keeps `<StatusPill />`. The `headlinePlain` branch
  is the headline that ships; `headlineAlt` is dropped.

- **`SiteNav` gains a leading slot.** The "Live demos" label belongs inside the
  nav pill, before the links, and only on the landing. An optional `leading`
  prop renders there; the products pass nothing and their markup is unchanged.
  Alternative: a second nav component for the landing; rejected — the
  `site-shell` requirement is that every page carries the same nav.

- **Tokens, not the design's `:root`.** The page reads the tokens `globals.css`
  defines and redefines none. The one visible difference is `--muted`, `#676b5f`
  on the site against the design's `#767a6e`: the site's value is the one that
  passes AA on `--bench`, which an earlier review fixed on purpose. Faces are
  the site's two stacks; the design asks for no weight the layout does not load
  (Albert Sans 400/500/600/700, DM Mono 400/500).

- **Responsive, which the design is not.** 900px: the proof grid and the demo
  cards go one column. 720px: the callers go one column and the How-it-works
  rows stack (number and heading on one line, copy under). The header wraps by
  `flex-wrap` as the design does; the module keeps the wordmark from clipping at
  390px. The code card scrolls inside itself (`overflow-x: auto`), so the page
  body never scrolls sideways. Hover and focus come from the design's
  `style-hover` / `style-focus` as real `:hover` / `:focus-visible` rules. No
  motion is introduced, so `prefers-reduced-motion` needs no rule.

- **Syntax colouring.** The code card's spans carry the design's colours, but the
  `<pre>` text content is unchanged, so the spec scenario asserting
  `import { AutoTools } from "react-model-context/auto"` and `<AutoTools hud>`
  keeps passing on `textContent`.

Tools: this change registers no tool. localStorage: none touched. Packages: none
added — no new dependency, no new font face.

## Risks / Trade-offs

- The panel mock is a static picture of another page's tool set. It is labelled
  with that page's name and its own count line, and its buttons go to that page.
- A 64px headline is 20px larger than today's; the module drops it at 900px and
  again at 480px so "One import and one wrapper." never breaks mid-word.
