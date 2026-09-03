## Context

Three sentences and one step title, all copy; the page's structure, the tests'
structure and the spec's scenarios keep their shape.

## Decisions

- The subhead names both paths in one sentence, authored from hooks or derived
  from what the page renders, and keeps what goes under `document.modelContext`
  as the sentence's object.
- The card keeps the headline and the code block the spec pins; only its foot
  line says whom the wrapper is for.
- The first step's title changes so the three-step order (tools, registry,
  person) still reads as the library's flow; the test that pins the title
  follows it.
- The README's opening sentence changes in place; the rest of the README already
  describes the hooks.

## Risks

None at runtime: strings and a test expectation.
