## Why

Every tool behaviour in Handoff and Kickoff is specified as checkable "with the testing fake in vitest or with the Puppeteer page.webmcp driver"; the fake covers the unit level, and the driver is what proves the same tool set on a real Chrome for Testing with WebMCP on, the way a machine agent reaches the open tab. The drivers also carry the two checks no script can automate — the ChatGPT desktop run and the origin-trial check on a stock, flag-less Chrome — and the cut-over checklist that moves the domain from the current deployment.

## What Changes

- `scripts/qa/lib.mjs`: launch Chrome for Testing (152 and 153, resolved from `CHROME_FOR_TESTING_152/153` or downloaded into `.cache/` by `@puppeteer/browsers`), instrument `document.modelContext`, list tools, invoke one with JSON arguments, unwrap results, collect `page.webmcp` events, screenshot, write a JSON report.
- `scripts/qa/tracker.mjs`: the Handoff run — 10 tools at load, 14 with the sample, the machine claim/progress as "Claude Code", the decline path through a real dialog click, the sprint form through `page.webmcp`, the seed import on a fresh profile, the app link on a card.
- `scripts/qa/kickoff.mjs`: the Kickoff run — the room's snapshot, one write per surface, the scope flip on pane focus, publish withheld — against the tool names the `kickoff-room` and `*-surface` changes define.
- `scripts/qa/devtools-mcp.mjs`: chrome-devtools-mcp over stdio against a debugging port: `list_pages`, `select_page`, `list_webmcp_tools`, `execute_webmcp_tool` on `item.claim`.
- `docs/qa/chatgpt-desktop.md` and `docs/qa/origin-trial.md`: the manual checklists (the person signs in and toggles "Enable site tools" themselves; nothing in the app or the flags is automated).
- `docs/qa/cut-over.md`: seed refresh, parity checks, domain move, the current deployment kept reachable, rollback.
- `qa:*` scripts in `package.json`; `puppeteer-core` and `@puppeteer/browsers` as dev dependencies.

## Non-goals

- Replacing vitest: unit behaviour stays in the fake-backed tests of each change.
- A CI job: the drivers need a downloaded Chrome and ~1 min each; they run locally before a deploy.
- Recording the demo video (a separate, human task).

## Demo beat

Not a beat: the drivers are what lets the README say "verified on Chrome for Testing 152 and 153 on <date>" with numbers next to each tool, and what a judge can re-run.

## Capabilities

### New Capabilities
- none — the drivers exercise behaviour specified by `handoff-tracker`, `kickoff-room` and the surface changes; they add no product behaviour, so this change sets `skip_specs: true`.

### Modified Capabilities
- none

## Impact

- New: `scripts/qa/{lib,tracker,kickoff,devtools-mcp}.mjs`, `docs/qa/{chatgpt-desktop,origin-trial,cut-over}.md`, `scripts/qa/reports/` (git-ignored), `.cache/` (git-ignored).
- `package.json`: `qa:tracker`, `qa:kickoff`, `qa:mcp`, `qa:all` scripts; dev deps `puppeteer-core`, `@puppeteer/browsers`.
- Vercel: the domain move at cut-over (owner action, documented).
