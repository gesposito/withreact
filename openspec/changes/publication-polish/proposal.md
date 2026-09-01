## Why

The repository goes public before the submission closes. Three things a first visitor meets are wrong or missing: the ChatGPT runbook's expected tool counts are Chrome's (10 on an empty queue, 14 with the sample) while the app's shim lists 13 throughout (walked 2026-09-01, recorded in the README); the README names the library checkout `../react-model-context` six times without saying where it can be cloned from; and the root `package.json` has no `license` field beside the MIT LICENSE file.

## What Changes

- `docs/qa/chatgpt-desktop.md`: step 5 and the record list carry the shim's counts (13 on Handoff whatever the queue holds, because its scopes are sticky and the declarative form is invisible to it; 21 in the room), with Chrome's 10 / 14 kept as the contrast.
- README: the first mention of `../react-model-context` links the public repository, https://github.com/gesposito/react-model-context, and says a clean clone does not need it.
- `package.json`: `"license": "MIT"`.

## Non-goals

- Any code or behaviour change; no new tests beyond what the README attribution test already covers.
- New walks; the records are in the README already.

## Demo beat

A judge lands on the repository from the submission: the license shows in GitHub's About box, the README says where the library lives, and the runbook's numbers match what the ChatGPT app shows.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- none; documentation and metadata only, so the change sets `skip_specs: true`.

## Impact

- Changed: `docs/qa/chatgpt-desktop.md`, `README.md`, `package.json`.
