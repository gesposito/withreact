# withreact

The demo site for the WebMCP Challenge, live at https://webmcp.withreact.com.

Two products share one registry, one activity feed and one library. Each product
registers its tools from hooks; a page with no tools of its own gets them from one
import and one wrapper, no other app code, through the deriver.

## Products

The root `/` is the landing page for the library, and the bare URL opens it: each
product lives on a route of its own, one click away.

| route      | product     | what it is                                                                                                                                                                                                                                              |
| ---------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`        | **Landing** | The front door: what react-model-context is, a real tool authored from hooks, the four packages, and links to both products and both repositories.                                                                                                      |
| `/handoff` | **Handoff** | A tracker shared in the tab by every caller of its tools: people in the UI, browser agents in Chrome or the ChatGPT desktop app, machine agents through Puppeteer `page.webmcp` or `chrome-devtools-mcp`. Items link to the app where the work happens. |
| `/kickoff` | **Kickoff** | A launch room: Brief, Diagram, Page and Plan as one tool set, so one instruction produces four artifacts in four real open-source editors while the person keeps editing. Each editor also has a tab of its own, offering that editor's tools alone.    |

## Handoff

The tracker at `/handoff` is one tool set shared in the tab by every caller of its
tools. `tracker.snapshot` reads the whole queue as data, wrapped as untrusted;
`item.create`, `item.claim`, `item.progress`, `item.request_review`,
`item.block`, `item.reprioritize` and `item.link` work it; `tracker.archive_done`
clears the done lane; `sprint.start` is a declarative `<form toolname>` the
agent fills and the person starts. The `review.*` and `blocked.*` tools exist
only while something is in review or blocked (they stay listed and answer
`SCOPE_INACTIVE` on the sticky ChatGPT shim). **10 tools** are registered on an
empty tracker and **14** with the sample loaded.

Taking an item off the person's desk, changing a priority, approving and
archiving ask in the page first, and a decline hands the agent the person's own
reason. Closing, reopening and loading the build plan are withheld: the panel
lists `item.close`, `item.reopen` and `tracker.load_seed` as never registered,
and they are buttons in the page instead.

Every mutation takes an optional `as`, the name a machine agent signs with. A
coding agent reaching the open tab through DevTools calls
`item.claim({ id: "t4", as: "Claude Code" })` and the item is held under that
name, with its own dark chip in the workers strip; `as` is a signature, not an
identity check. Verified on 2026-08-29 on Chrome for Testing 152 and 153 with
WebMCP on, driving `document.modelContext` from outside the page: 10 tools at
load, 14 with the sample, then `item.claim` and `item.progress` as "Claude
Code", read back from the chip and the card.

The queue is seeded from this entry's own build plan: see `bun run seed` below.

`scripts/qa/tracker.mjs` is that run as a script, opening `/handoff` against
`bun run dev` on Chrome for Testing 152 and 153: a fresh profile imports the
build plan, an empty queue lists 10 tools and the sample 14, the machine agent
claims `t4`, notes progress and links it to `/kickoff#page`, the person declines
its reach for the item they hold — their reason comes back as the tool's result
— and presses Start on the sprint the agent filled. It leaves a transcript and
screenshots in `scripts/qa/reports/`.

```bash
bun run dev
bun run qa:tracker              # add --chrome 153 for the other build
```

`scripts/qa/devtools-mcp.mjs` is the other machine path: `chrome-devtools-mcp`
(Apache-2.0, spawned with `bunx`, never installed), the MCP server a coding
agent's terminal talks to, driven over stdio JSON-RPC against a Chrome with a
debugging port. It finds the tab `/handoff` is open in, lists the page's own
tools through the server's `list_webmcp_tools`, and claims `t4` through
`execute_webmcp_tool` — which the page answers with a chip of its own in the
workers strip, holding the one item it took.

```bash
bun run dev
bun run qa:mcp
```

That debugging port is one the operating system hands out, so the run reaches
the Chrome it launched however busy the machine is; `QA_DEBUG_PORT` overrides it
with a fixed port, and every report names the port its run used.

`scripts/qa/lib.mjs` is the harness the drivers share. It resolves the browser
itself: `CHROME_FOR_TESTING_152` (or `_153`) if it names one, otherwise the
pinned Chrome for Testing build, downloaded into `.cache/chrome` on first use.
`QA_URL` points a run at another origin (default `http://localhost:3000`), and
`node scripts/qa/lib.mjs --self-test` checks the browser alone.

