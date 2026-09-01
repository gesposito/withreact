Estimate: 0.75 h

## 1. The devtools-mcp driver

- [ ] 1.1 `scripts/qa/devtools-mcp.mjs`: a free-port helper (Node `net`, port 0) used unless `QA_DEBUG_PORT` is set, the port passed to Chrome and to `--browserUrl`, written to the report's `chrome` block as `debugPort`; the page match an exact URL compare with one trailing slash tolerated; README's QA lines name `QA_DEBUG_PORT` as an override; verify `bun run lint`, then `QA_URL=https://webmcp.withreact.com bun run qa:mcp` passes 11 of 11 while a listener holds 9333 (`nc -l 9333` in another shell, or the ChatGPT desktop app), and the report names the port — 0.75 h
