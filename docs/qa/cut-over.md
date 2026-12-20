# The cut-over

`https://webmcp.withreact.com` is served by the current deployment until this
site takes it over. This is the order that happens in, what is checked at each
step, and how to put it back.

Everything before the domain move is reversible and costs nothing. The move
itself is two clicks in the Vercel dashboard and is the owner's.

## Before the move

1. **Refresh the build plan.** `bun run seed` rewrites `public/seed/handoff.json`
   from the OpenSpec changes of this repository and of the library; commit it, so
   a first visit imports the plan as it stands on the day.
2. **The whole suite, locally.**

   ```bash
   bun run check    # typecheck, format check, lint and tests
   bun run build
   ```

3. **The drivers, locally.** `bun run dev` in one terminal, then `bun run qa:all`
   in another: Handoff on Chrome for Testing 152 and 153, the Kickoff room, and
   the same tab through `chrome-devtools-mcp`. Every run leaves a transcript in
   `scripts/qa/reports/`; `qa:all` exits non-zero if any named check failed.
4. **Deploy a preview** from the branch that will serve the domain.
5. **Headers on the preview.**

   ```bash
   curl -sI <preview-url> | grep -i '^permissions-policy:'
   curl -sI <preview-url> | grep -ci '^origin-trial:'
   ```

   `tools=(self)` and `1`. The token is set per environment in the Vercel
   project; it is never printed here, and the count is what is checked.

6. **The drivers against the preview.**

   ```bash
   QA_URL=<preview-url> bun run qa:all
   ```

   The drivers launch their own Chrome with `--enable-features=WebMCP`, so they
   do not depend on the origin trial and run against any origin. The trial itself
   is checked by hand in step 7, because it is the flag-less browser that matters.

7. **The two checklists**, walked once each:
   [`chatgpt-desktop.md`](chatgpt-desktop.md) and
   [`origin-trial.md`](origin-trial.md). On the preview origin the origin-trial
   check is the _negative_ half — the pill reads **none** there, because a token
   is bound to one origin. The positive half is checked after the move.
8. **Parity with what is live now.** Open the current deployment and the preview
   side by side: both products reachable, the header pill, the panel and the
   activity feed present, and no console errors in the preview's transcripts
   (`consoleErrors` is empty in every report, or `qa:all` would have failed).

## The move (owner)

9. In the Vercel dashboard, remove `webmcp.withreact.com` from the current
   deployment's project and add it to this site's project. The current
   deployment's project keeps its own `*.vercel.app` URL and stays reachable;
   nothing is deleted.
10. Confirm the domain's environment variable is set on the project that now
    serves it: without `NEXT_PUBLIC_WEBMCP_OT_TOKEN` at build time, no
    `Origin-Trial` header is sent and a stock Chrome falls back to **none**. It is
    a build-time value, so a project that gains it needs a redeploy, not a restart.

## After the move

11. **Headers on the domain.**

    ```bash
    curl -sI https://webmcp.withreact.com/ | grep -i '^permissions-policy:'
    curl -sI https://webmcp.withreact.com/ | grep -ci '^origin-trial:'
    ```

    `tools=(self)` and `1`, from the new project.

12. **The trial, on a browser nobody prepared.** Steps 1-3 of
    [`origin-trial.md`](origin-trial.md) against the production origin: the pill
    reads **Chrome** with no flag set.
13. **The drivers against the domain.** `QA_URL=https://webmcp.withreact.com bun
run qa:all`, so what a judge opens is what was checked.
14. **Record it in the README**: the date, the Chrome for Testing builds the
    drivers ran on, and what the two checklists observed.

## Rollback

Move the domain back to the current deployment's project. It never stopped
serving its own URL, so the rollback is the same two clicks and no rebuild.
Anything found after the move — a missing header, a client the pill cannot find —
is a reason to move it back first and fix afterwards.

## Through the judging window

The site has to stay up, free and unrestricted while judging runs. Nothing here
adds a backend, a paid plan or a rate limit, and no step above spends money;
keep it that way until the window closes.
