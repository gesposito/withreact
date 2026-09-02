## MODIFIED Requirements

### Requirement: Publishing is the person's press
No tool SHALL publish the page; the panel SHALL list `page.publish` as withheld with "publishing stays human". The pane SHALL show a Publish button marked "withheld from agents"; pressing it SHALL store a published copy with a timestamp, show "Published" in the pane header, and `/kickoff/published` SHALL render that copy read-only from the tab's storage (an unpublished page SHALL show "Nothing published yet").

#### Scenario: Publish
- **WHEN** the person presses Publish
- **THEN** `page.get` reports `published.at`, the header shows "Published", and `/kickoff/published` renders the blocks

#### Scenario: Withheld
- **WHEN** the panel opens
- **THEN** `page.publish` is listed under withheld and absent from `getTools()`
