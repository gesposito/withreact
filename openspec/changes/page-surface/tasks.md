Estimate: 2.5 h

## 1. Editor and adapter

- [x] 1.1 Add @measured/puck, the six-block config with styles, `PageView` (inline, client-only, collapsed left sidebar, Publish relabelled with the lock note) and `AdapterInstaller`/`PageAdapter`; verify the pane renders in `next dev` and `page-config.test.ts` checks defaults and prop names for the six types (0.75 h)

## 2. Tools

- [x] 2.1 Implement `page.get`, `page.insert_block`, `page.update_block`, `page.focus_block`, `page.remove_block` over the adapter with `as`, `props.by`, persisted `seq`, edit records and highlights; verify `page-tools.test.tsx` on `chrome152` with the fake adapter: result shapes, NOT_FOUND, decline reason relayed, NOT_FOUND removes without asking, NOT_READY before ready, annotations, adapter reinstall causes no tool-set change (0.75 h)

## 3. Publish and the published route

- [x] 3.1 Implement `onPublish` into `surfaces.page.published` with the header stamp, and `src/app/kickoff/page/page.tsx` rendering the published copy client-side with the empty state; verify `page-publish.test.tsx`: publish sets `published.at` in `page.get`, the route renders the blocks, the empty state shows without a publish, and `page.publish` is withheld and unregistered (0.5 h)

## 4. Room integration

- [ ] 4.1 Register the surface with the room (summary with the 100-block bound, catalog entries with badges and samples, persistence, sample hero); verify `page-surface.test.tsx`: summary in `kickoff.snapshot`, reload restores blocks and the published stamp (0.25 h)
- [ ] 4.2 Prove the real editor with `scripts/qa/kickoff-page.mjs` (Puppeteer `page.webmcp`, Chrome for Testing 152): get, insert Features/Pricing/CTA, update the hero, focus the hero, remove declined with "keep the hero", then a human Publish click and a visit to `/kickoff/page`; verify the transcript and a screenshot of the published route (0.25 h)
