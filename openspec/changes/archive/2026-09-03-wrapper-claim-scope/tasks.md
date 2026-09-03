## 1. The README

- [x] 1.1 Reword the README's opening so each product registers its tools from hooks and the wrapper is the path for a page with no tools of its own; verify `grep -c "registers its tools from hooks" README.md` prints 1

## 2. The landing

- [x] 2.1 Reword the subhead, the code card's foot line and the first "How it works" step in `src/app/page.tsx`, and update the step title `test/landing.test.tsx` pins; verify `bun run test` passes

## 3. Gates

- [x] 3.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
