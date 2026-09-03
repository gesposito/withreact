## 1. The glyphs

- [ ] 1.1 Set the typographic apostrophe in the subhead, the first step's title and its text in `src/app/page.tsx`, and in the expectation `test/landing.test.tsx` pins; verify `grep -c "'s " src/app/page.tsx` counts only comment lines and `bun run test` passes

## 2. Gates

- [ ] 2.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
