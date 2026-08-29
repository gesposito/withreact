Estimate: 3 h

## 1. Canvas, assets and adapter

- [x] 1.1 Add @excalidraw/excalidraw, `scripts/sync-excalidraw-assets.ts` wired to `prebuild`/`predev`, the git-ignore for `public/excalidraw/`, and `DiagramView` (client-only, asset path, CSS, `excalidrawAPI` callback installing `DiagramAdapter`); verify `bun run build` copies the fonts and the pane renders in `next dev` (0.75 h)
- [x] 1.2 Implement `buildSkeleton` (shape defaults, id resolution against call and existing ids, arrows, carried elements) as a pure module; verify `diagram-skeleton.test.ts` covers defaults, UNKNOWN_ID, arrows to existing ids and text shapes (0.5 h)

## 2. Tools

- [x] 2.1 Implement `diagram.get`, `diagram.add`, `diagram.fit`, `diagram.clear` over the adapter with `as`, `customData.by`, edit records and highlights; verify `diagram-tools.test.tsx` on `chrome152` with the fake adapter: result shapes, EMPTY, UNKNOWN_ID draws nothing, unchanged clear on empty canvas, decline reason relayed, NOT_READY before ready, annotations (0.75 h)

## 3. Room integration

- [ ] 3.1 Register the surface with the room (summary with the 60-label bound, catalog entries with badges and samples, withheld `diagram.export`, persistence of `surfaces.diagram`); verify `diagram-surface.test.tsx`: summary in `kickoff.snapshot`, reload restores elements with ids, withheld listed and absent from tools (0.5 h)
- [ ] 3.2 Prove the real canvas with `scripts/qa/kickoff-diagram.mjs` (Puppeteer `page.webmcp`, Chrome for Testing 152): add four boxes and three arrows, get, fit, clear declined with a reason; verify the transcript shows 7 elements with bound arrows, the labels rendered in a screenshot, and no font request outside the origin (0.5 h)
