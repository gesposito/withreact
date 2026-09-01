## Context

The README already records the two walks (2026-09-01) with the shim's counts; the runbook that told the walker what to expect still carries Chrome's. The site's `package.json` is `private: true` with no `license` field; GitHub reads the LICENSE file for the About box, the field is for package tooling and readers. See proposal.md for why now.

## Goals / Non-Goals

**Goals:**
- Runbook, README and package metadata agree with what is live and what the walks saw.

**Non-Goals:**
- Restructuring the README or the runbooks.

## Decisions

**D1. Keep Chrome's counts in the runbook as the contrast, not replace them.** The shim's 13 is only meaningful next to Chrome's 10 / 14: the difference is the sticky scopes and the invisible declarative form, which is the point the walker should recognise.

**D2. Link the public library URL at the first `../react-model-context` mention only.** One link is enough; the vendoring paragraph already explains that a clean clone installs from the committed tarballs.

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

- [The library repository is not public yet when this lands] → the link resolves once it is created; the owner creates it before the site's repository.
