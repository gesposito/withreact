# withreact

The demo site for the WebMCP Challenge, live at https://webmcp.withreact.com.

Two products share one registry, one activity feed and one library. A product
takes one import and one wrapper, no other app code, to put its own state under
`document.modelContext`.

## Products

| route | product | what it is |
| --- | --- | --- |
| `/` | **Handoff** | A tracker shared in the tab by every caller of its tools: people in the UI, browser agents in Chrome or the ChatGPT desktop app, machine agents through Puppeteer `page.webmcp` or `chrome-devtools-mcp`. Items link to the app where the work happens. |
| `/kickoff` | **Kickoff** | A launch room: Brief, Diagram, Page and Plan as one tool set, so one instruction produces four artifacts in four real open-source editors while the person keeps editing. |

## Handoff

The tracker at `/` is one tool set shared in the tab by every caller of its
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
identity check. Verified on Chrome 152 with WebMCP on, driving
`document.modelContext` from outside the page: 10 tools at load, 14 with the
sample, then `item.claim` and `item.progress` as "Claude Code", read back from
the chip and the card.

The queue is seeded from this entry's own build plan: see `bun run seed` below.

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

## Running it

```bash
bun install                    # installs the vendored library from vendor/*.tgz
bun run dev                    # http://localhost:3000
bun run test                   # vitest + jsdom
bun run typecheck
bun run lint
bun run build
bun run start                  # serves the build, with the headers
bun run seed                   # rewrite public/seed/handoff.json from both repos' changes
bun run sync-packages          # repack the library from ../react-model-context
bun run sync-packages --check  # fail when the vendored tarballs are behind it
```

The library packages are not published: `bun run sync-packages` builds the
library checked out at `../react-model-context`, packs `model-context` and
`react-model-context` into `vendor/*.tgz`, points the `file:` dependencies at
them and records the source commit in `vendor/MANIFEST.json`. Those files are
committed, so a clean clone and a hosted build install without a registry, a git
URL or that checkout.

`bun run seed` writes `public/seed/handoff.json`, the build plan Handoff imports
on a first visit: one item per OpenSpec change of this repository and of the
library, with the status each change's tasks are in. The file is committed;
without the library checkout the generator keeps its items and refreshes this
repository's.

The plan lives in `openspec/` (see `openspec/config.yaml` and
`openspec/changes/`).

## Attribution

Every third-party project this site ships or builds with, and its license.

| project | license | role |
| --- | --- | --- |
| [next](https://github.com/vercel/next.js) | MIT | framework |
| [react](https://github.com/facebook/react) | MIT | UI |
| [react-dom](https://github.com/facebook/react) | MIT | UI |
| `model-context` | MIT | the framework-free WebMCP registry (vendored) |
| `model-context-auto` | MIT | the DOM deriver behind `react-model-context/auto` (vendored as its dependency) |
| `react-model-context` | MIT | the React bindings and the agent panel (vendored) |
| [react-grid-layout](https://github.com/react-grid-layout/react-grid-layout) | MIT | the room's pane grid |
| [typescript](https://github.com/microsoft/TypeScript) | Apache-2.0 | types |
| [vitest](https://github.com/vitest-dev/vitest) | MIT | tests |
| [jsdom](https://github.com/jsdom/jsdom) | MIT | DOM for tests |
| [@testing-library/react](https://github.com/testing-library/react-testing-library) | MIT | component tests |
| [puppeteer-core](https://github.com/puppeteer/puppeteer) | Apache-2.0 | the `page.webmcp` driver |
| [eslint](https://github.com/eslint/eslint) / [eslint-config-next](https://github.com/vercel/next.js) | MIT | lint |
| Shantell Sans, Albert Sans, DM Mono (`next/font/google`) | OFL 1.1 | fonts |

## License

MIT — see [LICENSE](LICENSE).
