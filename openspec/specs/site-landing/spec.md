# site-landing Specification

## Purpose
The landing page at the root of the site: the front door of react-model-context and its demo, so a person arriving with the bare URL learns what this is, sees the one import and one wrapper, and reaches the products and the code in one click.

## Requirements

### Requirement: The root presents the library
The page at `/` SHALL present react-model-context: an eyebrow naming WebMCP and `document.modelContext`, the headline "WebMCP for React.", a subhead stating that the library puts a React page's tools, authored from hooks or derived from what the page renders, under `document.modelContext`, as WebMCP tools shared in the tab by every caller of its tools, and an authored tool as a code block: a `useWebMCPTools` call carrying the brief's `brief.insert` definition, its foot naming the wrapper as the path for a page with no tools of its own. It SHALL then explain, in this order, how hooks register a page's tools, how the registry registers them, and how the person stays in charge, followed by the deriver's path for a page with no tools of its own: the wrapper in React, or a script tag or bookmarklet for a page one cannot edit. The copy SHALL follow the site's wording rules: "one import and one wrapper, no other app code", "shared in the tab by every caller of its tools", never "no code", "any React app", "real-time" or "multi-user", and no install command while nothing is published.

#### Scenario: Above the fold
- **WHEN** a person opens `/`
- **THEN** the document's first heading reads "WebMCP for React." and a code block on the page contains `useWebMCPTools([` and `"brief.insert"`

#### Scenario: The steps are in order
- **WHEN** the page renders
- **THEN** the section on how it works lists hooks, the registry and the person as three steps in that order, followed by the deriver's path with its script tag and bookmarklet

### Requirement: The root links to the products and the code
The page SHALL link to Handoff at `/handoff` and to Kickoff at `/kickoff` with each product's one-paragraph description, to the four editor tabs under `/kickoff`, and to the library and site repositories on GitHub; the primary action SHALL open Handoff and the second SHALL open the library repository.

#### Scenario: Primary actions
- **WHEN** the page renders
- **THEN** the link named "Open the demo" points to `/handoff` and the link named "Read the code" points to the library repository

#### Scenario: Every route is reachable
- **WHEN** the page renders
- **THEN** it contains links to `/handoff`, `/kickoff`, `/kickoff/brief`, `/kickoff/plan`, `/kickoff/diagram` and `/kickoff/page`

### Requirement: The root shares the frame and registers nothing
The page SHALL render the site header with the products nav and the WebMCP status pill, and SHALL register no tool: on a page with no state of its own, the registry stays empty.

#### Scenario: Frame present, registry empty
- **GIVEN** a fake model context is installed
- **WHEN** the landing page renders and settles
- **THEN** the header shows the nav with Handoff and Kickoff, and the fake lists no tool

#### Scenario: Server render
- **WHEN** the page is rendered on the server
- **THEN** the markup contains the headline and the links and no tool registration is attempted

### Requirement: The root lists what the library offers
The page SHALL list the library's four packages, `model-context`, `react-model-context`, `model-context-auto` and `model-context-drive`, each with what it contains and its entry points in the words of its README, each linking to the library repository.

#### Scenario: Four packages
- **WHEN** the page renders
- **THEN** a section titled "What the library gives you" names the four packages and every package's card links to the library repository
