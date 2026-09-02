## Context

`scripts/qa/devtools-mcp.mjs` launches Chrome for Testing with `--remote-debugging-port=<DEBUG_PORT>` and starts `chrome-devtools-mcp` with `--browserUrl http://127.0.0.1:<DEBUG_PORT>`; `DEBUG_PORT` is `QA_DEBUG_PORT` or 9333. It then lists the MCP server's pages and picks the first line containing the tracker URL or the origin. See proposal.md for the failure this produced.

## Goals / Non-Goals

**Goals:**
- The driver talks to the Chrome it launched, whatever else listens on the machine.
- The driver drives the tracker tab, whatever other tabs the browser holds.

**Non-Goals:**
- A port lease shared across drivers; each run picks its own.

## Decisions

**D1. Ask the OS for a free port.** A helper opens a `net` server on port 0, reads the assigned port, closes the server, and hands the number to both Chrome and the MCP server. The gap between closing and Chrome binding is a race in theory; in practice nothing else takes an ephemeral port in that window, and `QA_DEBUG_PORT` remains the deterministic override. Alternative: another fixed default, which only moves the collision.

**D2. Exact URL match.** Normalise the page's URL and the tracker URL by stripping one trailing slash and compare for equality; the origin-prefix fallback goes. Alternative: matching the tab title, which changes with the product's own state.

**D3. Record the port.** The report's `chrome` block gains `debugPort`, so a rerun can be compared with the log of the MCP server it talked to.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Nothing.

## Third-party packages

None added; `net` is Node's.

## Risks / Trade-offs

- [A CI that expects 9333 in logs] → none exists; the port is in the report.
