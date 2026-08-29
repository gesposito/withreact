## Why

The brief is where a launch starts and where the person keeps typing while the agent works elsewhere; it is also the source the agent reads before it draws the diagram or drafts the page. Kickoff's first surface is a real document editor (Tiptap 3) with tools that insert, restructure and rewrite - and one thing that stays with the person: signing the brief off.

## What Changes

- The Brief surface for the Kickoff room, conforming to `kickoff-surface-contract`: a Tiptap 3 editor (StarterKit, headings 1-3) rendered client-only, stored as document JSON in `surfaces.brief`.
- Tools: `brief.get` (read), `brief.insert` (markdown, at the end or under a heading), `brief.set_heading` (promote or demote a block), `brief.clear` (asks), and `brief.replace_selection` in the `brief.selection` scope (only while the person holds a selection).
- One declarative form `brief.sign_off`: the agent may fill the note, the person presses Sign off; a signed brief shows the stamp and the snapshot's `signedOff`.
- Summary for `kickoff.snapshot`: headings, word count, sign-off.
- Sample brief for the sample launch: Goal, Audience, Scope, Risks.

## Capabilities

### New Capabilities
- `brief-surface`: the Brief pane, its five tools, its form, its summary and its persistence.

### Modified Capabilities
- none

## Impact

- New dependencies: @tiptap/react, @tiptap/starter-kit, @tiptap/pm 3.30.5 (MIT).
- Adds `surfaces.brief` to `kickoff:v1`.
- Depends on `kickoff-room` (contract, store, catalog).

## Non-goals

- No collaborative cursors, comments or suggestion marks (the "Redline" idea stays out).
- No export or publish tool: `brief.export` is not registered.
- No rich markdown beyond headings, bullets, paragraphs, bold, italic and code.

## Demo beat

The person types "Audience: teams of five" under Audience. They ask for a Risks section; three bullets appear under "Risks" while their cursor stays put. They select a sentence; `brief.replace_selection` lights up in the panel; "tighten this" rewrites just that sentence. The Sign off button stays theirs.
