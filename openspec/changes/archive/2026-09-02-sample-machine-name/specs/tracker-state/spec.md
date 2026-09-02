## MODIFIED Requirements

### Requirement: Sample tracker
Loading the sample SHALL produce eight items across every status with notes by the human, the browser's agent (named after the client) and a machine agent "Coding agent".

#### Scenario: Sample shape
- **WHEN** the sample is loaded with agent name "Chrome"
- **THEN** there are 8 items, one in review assigned to Chrome, one blocked, one done and one approved assigned to Coding agent