## Kickoff

The launch room at `/kickoff` is one tool set over four panes. `kickoff.snapshot`
reads the whole room as data, wrapped as untrusted: the launch, the pane the
person is working in, a bounded summary of every pane read from its editor at
the moment of the call, everyone who has written in the room, and a revision
that moves on every change from any caller. `kickoff.focus_pane` points at a
pane and pulses it before an agent writes there, and changes nothing.

Each pane is a surface of its own — its tools, its editor, its summary and its
catalog rows. Every surface's tools register in the commit that mounts the
room, before any editor's chunk has loaded, so the whole room costs **one
tool-set change** and a call that arrives before its editor answers
`NOT_READY` rather than half-working. A surface's selection tools follow what
the person has selected, and stay registered once enabled on the sticky
ChatGPT shim, where they answer `NO_SELECTION` instead.

Panes are dragged by their header alone, so selecting text, drawing and
dragging a block stay the editor's; the layout and the whole room are saved in
the tab under `kickoff:v1`, and "Reset layout" and "Start over" are the
person's — no tool clears the room, and the panel lists `kickoff.reset` as
withheld beside `page.publish`, `diagram.export` and `plan.send_invites`.
Destructive tools ask in the page first, and a decline hands the agent the
person's own reason.

The room is the overview; each editor also has a page of its own, which is what
a caller gets pointed at. `/kickoff/brief`, `/kickoff/diagram`, `/kickoff/page`
and `/kickoff/plan` each hold that one editor over the same launch under
`kickoff:v1`, and each registers that editor's tools and nothing else — no
`kickoff.snapshot`, no `kickoff.focus_pane`, none of the other three editors —
so "what the agent can see" on a tab is that editor's vocabulary alone, with its
own group and its own withheld rows. Measured by `bun run qa:tabs` on Chrome for
Testing 152 and 153 with the sample launch loaded: **5** tools on the Brief,
**4** on the Diagram, **5** on the Page, **6** on the Plan, and **22** in the
room, which is those twenty plus the room's own two. "Load the sample launch"
fills all four editors from wherever it is pressed, and a tab reads the room
again — into the editor it holds — when the person comes back to it and
`kickoff:v1` holds anything other than what that tab last read from it or wrote
to it. A tab writes its own slot: it reads the stored room at the moment of the
write and puts that editor's slot and its own records into it, leaving the other
three as it found them, so a write into a tab nobody is looking at keeps what
the other tabs stored — the room, which holds all four editors, writes all four.

A link can name a pane: an item on the Handoff tracker pointing at
`/kickoff/page` opens the Page on its own tab, and `/kickoff#page` opens the
room with the Page pane focused. Both read as "Kickoff · Page" on the card.

`scripts/qa/kickoff-room.mjs` drives the room from outside the page with
Puppeteer's `page.webmcp` on Chrome 152: it lists the tools and calls
`kickoff.snapshot` and `kickoff.focus_pane` against `bun run dev`.

```bash
bun run dev
CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-room.mjs
```

`scripts/qa/kickoff-brief.mjs` does the same for the Brief pane against the real
Tiptap editor: it reads the brief, adds bullets under Risks, promotes a
paragraph to a heading, selects a sentence in the page and rewrites just that,
and asks to empty the document — where the person declines with a reason. The
transcript carries every result and the document's text after every step.

```bash
bun run dev
CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-brief.mjs
```

`scripts/qa/kickoff-diagram.mjs` does the same for the Diagram pane against the
real Excalidraw canvas: it reads the empty board, draws four labelled boxes and
three bound arrows in one call, reads them back, fits the whole drawing in view,
and asks to empty the canvas — where the person declines with a reason. It also
checks that every font the labels are painted with came from this origin.

```bash
bun run dev
CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-diagram.mjs
```

`scripts/qa/kickoff-page.mjs` does the same for the Page pane against the real
Puck editor: it reads the sample page, adds Features, Pricing and a call to
action in three calls, rewrites the hero, points the person at it, and asks to
remove it — where the person declines with a reason. Then the person presses
Publish, which no tool can, and the published copy is read back at
`/kickoff/published`.

```bash
bun run dev
CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-page.mjs
```

