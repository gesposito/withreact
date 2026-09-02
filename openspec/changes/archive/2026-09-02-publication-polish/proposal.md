## Why

The repository goes public before the submission closes. Three things a first visitor meets are wrong or missing: the ChatGPT runbook's expected tool counts are Chrome's (10 on an empty queue, 14 with the sample) while the app's shim lists 13 throughout (walked 2026-09-01, recorded in the README); the README names the library checkout `../react-model-context` twice without saying that it sits beside this repository or what a clean clone does without it; and the root `package.json` has no `license` field beside the MIT LICENSE file.

## What Changes

- `docs/qa/chatgpt-desktop.md`: steps 5, 8 and 10 and the record list carry the shim's counts and its budget (13 on Handoff whatever the queue holds, because its scopes are sticky and the declarative form is invisible to it, so mounting Handoff is the one tool-set change and the row reads 1 / 10; 21 in the room with the launch loaded), with Chrome's 10 / 14 and its 20 on the room before a launch kept as the contrast.
- README: the vendoring paragraph says the library checkout is cloned beside this repository, and that the committed tarballs are what a clean clone installs. No repository URL: the owner's account name is the kind of personal detail tracked files here keep out, and the repository does not exist yet, so the link would 404 on the visitor the demo beat describes.
- `package.json`: `"license": "MIT"`.

## Non-goals

- Any code or behaviour change; no new tests beyond what the README attribution test already covers.
- New walks; the records are in the README already.

## Demo beat

A judge lands on the repository from the submission: the license shows in GitHub's About box, the README says where the library checkout goes and that a clean clone does without it, and the runbook's numbers match what the ChatGPT app shows.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- none; documentation and metadata only, so the change sets `skip_specs: true`.

## Impact

- Changed: `docs/qa/chatgpt-desktop.md`, `README.md`, `package.json`.
