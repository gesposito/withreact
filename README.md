# withreact

The demo site for the WebMCP Challenge, live at https://webmcp.withreact.com.

Two products share one library (`react-model-context`, vendored from the `react-model-context` repository):

- **Handoff** (`/`) — a tracker shared in the tab by every caller of its tools: people in the UI, browser agents in Chrome or ChatGPT desktop, machine agents through Puppeteer `page.webmcp` or `chrome-devtools-mcp`. Items link to the app where the work happens.
- **Kickoff** (`/kickoff`) — a launch room: Brief (Tiptap), Diagram (Excalidraw), Page (Puck), Plan (react-big-calendar) as one tool set, so one instruction produces four artifacts in four real editors while the person keeps editing.

```bash
bun install
bun run sync-packages   # pack ../react-model-context packages into vendor/
bun run dev
```

The plan lives in `openspec/` (see `openspec/config.yaml` and `openspec/changes/`).

## Attribution

Tiptap, Excalidraw, Puck, react-big-calendar and react-grid-layout are MIT-licensed projects by their respective authors; their licenses ship in `node_modules` and are listed in the deployed page footer.

## License

MIT — see [LICENSE](LICENSE).