`scripts/qa/kickoff-plan.mjs` does the same for the Plan pane against the real
react-big-calendar week: it reads the launch week, asks for a free window on
Thursday, books the launch review in it, is refused a booking on top of another
event, moves the review to Friday — and then the person drags it back with the
mouse, which the next read shows. It asks to take the standup off the week,
where the person declines with a reason; then the review form is filled and the
person presses Schedule, which no tool can.

```bash
bun run dev
CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-plan.mjs
```

`scripts/qa/kickoff.mjs` is the room itself rather than one pane: it reads the
whole room in one call, writes once into each of the four panes and reads the
four changes back out of the same snapshot, watches the Brief's selection scope
come on with the person's selection and go off with it, points at a pane
without changing anything, reads the panel's budget row to see the four panes
cost one tool-set change between them, and checks that not one of the six
capabilities the room withholds — publishing among them — is a tool of the page.

```bash
bun run dev
bun run qa:kickoff              # add --chrome 153 for the other build
```

`scripts/qa/diagram.mjs` is the Diagram pane's layout run: it empties the board
— the pane asks the person first, and the driver answers in the page — then
sends seven labelled shapes and nine arrows with no coordinates at all — a
cycle, two opposite pairs, and two arrows over the top of the columns, one of
them leaving a box stacked below another — reads the canvas back and checks
that no shape sits on another, that no box is smaller than its label needs,
that every label fits the room its shape leaves it, that every arrow label is
drawn as the lines the pane sent, that no two labels touch, that no segment of
an arrow runs through a box that is neither of its ends or through another
arrow's label, and that the drawing reaches above the shapes by no more than
its lanes. It saves a picture of the pane beside its transcript, so the drawing
is looked at and not only measured.

```bash
bun run dev
bun run qa:diagram              # add --chrome 153 for the other build
```

`scripts/qa/tabs.mjs` is the same launch across four browser tabs: it opens each
editor's own page on a fresh profile, loads the sample launch from the first,
checks that a tab lists its own editor's tools and no `kickoff.*` and counts
them, writes once through each of the four, and then opens the room, where one
`kickoff.snapshot` reads all four writes back and names the caller that made
them. Then it writes into the Brief from the room and brings the Brief's own tab
back to the front: the tab has to show that write, and its own next write has to
land beside it. It also measures the Page tab, where the editor has to fill the
window that the room's grid used to size for it.

```bash
bun run dev
bun run qa:tabs                 # add --chrome 153 for the other build
```

## Turning WebMCP on

`document.modelContext` is not on by default. Any one of these gives the page a
client, and the status pill in the header names the one it found:

1. **Chrome 152+** — open `chrome://flags/#enable-webmcp-testing`, enable it and
   relaunch. On the deployed origin the WebMCP origin trial does this for you.
2. **The ChatGPT desktop app** — open the URL in its in-app browser and use the
   **Site tools** popover.
3. **Any browser** — the agent panel's in-page polyfill installs the library's
   testing fake as `document.modelContext`, so the tool list, the console and
   the activity feed work without WebMCP.

The site sends `Permissions-Policy: tools=(self)` on every response. When
`NEXT_PUBLIC_WEBMCP_OT_TOKEN` is set at build time it also sends the token as an
`Origin-Trial` header and renders it as an `origin-trial` meta tag. That token
is set in the Vercel project's environment and in a local `.env.local`; `.env*`
files are git-ignored and the token is never committed or printed.

Two of these no driver can reach, so they are checklists a person walks:
[`docs/qa/chatgpt-desktop.md`](docs/qa/chatgpt-desktop.md) — the desktop app's
shim, its tool counts, its sticky scopes and its 10-change budget — and
[`docs/qa/origin-trial.md`](docs/qa/origin-trial.md) — a stock, flag-less Chrome
on the production origin against the same browser on a preview origin, where the
token means nothing. Each says what to record here once it has been walked.

**The origin trial, 2026-09-01.** `curl -sI` on the production origin prints
`permissions-policy: tools=(self)` and exactly one `Origin-Trial` header. Opened
there with a fresh, empty profile and no flag and no switch of any kind — on
Chrome for Testing 152.0.7977.64 and 153.0.8010.12, a machine's stand-in for the
Chrome a judge already has rather than a person's own browser — the pill reads
**Chrome** on `chrome-native · Chrome 152` and on `· Chrome 153`, with **10**
tools on an emptied queue, **14** with the sample and **20** in the room at
`/kickoff`. The trial ends with **Chrome 156**: past it the pill reads **none**
again and the flag is the way back in. The preview origin read **Chrome** here
too rather than the **none** the checklist expects — these builds hand every
secure origin a `document.modelContext` with no token at all — so that reading,
and the in-page polyfill behind it, are still a person's to walk on their own
Chrome.

