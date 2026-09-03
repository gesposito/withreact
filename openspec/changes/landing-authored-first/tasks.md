## 1. The hero and the code card

- [x] 1.1 Set the headline and the document title to "WebMCP for React", replace the code card's tokens with the `useWebMCPTools` / `brief.insert` excerpt under the file's name, and reword its foot; verify `grep -c "WebMCP for React." src/app/page.tsx` prints at least 1

## 2. How it works, and the packages

- [x] 2.1 Make the first step about hooks, move the wrapper into the aside, and add the "What the library gives you" section with the four packages; verify `grep -c "model-context-drive" src/app/page.tsx` prints at least 1

## 3. The tests

- [ ] 3.1 Update `test/landing.test.tsx` for the headline, the code block, the first step and the aside, and add the "Four packages" scenario; verify `bun run test` passes

## 4. Gates

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
