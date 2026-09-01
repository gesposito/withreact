## MODIFIED Requirements

### Requirement: Queue in lanes
The queue SHALL list items in lane order with a lane heading and count per non-empty lane, the done lane folded behind its count with an "Archive" control, a summary "<open> open · <done> done · rev <revision>", and a "+ New item" composer (title and priority) that files into the inbox as the human. When no item is open the done lane SHALL start unfolded, so a plan whose work is all finished still draws its cards, and the person can fold it. Until the person folds or unfolds the lane it SHALL follow the open count; once the person has toggled it, their choice SHALL hold while the queue stays on screen.

#### Scenario: Done lane folded
- **GIVEN** two items are done
- **WHEN** the queue renders
- **THEN** the done lane shows "2" and its cards only after the person unfolds it

#### Scenario: Nothing open
- **GIVEN** every item is done
- **WHEN** the queue renders
- **THEN** the done lane's cards are drawn without the person unfolding it, and folding it is still the person's to do

#### Scenario: Open work folds the lane again
- **GIVEN** every item is done and the done lane is unfolded on its own
- **WHEN** the person files "Fix the build" with the composer
- **THEN** the new item is in the inbox lane and the done lane is folded behind its count

#### Scenario: Composer files as the human
- **WHEN** the person submits "Fix the build" with P1
- **THEN** a P1 inbox item "Fix the build" created by You appears