**The ChatGPT desktop app, 2026-09-01, app version 26.831.11858.** What binds a
session is a tab in the thread's own in-app browser, named to the thread with
the composer's `@` mention of the app's browser; a page the app can otherwise
see is not enough. The pill then reads **ChatGPT** on `chatgpt-shim · ChatGPT`.
Handoff lists **13** tools and stays at 13 when the sample loads: the `review.*`
and `blocked.*` pairs are registered up front because this client's scopes are
sticky, and `sprint.start` is absent, the declarative `<form toolname>` being
invisible to it. The room at `/kickoff` lists **21** for one tool-set change.
Asked to read the tracker and claim an item, it switched to the Handoff tab and
moved `t4` to In progress under **ChatGPT**, a **46 s** turn. Approving and
closing the item in review left `review.approve` and `review.request_changes`
listed and answering `SCOPE_INACTIVE` — Chrome unregisters them instead — and
`brief.replace_selection` stays listed with nothing selected, answering
`NO_SELECTION`. Both budget rows read **1 / 10** at the end of the walk.

## Running it

`mise.toml` pins Bun 1.4.5 and Node 24, the Vercel project's Node.js version,
which `next`, `eslint`, `vitest` and the drivers run on; `mise install` sets
both up. `bunfig.toml` makes `bun install` take only versions published at least
7 days ago and `bun add` write exact versions. On Vercel, `vercel.json` runs
the install as `bunx bun@1.4.5 install --frozen-lockfile`: the same Bun, failing
on a `bun.lock` that doesn't match `package.json` instead of rewriting it.

```bash
bun install                    # installs the vendored library from vendor/*.tgz
bun run dev                    # http://localhost:3000
bun run check                  # typecheck, format:check, lint and test, in that order
bun run test                   # vitest + jsdom
bun run typecheck              # next typegen, then bun check
bun run lint                   # eslint, failing on warnings too
bun run format                 # format the code with bun fmt
bun run format:check           # fail when a file needs formatting
bun run build
bun run start                  # serves the build, with the headers
bun run seed                   # rewrite public/seed/handoff.json from both repos' changes
bun run sync-packages          # repack the library from ../react-model-context
bun run sync-packages --check  # fail when the vendored tarballs are behind it
bun run sync-excalidraw-assets # copy the Diagram pane's fonts into public/excalidraw/
bun run sync-auto              # copy the deriver's browser bundle into public/auto.js
bun run qa:tracker             # the Handoff driver on Chrome for Testing, against a running site
bun run qa:kickoff             # the Kickoff room driver, the four panes as one tool set
bun run qa:diagram             # the Diagram pane laying out a sketch that gave no coordinates
bun run qa:tabs                # the four editors on four tabs, then the room reading all four
bun run qa:mcp                 # the same tab reached through chrome-devtools-mcp
bun run qa:all                 # the four drivers in order, Handoff on both builds
```

`bun run sync-excalidraw-assets` copies the Diagram pane's fonts out of the
installed editor into `public/excalidraw/fonts`, so the canvas loads them from
this origin and never from a CDN. `bun run sync-auto` is the same arrangement
for the deriver's browser bundle: `model-context-auto`'s
`standalone.global.js`, copied to `public/auto.js`, the file the library's
script tag and bookmarklet load from this origin. `bun run predev` and
`bun run prebuild` run both copies for you before `bun run dev` and
`bun run build`; `public/excalidraw/` and `public/auto.js` are git-ignored.

The library packages are not published: `bun run sync-packages` builds the
library checked out at `../react-model-context`, cloned beside this repository,
packs `model-context` and `react-model-context` into `vendor/*.tgz`, points the
`file:` dependencies at them and records the source commit in
`vendor/MANIFEST.json`. Those files are committed, so a clean clone and a
hosted build install without a registry, a git URL or that checkout; changing
the library, or reseeding its items, needs it.

