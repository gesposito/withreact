## Purpose

The landing page at the root of the site: the front door of react-model-context and its demo, so a person arriving with the bare URL learns what this is, sees a real tool authored from hooks and the packages the library ships, and reaches the products and the code in one click.

## MODIFIED Requirements

### Requirement: The root presents the library
The page at `/` SHALL present react-model-context: an eyebrow naming WebMCP and `document.modelContext`, the headline "WebMCP for React.", a subhead stating that the library puts a React page's tools, authored from hooks or derived from what the page renders, under `document.modelContext`, as WebMCP tools shared in the tab by every caller of its tools, and an authored tool as a code block: a `useWebMCPTools` call carrying the brief's `brief.insert` definition, its foot naming the wrapper as the path for a page with no tools of its own. It SHALL then explain, in this order, how hooks register a page's tools, how the registry registers them, and how the person stays in charge, followed by the deriver's path for a page with no tools of its own: the wrapper in React, or a script tag or bookmarklet for a page one cannot edit. The copy SHALL follow the site's wording rules: "one import and one wrapper, no other app code", "shared in the tab by every caller of its tools", never "no code", "any React app", "real-time" or "multi-user", and no install command while nothing is published.

#### Scenario: Above the fold
- **WHEN** a person opens `/`
- **THEN** the document's first heading reads "WebMCP for React." and a code block on the page contains `useWebMCPTools([` and `"brief.insert"`

#### Scenario: The steps are in order
- **WHEN** the page renders
- **THEN** the section on how it works lists hooks, the registry and the person as three steps in that order, followed by the deriver's path with its script tag and bookmarklet

## ADDED Requirements

### Requirement: The root lists what the library offers
The page SHALL list the library's four packages, `model-context`, `react-model-context`, `model-context-auto` and `model-context-drive`, each with what it contains and its entry points in the words of its README, each linking to the library repository.

#### Scenario: Four packages
- **WHEN** the page renders
- **THEN** a section titled "What the library gives you" names the four packages and every package's card links to the library repository
