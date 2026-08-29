Estimate: 4 h

## 1. Harness

- [x] 1.1 Add `puppeteer-core` and `@puppeteer/browsers` as dev deps, `.gitignore` entries for `.cache/` and `scripts/qa/reports/`, and `scripts/qa/lib.mjs` (Chrome resolution/download, launch with `--enable-features=WebMCP`, `waitForServer`, `INSTRUMENT`, `page.webmcp` event capture, `invoke`, `unwrap`, report writer); verify `node scripts/qa/lib.mjs --self-test` launches 152, opens `about:blank`, reports the version and exits 0 — 1.25 h

## 2. Runs

- [x] 2.1 `scripts/qa/tracker.mjs` (fresh profile → seed import; sample → 10/14 tools; `item.claim`/`item.progress` as "Claude Code" via `page.webmcp`; decline path with a real dialog click and the reason in the result; `sprint.start` via `page.webmcp` and a Start click; app link on a card) and `qa:tracker` script; verify the report's `ok` is true on 152 and 153 against `next dev` — 1.25 h
- [ ] 2.2 `scripts/qa/kickoff.mjs` (snapshot, one write per surface, scope flip on pane focus, publish absent) written against the tool names in `kickoff-room` and the surface changes, and `qa:kickoff`; verify `ok` on 152 once `kickoff-room` ships (stretch until then) — 0.75 h (stretch)
- [ ] 2.3 `scripts/qa/devtools-mcp.mjs` (debugging port, spawn chrome-devtools-mcp, `tools/list`, `list_pages`, `select_page`, `list_webmcp_tools`, `execute_webmcp_tool` on `item.claim`) and `qa:mcp`; verify the report shows the machine chip at count 1 after the call — 0.5 h

## 3. Checklists and cut-over

- [ ] 3.1 Write `docs/qa/chatgpt-desktop.md` (steps the person performs, expected counts and stickiness, what to note in the README) and `docs/qa/origin-trial.md` (stock Chrome, production vs preview origin); verify by walking each once and recording the date and the observations in the README — 0.5 h (owner-assisted)
- [ ] 3.2 Write `docs/qa/cut-over.md` and `qa:all`; verify by running `bun run qa:all` against the preview URL, then the owner moves the domain and `curl -I https://webmcp.withreact.com/` shows both headers — 0.5 h (owner-assisted; last)
