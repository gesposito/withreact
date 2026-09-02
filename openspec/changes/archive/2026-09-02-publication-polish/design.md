## Context

The README already records the two walks (2026-09-01) with the shim's counts; the runbook that told the walker what to expect still carries Chrome's. The site's `package.json` is `private: true` with no `license` field; GitHub reads the LICENSE file for the About box, the field is for package tooling and readers. See proposal.md for why now.

## Goals / Non-Goals

**Goals:**
- Runbook, README and package metadata agree with what is live and what the walks saw.

**Non-Goals:**
- Restructuring the README or the runbooks.

## Decisions

**D1. Keep Chrome's counts in the runbook as the contrast, not replace them.** The shim's 13 is only meaningful next to Chrome's 10 / 14: the difference is the sticky scopes and the invisible declarative form, which is the point the walker should recognise.

**D2. Name where the checkout goes, not a URL.** The vendoring paragraph says the library is cloned beside this repository and that a clean clone installs from the committed tarballs. A repository URL carries the owner's account name, which tracked files here keep out, and the repository is not created yet — the link would 404 on the visitor the demo beat describes.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Nothing.

## Third-party packages

None added.

## Risks / Trade-offs

- [A reader cannot clone the library from the README alone] → the README says the checkout's name and where it goes, and that nothing but a change to the library needs it; the URL is the submission's to give, once the repository exists.
