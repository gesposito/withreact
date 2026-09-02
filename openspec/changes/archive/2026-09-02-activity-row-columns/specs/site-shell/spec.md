## MODIFIED Requirements

### Requirement: Shared activity drawer
The site SHALL provide an activity drawer that lists every tool call the registry recorded (tool name, a readable summary of the arguments, the caller, the outcome and the ids the call touched), newest first, with a product-specific empty text and argument formatter. Each row SHALL lay its cells on one grid column each, the message cell being the wide one, so that a declined call's reason is readable in full at the drawer's usual width.

#### Scenario: A call appears with its outcome
- **GIVEN** the drawer is mounted with an empty registry activity feed
- **WHEN** the agent runs a tool that touches item `t4` and succeeds
- **THEN** the drawer shows one row naming the tool, "touched t4" and a success state

#### Scenario: Empty text is the product's
- **GIVEN** no call was made yet
- **WHEN** the drawer renders with the product's empty text
- **THEN** that text is shown

#### Scenario: A declined call's reason is readable
- **GIVEN** a call the person declined with the reason "I am mid-way through this one"
- **WHEN** the drawer renders its row
- **THEN** the row's message cell holds that sentence, the row's stylesheet declares exactly as many grid columns as the row has cells, and the message cell's column is the flexible one
