@AGENTS.md

# withreact — working notes for agents

- The demo site for the WebMCP Challenge: https://webmcp.withreact.com, Vercel Hobby, no backend, no paid service. Next 16 App Router, React 19, Bun 1.4, CSS modules.
- Spec-first: read `openspec/config.yaml`, then the change under `openspec/changes/<name>/`. Build order: `site-shell` → `handoff-tracker` → `kickoff-room` → `brief-surface` → `diagram-surface` → `page-surface` → `plan-surface` (stretch) → `qa-drivers`. Tick a task only after `bun run check` (typecheck, format check, lint and tests) and `bun run build` pass.
- Library packages come from the `react-model-context` repository (checked out next to this one, `../react-model-context`) as vendored tarballs (`bun run sync-packages` → `vendor/*.tgz`, committed). After a library change, re-run it and commit the tarballs and lockfile.
- Port notes: a change may carry an untracked `reference.md` beside its proposal (git-ignored). Never name that source or its files in tracked files; call it "the prototype".
- Products: Handoff tracker at `/handoff` (the hub; items link to the app where the work happens), Kickoff room at `/kickoff` (Brief = Tiptap, Diagram = Excalidraw, Page = Puck, Plan = react-big-calendar; all MIT, client-only). The root `/` is the landing page for the library, not a product: it registers no tool.
- Docs wording: "one import and one wrapper, no other app code" (never "no code" / "any React app"); "shared in the tab by every caller of its tools" (never "real-time" / "multi-user"). Comments describe the code, not the diff.
- `NEXT_PUBLIC_WEBMCP_OT_TOKEN` is set in Vercel and `.env.local`; never print or commit it.
- Git: commit only when asked; no Co-Authored-By trailers.