`bun run seed` writes `public/seed/handoff.json`, the build plan Handoff imports
on a first visit to `/handoff`: one item per OpenSpec change of this repository
and of the library, with the status each change's tasks are in. It is committed;
without the library checkout the generator keeps its items and refreshes this
repository's.

The plan lives in `openspec/` (see `openspec/config.yaml` and
`openspec/changes/`).

## Attribution

Every third-party project this site ships or builds with, and its license.

| project                                                                                              | license    | role                                                                           |
| ---------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------ |
| [next](https://github.com/vercel/next.js)                                                            | MIT        | framework                                                                      |
| [react](https://github.com/facebook/react)                                                           | MIT        | UI                                                                             |
| [react-dom](https://github.com/facebook/react)                                                       | MIT        | UI                                                                             |
| `model-context`                                                                                      | MIT        | the framework-free WebMCP registry (vendored)                                  |
| `model-context-auto`                                                                                 | MIT        | the DOM deriver behind `react-model-context/auto` (vendored as its dependency) |
| `react-model-context`                                                                                | MIT        | the React bindings and the agent panel (vendored)                              |
| [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout)                          | MIT        | the room's pane grid                                                           |
| [@tiptap/react](https://github.com/ueberdosis/tiptap)                                                | MIT        | the Brief pane's editor                                                        |
| [@tiptap/starter-kit](https://github.com/ueberdosis/tiptap)                                          | MIT        | the Brief's nodes and marks                                                    |
| [@tiptap/pm](https://github.com/ueberdosis/tiptap)                                                   | MIT        | the ProseMirror packages Tiptap builds on                                      |
| [@excalidraw/excalidraw](https://github.com/excalidraw/excalidraw)                                   | MIT        | the Diagram pane's canvas                                                      |
| [@measured/puck](https://github.com/puckeditor/puck)                                                 | MIT        | the Page pane's page builder                                                   |
| [react-big-calendar](https://github.com/bigcalendar/react-big-calendar)                              | MIT        | the Plan pane's calendar                                                       |
| [date-fns](https://github.com/date-fns/date-fns)                                                     | MIT        | the dates the calendar reads and formats                                       |
| [typescript](https://github.com/microsoft/TypeScript)                                                | Apache-2.0 | types                                                                          |
| [vitest](https://github.com/vitest-dev/vitest)                                                       | MIT        | tests                                                                          |
| [jsdom](https://github.com/jsdom/jsdom)                                                              | MIT        | DOM for tests                                                                  |
| [@testing-library/react](https://github.com/testing-library/react-testing-library)                   | MIT        | component tests                                                                |
| [@types/react-big-calendar](https://github.com/DefinitelyTyped/DefinitelyTyped)                      | MIT        | types for the calendar, which ships none                                       |
| [puppeteer-core](https://github.com/puppeteer/puppeteer)                                             | Apache-2.0 | the `page.webmcp` driver                                                       |
| [@puppeteer/browsers](https://github.com/puppeteer/puppeteer)                                        | Apache-2.0 | downloads the pinned Chrome for Testing builds                                 |
| [eslint](https://github.com/eslint/eslint) / [eslint-config-next](https://github.com/vercel/next.js) | MIT        | lint                                                                           |
| Albert Sans, DM Mono (`next/font/google`)                                                            | OFL 1.1    | fonts                                                                          |

### The panes and their editors

Every pane in the Kickoff room is a real open-source editor, named in the
room's footer with its license and here with its copyright line. Each editor
arrives with the surface change that ships its pane; `react-grid-layout` lays
the panes out. Puck's published package carries no LICENSE file, so its line is
the one its own README states.

| project                                                                     | license | copyright                               |
| --------------------------------------------------------------------------- | ------- | --------------------------------------- |
| [Tiptap](https://github.com/ueberdosis/tiptap)                              | MIT     | Copyright (c) 2025, Tiptap GmbH         |
| [Excalidraw](https://github.com/excalidraw/excalidraw)                      | MIT     | Copyright (c) 2020 Excalidraw           |
| [Puck](https://github.com/puckeditor/puck)                                  | MIT     | MIT © The Puck Contributors             |
| [react-big-calendar](https://github.com/bigcalendar/react-big-calendar)     | MIT     | Copyright (c) 2015-present Jason Quense |
| [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) | MIT     | Copyright (c) 2016 Samuel Reed          |

## License

MIT — see [LICENSE](LICENSE).
