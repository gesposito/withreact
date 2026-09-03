## MODIFIED Requirements

### Requirement: The root presents the library
The page at `/` SHALL present react-model-context: an eyebrow naming WebMCP and `document.modelContext`, the headline "One import and one wrapper.", a subhead stating that the library registers a React page's tools from hooks or derives them from what the page renders, under `document.modelContext`, as WebMCP tools shared in the tab by every caller of its tools, and the wrapper as a code block, marked as the path for a page with no tools of its own. It SHALL then explain, in this order, where a page's tools come from (hooks for its own, the deriver reading what it renders for a page with none), how the registry registers them, and how the person stays in charge, followed by the script tag and bookmarklet path for a page one cannot edit. The copy SHALL follow the site's wording rules: "one import and one wrapper, no other app code", "shared in the tab by every caller of its tools", never "no code", "any React app", "real-time" or "multi-user", and no install command while nothing is published.

#### Scenario: Above the fold
- **WHEN** a person opens `/`
- **THEN** the document's first heading reads "One import and one wrapper." and a code block on the page contains `import { AutoTools } from "react-model-context/auto"` and `<AutoTools hud>`

#### Scenario: The steps are in order
- **WHEN** the page renders
- **THEN** the section on how it works lists the page's tools (hooks or the deriver), the registry and the person as three steps in that order, followed by the script tag and bookmarklet path
