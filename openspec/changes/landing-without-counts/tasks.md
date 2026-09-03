## 1. The counts

- [x] 1.1 Remove the `NUMBERS` constant, its span and the spacer from the footer in `src/app/page.tsx`, drop "52 KB" from the aside, and delete the `ldFootNums` and `ldFootGap` rules (both breakpoints) from `src/app/landing.module.css`; verify `bun run test` and `bun run build` pass and `grep -n -E "NUMBERS|ldFootNums|ldFootGap|52 KB" src/app/page.tsx src/app/landing.module.css` prints nothing

## 2. The test

- [x] 2.1 Add a scenario to `test/landing.test.tsx` asserting the rendered page's text carries no test count, change count or kilobyte figure, and keep every existing scenario green; verify `bun run test` passes

## 3. Gates

- [ ] 3.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
