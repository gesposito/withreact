## Why

The entry is named "WebMCP for React", and its two products get their tools
from the library's hooks. The landing still leads with the other path: the
headline "One import and one wrapper." over the `<AutoTools>` snippet, the
deriver's wrapper for a page with no tools of its own. Measured today on the
four Kickoff editors, the deriver registers buttons, reads nothing back and
exposes destructive actions, so it is a floor for a page with no tools, not the
way the products work. The landing has to lead with the authored path, and it
says nothing yet about what the library actually contains.

## What Changes

- The headline reads "WebMCP for React."; the document title follows it.
- The code card shows an authored tool: a `useWebMCPTools` call with a
  shortened, faithful excerpt of the brief's `brief.insert` definition, under
  the file's name; its foot names the wrapper as the path for a page with no
  tools of its own.
- The first "How it works" step is about hooks (`useWebMCPTools`,
  `useSnapshotTool`, a tool's life bound to its component, the ChatGPT desktop
  shim's `SCOPE_INACTIVE`); the aside covers the deriver's path: the wrapper in
  React, or the script tag and bookmarklet for a page one cannot edit.
- A section "What the library gives you" lists the four packages with what each
  contains and its entry points, in the words of the READMEs, each linking to
  the library repository.
- `site-landing` is modified for the headline, the code block, the steps and
  the aside, and gains a requirement for the packages section.

## Capabilities

The `site-landing` requirement "The root presents the library" changes its
wording; a requirement "The root lists what the library offers" is added.

## Non-goals

No design change beyond one more section in the existing card grid; no route
that mounts `<AutoTools>`; nothing on `/handoff` or `/kickoff`; no seed change
inside this change (the build-plan seed is refreshed after the archive, as for
every change); no counts of any kind on the page.

## Demo beat

A judge opening the bare URL reads the entry's name as the headline, a real
tool definition as the proof, and, one scroll down, the four packages the
library ships and what each one is for.
