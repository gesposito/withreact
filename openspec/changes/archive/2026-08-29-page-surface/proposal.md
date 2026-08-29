## Why

The landing page is the artifact a launch is judged by, and "draft the landing page from the brief" is the beat where the agent's work is most visible: sections appear in a real page builder while the person is elsewhere. The Page surface puts Puck in the Kickoff room with block tools that insert, edit, point and remove - and a Publish button that is never a tool.

## What Changes

- The Page surface for the Kickoff room, conforming to `kickoff-surface-contract`: a Puck 0.20 editor rendered inline (no iframe) and client-only, with six block types (Hero, Heading, Text, Features, Pricing, CTA), stored as Puck data in `surfaces.page`.
- Tools: `page.get` (read), `page.insert_block`, `page.update_block`, `page.focus_block` (the agent points before it edits), `page.remove_block` (asks).
- Withheld: `page.publish` - the person's Publish stores a published copy, shows the "Published" stamp, and renders it at `/kickoff/page`.
- Blocks inserted by an agent carry the actor; summary for `kickoff.snapshot`: title, blocks, published.

## Capabilities

### New Capabilities
- `page-surface`: the Page pane, its five tools, the human publish, its summary and its persistence.

### Modified Capabilities
- none

## Impact

- New dependency: @measured/puck 0.20.2 (MIT).
- New static route `/kickoff/page` rendering the published copy client-side from `kickoff:v1`.
- Adds `surfaces.page` to `kickoff:v1`.
- Depends on `kickoff-room`.

## Non-goals

- No `page.publish`, `page.delete`, `page.replace_all`, undo or redo tools; no selection scope in this change (a later change may add `page.selection`).
- No hosting of the published page beyond the tab; no images.

## Demo beat

The page has a hero. The agent calls `page.get`, then inserts Features, Pricing and CTA in three calls; each new block glows as it lands. It asks to remove the hero; the dialog opens, the person types "keep the hero" and declines; the agent quotes the reason back. Publish is a locked button with "withheld from agents" beside it; the person presses it and `/kickoff/page` shows the page.
