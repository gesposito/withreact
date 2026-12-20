# The ChatGPT desktop run

The one client no driver reaches. Puppeteer and `chrome-devtools-mcp` both speak
to Chrome's native WebMCP client; the ChatGPT desktop app carries a shim of its
own with a different budget and different scope behaviour, and it is driven by a
person signing in and typing. So this is a checklist with the numbers to expect,
walked by hand before a release.

Nothing here is automated, and nothing in the app or in `chrome://flags` is
touched by a script.

## Before you start

- The ChatGPT desktop app, signed in by you.
- A build of the site the app can open: the deployment, or `bun run dev` on this
  machine.
- The page's own tools are what is being checked, so start from a queue you can
  recognise: open `/handoff`, and use the header menu's **Load the build plan** or
  the empty queue's **Load sample**.

## What the shim costs

| limit                     | value                              | where it shows                                        |
| ------------------------- | ---------------------------------- | ----------------------------------------------------- |
| tool-set changes per turn | 10, warned at 6                    | the panel's **Tool-set changes this session** row     |
| descriptors               | 64 KB                              | a tool set over it is refused                         |
| a call                    | about 20 s before the app moves on | a pane still loading answers `NOT_READY`, never hangs |

## The walk

1. Open the site's `/handoff` in the app's in-app browser. The root is the
   landing page and registers no tool; the tracker is what this walk checks.
2. Turn its **Site tools** popover on for this page ("Enable site tools").
3. The status pill in the header reads **ChatGPT**. It reading **none** means the
   page has no client yet: the popover is off, or the page was opened before it
   was turned on — reload and look again.
4. Open **what the agent can see** (the panel at the edge of the page). Its client
   line reads `chatgpt-shim · ChatGPT`, and under it `scopes sticky ·
SCOPE_INACTIVE while off`.
5. On Handoff the panel's catalog lists **13 tools**, and stays at 13 whatever
   the queue holds: this client's scopes are sticky, so the `review.*` and
   `blocked.*` pairs are registered up front rather than when the queue has
   something in review or blocked, and `sprint.start` is absent, the declarative
   `<form toolname>` being invisible to the shim. Chrome's native client is the
   contrast — **10** on an empty queue, **14** with the sample.
6. Ask the app, in the thread, to read the tracker and claim an item — for
   example: _read the tracker and take the rate limiter item, then note that you
   reproduced it_. Expect `tracker.snapshot`, then `item.claim` and
   `item.progress`; the card moves to In progress, the note appears on it, and
   the workers strip counts the item under the browser's agent, named
   **ChatGPT**. A call from the app carries no `as`: `as` is for a machine agent
   reaching the tab through DevTools.
7. Scope stickiness: approve and close the item that was in review, so nothing is
   in review. On this client the `review.*` tools **stay listed** and answer
   `SCOPE_INACTIVE` — they do not disappear. Chrome's native client unregisters
   them instead; both are correct, and this is the difference to see.
8. Read the panel's **Tool-set changes this session** row. Mounting Handoff is
   the one change, and loading the sample adds none — the sticky scopes were
   registered with the mount — so nothing else on this page moves the row: it
   reads **1 / 10**, well under the warn tick at 6.
9. Ask for something destructive — _archive the done items_. The page asks in a
   dialog: decline it with a reason in your own words. The reason comes back to
   the app as the tool's result, and the thread quotes it.
10. Open `/kickoff` and load the sample launch. The whole room — four panes —
    lists **21 tools** with the launch loaded and costs **one** tool-set change:
    the row moves by one, not by four. Compare Chrome's count only in the same
    state: the **20** the README records is the room before a launch, where
    `brief.replace_selection` is waiting for a selection and the two
    `<form toolname>` tools a launch renders — invisible to the shim in any
    state — are not there yet.
11. Open `/kickoff/page` — the Page editor on a tab of its own, which is what a
    caller gets pointed at when the work is on one editor. The panel lists that
    editor's tools alone: no `kickoff.snapshot`, no `kickoff.focus_pane`,
    nothing of the other three editors, and no `kickoff · the room` group; what
    it withholds is `page.publish` and `kickoff.reset`. Chrome lists **5** here,
    and **5** on `/kickoff/brief`, **4** on `/kickoff/diagram` and **6** on
    `/kickoff/plan` with the launch loaded — the Brief's and the Plan's counts
    each include a `<form toolname>` tool this client cannot see, so expect one
    fewer on those two. Write down what the shim lists on each. The nav in the
    header moves between them and back to the room, where the whole set is there
    again.
12. Go back to the Brief — its own tab at `/kickoff/brief`, or the room — and
    select a sentence in it, then ask the app to rewrite the selection.
    `brief.replace_selection` is offered; collapse the selection and it **stays
    listed** on this client, answering `NO_SELECTION` when there is nothing
    selected.
13. Ask for `page.publish`. There is no such tool: publishing is withheld and the
    panel lists it under what this page never registers. The app should say so
    rather than press the button.

## What to write down

In the README, under Handoff and Kickoff, record only what you saw:

- the date of the run, and the app version;
- what the pill and the panel's client line read;
- the tool counts at each step (**13** on Handoff whatever the queue holds,
  against Chrome's 10 / 14; **21** in the room with the launch loaded, for one
  change, against Chrome's 20 on the room before a launch; and one count per
  editor's own tab, against Chrome's 5 / 4 / 5 / 6 for Brief, Diagram, Page and
  Plan);
- the budget row after the whole walk;
- whether the scoped tools stayed listed when their scope went off;
- the reason your decline handed back, and that the thread received it.

Never write down a run that was not walked, and never soften a number: if the
count was different, the number in the README changes, not the observation.
