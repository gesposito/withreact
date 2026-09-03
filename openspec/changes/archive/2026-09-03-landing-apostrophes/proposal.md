## Why

The landing's copy sets its apostrophes typographically (’), and the three
sentences `wrapper-claim-scope` added set theirs straight ('): the subhead, the
first step's title and its text. On the live page the subhead mixes the two in
one sentence.

## What Changes

- The three new strings in `src/app/page.tsx` use the typographic apostrophe
  like the rest of the page; the test that pins the step title follows.

No spec-level behaviour changes, hence `skip_specs: true`.

## Capabilities

No capability changes.

## Non-goals

No wording change; nothing outside `src/app/page.tsx` and its test.

## Demo beat

A judge reading the subhead sees one apostrophe style in it.
