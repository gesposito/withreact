Estimate: 3 h (stretch)

## 1. Model and helpers

- [x] 1.1 (stretch) Add `surfaces.plan` to the room store with `freeSlots`, `overlaps`, `parseWhen`, the current-week anchor and the sample events; verify `plan-model.test.ts` covers the prototype's free-slot cases, overlap detection, invalid input and the Monday anchor (0.5 h)

## 2. Tools and form

- [x] 2.1 (stretch) Implement `plan.get`, `plan.find_free_slot`, `plan.add_event`, `plan.move_event`, `plan.delete_event` over the store adapter with `as`, `by`, edit records and highlights; verify `plan-tools.test.tsx` on `chrome152`: result shapes, CONFLICT with conflicts listed, allowOverlap, NOT_FOUND, decline reason relayed, NOT_READY before ready, annotations (0.75 h)
- [x] 2.2 (stretch) Implement the `plan.schedule_review` form with `useAgentSubmit`; verify `plan-form.test.tsx`: agent submit fills without adding, human submit adds as the person's (0.25 h)

## 3. Calendar view

- [x] 3.1 (stretch) Add react-big-calendar and date-fns, `PlanView` (client-only, week view, drag and drop dispatching `move`, agent and touched styles, CSS import) installing the adapter; verify the pane renders in `next dev` and a drag updates `plan.get` in `scripts/qa/kickoff-plan.mjs` (0.75 h)

## 4. Room integration

- [x] 4.1 (stretch) Register the surface with the room (summary with the 50-event bound, catalog entries with badges and samples, withheld names, fourth pane in the default layout, persistence); verify `plan-surface.test.tsx`: summary in `kickoff.snapshot`, reload restores moved events, withheld listed, budget test still under 64 KB with four surfaces (0.5 h)
- [ ] 4.2 (stretch) Prove the real calendar with `scripts/qa/kickoff-plan.mjs` (Puppeteer `page.webmcp`, Chrome for Testing 152): find_free_slot, add the review, move it, delete declined with a reason, agent form fill then a human Schedule click; verify the transcript shows each result and the event on the calendar (0.25 h)
