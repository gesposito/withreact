## 1. The tree

- [x] 1.1 Untrack `openspec/changes/archive/2026-09-02-root-landing/review.md` and add `openspec/changes/**/review.md` and `.claude/worktrees/` to `.gitignore`; verify `git ls-files | grep -c review.md` prints 0 and `git check-ignore -q .claude/worktrees/x` exits 0

## 2. The project context

- [ ] 2.1 Reword the scope sentence in `openspec/config.yaml` without the review reference or the list of rejected framings; verify `grep -c "showcase review" openspec/config.yaml` prints 0 and `openspec validate --all --strict` passes

## 3. Gates

- [ ] 3.1 Run `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`; verify every command exits 0
