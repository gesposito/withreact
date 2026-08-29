## Context

See proposal.md. The prototype proved the five tools on Tiptap 3 with a small markdown step; the room's contract (kickoff-room design D1) moves registration out of the editor component and behind an adapter.

## Goals / Non-Goals

**Goals:** the prototype's behaviour inside the contract; the person's selection as the only scope; the sign-off as the product's declarative form.

**Non-Goals:** suggestion marks, comments, export, collaborative editing.

## Decisions

- **Adapter over the Tiptap editor.** `BriefAdapter` exposes `markdown()`, `headings()`, `selection()`, `insertAt(pos, html, keepSelection)`, `replaceRange(from, to, html)`, `setBlock(pos, level)`, `clear()`, `json()`, `load(json)`, `onChange(cb)`. Tools depend only on this; tests use an in-memory adapter over a plain block list. Why: jsdom can mount Tiptap, but the fake adapter keeps the tool tests fast and lets `NOT_READY` be tested without the editor.
- **Markdown in, HTML into ProseMirror.** Keep the prototype's small `markdownToHtml` (headings 1-3, bullets, paragraphs, bold, italic, code) rather than a markdown extension: smaller, and the agent-facing contract stays "light markdown".
- **Selection scope.** `brief.selection` is a `<ToolScope prefix="brief.selection">` driven by `editor.state.selection.empty`, debounced 150 ms, `sticky` on the shim; the tool name stays `brief.replace_selection` (the scope prefix is the registration group, not the name).
- **Sign-off form.** `<form toolname="brief.sign_off">` with one `note` textarea and the Sign off button, `useAgentSubmit` as in the tracker's `SprintForm`; agent submits fill and return, human submits sign. No `toolautosubmit`.
- **Persistence.** `editor.getJSON()` on `update`, debounced 300 ms, into `surfaces.brief.doc`; `immediatelyRender: false` and `shouldRerenderOnTransaction: false` as in the prototype.
- **Lazy view.** `next/dynamic(() => import("./BriefView"), { ssr: false })`; the Tools component is a plain client component imported statically by the room.

## Tools

| name | scope | reads/writes | confirms | withheld |
|---|---|---|---|---|
| brief.get | always | reads (untrusted) | no | - |
| brief.insert | always | writes | no | - |
| brief.set_heading | always | writes | no | - |
| brief.clear | always | writes, destructive | yes | - |
| brief.replace_selection | brief.selection | writes | no | - |
| brief.sign_off | form (Chrome) | agent fills, person signs | human press | - |
| brief.export | - | - | - | not registered |

## Storage

`kickoff:v1` → `surfaces.brief = { doc: TiptapJSON, signedOff: { at, note } | null }`.

## Third-party packages

| package | version | license |
|---|---|---|
| @tiptap/react | 3.30.5 | MIT |
| @tiptap/starter-kit | 3.30.5 | MIT |
| @tiptap/pm | 3.30.5 | MIT |

## Risks / Trade-offs

- [Selection flicker enabling and disabling the scope on Chrome] → 150 ms debounce; sticky on the shim.
- [Agent inserts move the person's caret] → insert keeps and restores the selection, as the prototype does.
- [Two forms in the room if Plan ships] → acceptable: the config asks for at least one per product; `brief.sign_off` is the room's form, `plan.schedule_review` is stretch.
