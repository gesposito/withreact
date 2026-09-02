## 1. The nav slot

- [x] 1.1 Add an optional `leading` slot to `src/components/SiteNav.tsx`, rendered inside the nav before the links, and cover it in `test/site-nav.test.tsx` (rendered when passed, absent when not, the links and their `aria-current` unchanged either way); verify `bun run test` and `bun run build` pass

## 2. The Proof First landing

- [x] 2.1 Rebuild `src/app/page.tsx` and `src/app/landing.module.css` to the Proof First layout — two-line brand and the "Live demos" nav pill in `LandingHeader`, the hero, the code card and the honest Handoff panel mock, the How-it-works band with the script-tag row, the two demo cards with Kickoff's four tabs, the three callers, the mono footer with the numbers line — on the site's tokens, with the 900px and 720px breakpoints; verify `bun run test` and `bun run build` pass
- [x] 2.2 Extend `test/landing.test.tsx` for what the spec names on the new markup (the ordered steps and the script-tag paragraph inside the How-it-works region, the six routes, the two primary actions, one `h1`, `rel` on external links) and keep every existing scenario green; verify `bun run test` passes

## 3. The visual pass

- [x] 3.1 Screenshot `/` at 1440x900 (top and scrolled), 390x844 and 430x932, and `/handoff` and `/kickoff` at 390x844 to prove the nav slot changed neither product, against `bun run dev` with Puppeteer; verify the shots are saved under `scripts/qa/reports/landing-proof-first/`, reviewed, and what they show is fixed

## 4. Gates

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
