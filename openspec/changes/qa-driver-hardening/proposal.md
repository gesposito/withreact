## Why

`bun run qa:mcp` hands chrome-devtools-mcp a fixed port, 9333. On 2026-09-01 the ChatGPT desktop app was listening there, so the MCP server attached to the app's browser instead of the driver's own Chrome, and the driver's page match — a substring test that also accepts the origin as a prefix — then picked the Kickoff tab and reported `item.claim` as missing. The site was fine; the driver misreported it. A driver a maintainer runs on a busy machine must not depend on one port being free or on tab order.

## What Changes

- The driver launches its Chrome on a free port it asks the operating system for, unless `QA_DEBUG_PORT` is set; the port is written into the report.
- The page match compares the page's URL exactly (the tracker's own URL, with or without the trailing slash), never a prefix, so a Kickoff tab cannot shadow the tracker.
- The README's QA section names `QA_DEBUG_PORT` as an override, not a default.

## Non-goals

- Changing the checks the driver runs, the other drivers, or the report shape beyond the port field.
- Protecting two driver runs on the same machine at the same time from each other.

## Demo beat

Nothing on the site: `bun run qa:mcp` passes its 11 checks with the ChatGPT desktop app open on 9333.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- none; tooling only, so the change sets `skip_specs: true`.

## Impact

- Changed: `scripts/qa/devtools-mcp.mjs` (port, page match, report field), `README.md` (one line).
