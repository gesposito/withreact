Estimate: 2.5 h

## 1. Editor and adapter

- [x] 1.1 Add the Tiptap dependencies, `BriefView` (client-only, StarterKit, headings 1-3, `immediatelyRender: false`) and `BriefAdapter` installed into the surface handle on mount; verify `brief-adapter.test.ts` exercises the adapter over a mounted editor in jsdom (read, insert, replace, set block, clear, json round trip) (0.75 h)

## 2. Tools

- [ ] 2.1 Implement `brief.get`, `brief.insert`, `brief.set_heading`, `brief.clear` over the adapter with the markdown step, `as` and edit records; verify `brief-tools.test.tsx` on `chrome152` with the fake adapter: result shapes, NO_SUCH_HEADING / NO_SUCH_BLOCK, decline reason relayed, NOT_READY before ready, annotations (0.5 h)
- [ ] 2.2 Implement the `brief.selection` scope and `brief.replace_selection`; verify `brief-selection.test.tsx`: listed only with a selection on `chrome152`, sticky with NO_SELECTION on `chatgpt`, exact-range replacement (0.25 h)
- [ ] 2.3 Implement the `brief.sign_off` form with `useAgentSubmit`; verify `brief-signoff.test.tsx`: agent submit fills without signing, human submit signs and `brief.get` reports it (0.25 h)

## 3. Room integration

- [ ] 3.1 Register the surface with the room (summary, catalog entries with badges and samples, persistence of `surfaces.brief`, sample brief); verify `brief-surface.test.tsx`: summary shape in `kickoff.snapshot`, reload restores text and sign-off, sample sections present (0.25 h)
- [ ] 3.2 Prove the real editor with `scripts/qa/kickoff-brief.mjs` (Puppeteer `page.webmcp`, Chrome for Testing 152): get, insert under Risks, set_heading, select text then replace_selection, clear declined with a reason; verify the transcript shows each result and the document text after each step (0.5 h)
