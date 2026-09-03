# site-landing Specification

## Purpose
The landing page at the root of the site: the front door of react-model-context and its demo, so a person arriving with the bare URL learns what this is, sees the one import and one wrapper, and reaches the products and the code in one click.

## Requirements

### Requirement: The root presents the library
The page at `/` SHALL present react-model-context: an eyebrow naming WebMCP and `document.modelContext`, the headline "One import and one wrapper.", a subhead stating that the library puts a React page's tools, authored from hooks or derived from what the page renders, under `document.modelContext`, as WebMCP tools shared in the tab by every caller of its tools, and the wrapper as a code block, marked as the path for a page with no tools of its own. It SHALL then explain, in this order, where a page's tools come from (hooks for its own, the deriver reading what it renders for a page with none), how the registry registers them, and how the person stays in charge, followed by the script tag and bookmarklet path for a page one cannot edit. The copy SHALL follow the site's wording rules: "one import and one wrapper, no other app code", "shared in the tab by every caller of its tools", never "no code", "any React app", "real-time" or "multi-user", and no install command while nothing is published.

#### Scenario: Above the fold
- **WHEN** a person opens `/`
- **THEN** the document's first heading reads "One import and one wrapper." and a code block on the page contains `import { AutoTools } from "react-model-context/auto"` and `<AutoTools hud>`

#### Scenario: The steps are in order
- **WHEN** the page renders
- **THEN** the section on how it works lists the page's tools (hooks or the deriver), the registry and the person as three steps in that order, followed by the script tag and bookmarklet path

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
