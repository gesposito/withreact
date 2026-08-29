## Context

The prototype has three working drivers against its `/tracker` (Puppeteer `page.webmcp` on Chrome for Testing 152/153, the QA flow through `executeTool` with real clicks, and chrome-devtools-mcp over stdio), all reading Chrome binaries from a fixed local directory outside the repository and the server on a fixed port. See proposal.md.

## Goals / Non-Goals

**Goals:**
- Drivers that live in the repo, resolve Chrome themselves, take the base URL from the environment, and leave a JSON report and screenshots a person can read.
- One shared library so the Kickoff driver is a list of steps, not a second harness.

**Non-Goals:**
- Headless runs in CI, cross-platform Chrome paths beyond macOS and Linux, visual regression.

## Decisions

**D1. `puppeteer-core` + `@puppeteer/browsers`, Chrome resolved in this order:** `CHROME_FOR_TESTING_<ver>` env, then the pinned build under `.cache/chrome` — the cache directory the downloader is given, which lays each build down under `chrome/<platform>-<build>/` and is filled on first run by `@puppeteer/browsers install chrome@<build> --path .cache/chrome` — else fail with that command. Alternative: full `puppeteer` (bundles its own Chrome, usually not a WebMCP-capable build).

**D2. Base URL from `QA_URL`, default `http://localhost:3000`.** The driver waits for the server; it does not start it, so the same script runs against `next dev`, `next start` and the preview URL.

**D3. Two paths to the tools per run.** `page.webmcp` (DevTools-side: events and `tool.execute`) for the machine-agent proof, and the in-page `INSTRUMENT` snippet (wrapping `registerTool`/`unregisterTool`, counting `toolchange`, `executeTool` through the page) for the human-in-the-loop flows where a dialog must be clicked. Same shape as the prototype's two scripts, merged into `lib.mjs`.

**D4. Report shape.** `{ browser, puppeteer, url, toolsAtLoad, tools[], calls[], events[], dom, consoleErrors[], hydrationWarnings, issues[], ok }` written to `scripts/qa/reports/<script>-<ver>.json`; screenshots next to it. `ok` is the conjunction of the named assertions so `bun run qa:all` exits non-zero on a failure.

**D5. chrome-devtools-mcp is spawned, not depended on.** `npx -y chrome-devtools-mcp@latest --browserUrl http://127.0.0.1:<port> --categoryExperimentalWebmcp`, driven by the minimal JSON-RPC client from the prototype; the server's tool names are discovered from `tools/list` rather than hard-coded (they changed once already).

**D6. Manual checklists are documents with expected observations**, not scripts: the ChatGPT desktop run (sign in yourself; open the URL in the in-app browser; "Enable site tools"; expected tool counts and the scope stickiness; the 10-change budget reading in the panel), the origin-trial check (stock Chrome without the flag on the production origin: pill reads Chrome; on the preview origin: none, because the token is per origin), and the cut-over.

## Tools

The change registers no tools; it exercises those of `handoff-tracker` (17 named, 14 registered with the sample) and the Kickoff changes.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none registered by this change) | | | | |

## Storage

None. Reports and screenshots under `scripts/qa/reports/` (git-ignored); Chrome under `.cache/` (git-ignored).

## Third-party packages

| package | version | license | role |
| --- | --- | --- | --- |
| puppeteer-core | 25.9.x | Apache-2.0 | drives Chrome for Testing; `page.webmcp` |
| @puppeteer/browsers | 2.x | Apache-2.0 | downloads Chrome for Testing 152/153 |
| chrome-devtools-mcp (spawned via npx, not installed) | 1.8.x | Apache-2.0 | the MCP path a coding agent uses |
| Chrome for Testing | 152, 153 | Google terms (binary, not redistributed) | the browser |

## Risks / Trade-offs

- [Chrome for Testing builds move] → pin the two build numbers in `lib.mjs`; a newer build is a one-line change and the report records the version it ran on.
- [`page.webmcp` API drift in puppeteer-core] → the driver checks `typeof page.webmcp.tools === "function"` and fails early with the version it found.
- [Dialog clicks race the arming delay] → the driver waits for the confirm control to be enabled before clicking.
- [The ChatGPT run cannot be scripted] → it is a checklist with the exact expected numbers; the README states what was observed and when, and never claims a run that was not done.

## Migration Plan

Cut-over (`docs/qa/cut-over.md`): `bun run seed`, `bun run qa:all` against the preview, the two manual checklists, move the domain to the new project, verify `curl -I` on the domain, keep the current deployment's project on its `*.vercel.app` URL, rollback by moving the domain back.

## Deviations

- **2026-08-29 (task 1.1) — `@puppeteer/browsers` is 3.2.x, not the 2.x the table
  names.** `puppeteer-core` 25.9 already depends on 3.2, so pinning 2.x here would
  install a second copy of the same downloader beside the one the driver's own
  Chrome resolution would then disagree with. The dev dependency is the version
  `puppeteer-core` resolves, and `lib.mjs` uses only `detectBrowserPlatform`,
  `computeExecutablePath` and `install`, which are the same in both.
- **2026-08-29 (task 2.2) — the scope the Kickoff run flips follows the person's
  selection, not the focused pane.** Focusing a pane is what `kickoff.focus_pane`
  does and it changes no tool: the room registers every pane's tools in one
  commit, so a caller sees the whole vocabulary wherever the person is. What does
  follow the person's hand is a surface's selection scope — the Brief's
  `brief.replace_selection` comes on with a selection in that pane and goes off
  with it — so that is the flip the run drives and reports.
- **2026-08-29 (task 2.3) — the MCP server is spawned with `bunx`, not `npx`.**
  D5 writes the invocation the way a coding agent's config usually carries it;
  this repository runs Bun and nothing else, and `bunx chrome-devtools-mcp@latest`
  fetches and runs the same published package. `QA_MCP_PACKAGE` names another
  version when a run needs to pin one.
- **2026-08-29 (review) — INSTRUMENT wraps `registerTool` alone.** D3 names
  `unregisterTool` beside it, but react-model-context ends a registration by
  aborting the signal it passed to `registerTool`, and never calls
  `unregisterTool`; the wrapper counted nothing on any run and its empty list
  read as nothing having been released. What a release leaves is the
  DevTools-side `toolsremoved` event, which `captureEvents` already records.
