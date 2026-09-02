# The origin-trial check

A judge opens the site in the Chrome they already have, with no flags. That
works only through the WebMCP origin trial: a token registered for one origin,
sent as an `Origin-Trial` header on every response and rendered as an
`origin-trial` meta tag. This checklist is how that is proven on a browser
nobody prepared — and how the preview origin is shown to be a different origin,
where the same token means nothing.

The token lives in the Vercel project's environment and in a local `.env.local`.
It is never printed, pasted into a report, or committed; the steps below check
that the header is *there*, never what it says.

## Before you start

- A stock Chrome in the trial's range (149-156), the one a visitor would have.
- A profile where `chrome://flags/#enable-webmcp-testing` is **Default**. If it
  was ever enabled, this check proves nothing: set it back to Default, relaunch,
  and confirm the flag page says Default before going on.
- The production origin, and one preview deployment URL.

## The walk

1. On the production origin, from a terminal:

   ```bash
   curl -sI https://webmcp.withreact.com/ | grep -i '^permissions-policy:'
   curl -sI https://webmcp.withreact.com/ | grep -ci '^origin-trial:'
   ```

   The first prints `permissions-policy: tools=(self)`. The second prints `1` —
   the count, not the token.

2. Open the production origin in the stock Chrome — the bare URL, the landing
   page a judge arrives at. The status pill reads **Chrome**, and its popover
   says the page's tools are registered on the browser's WebMCP client. That is
   the trial working: no flag was set.

3. Follow the landing's first action to `/handoff`, the tracker, and open **what
   the agent can see**. The client line reads `chrome-native · Chrome <version>`,
   and the catalog lists the product's tools — 10 on an empty Handoff queue, 14
   with the sample.

4. Open the preview deployment's `/handoff` in the same browser. The pill reads
   **none**, and its popover names the two ways in: the flag, or the ChatGPT
   desktop app. This is the point of the check: a trial token is bound to one
   origin, so a `*.vercel.app` preview has no client until someone turns the
   flag on. The panel's console still offers **Use the in-page polyfill**, which
   installs the library's testing fake so the tool list and the console work with
   no browser agent behind them; the pill then reads **polyfill**.

5. If the pill ever reads **blocked**, a registration was refused with
   `NotAllowedError`: the `tools` Permissions-Policy feature does not allow the
   document. The site sends `Permissions-Policy: tools=(self)`; an embedding
   frame would have to allow it too.

## What to write down

In the README, record the date, the Chrome version, and the two readings —
production **Chrome**, preview **none**. Note the trial's end (Chrome 156) beside
them, because the pill goes back to **none** on a browser past it and the flag
becomes the way in again.

If a run finds the production origin reading **none**, the token is missing or
expired for that origin: check the Vercel project's environment variable and
redeploy, and do not record the check as passed.
