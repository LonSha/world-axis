# Agent Note: Carry peer encounters into backstage inference

Status: implemented

## Problem

The first two registered people at a location monopolized encounters. The private inference snapshot omitted both the encounter records and the causes and participants of ongoing currents.

## Decision

Use the existing tick to select one distinct pair per location, covering every pair for an unchanged roster. Read the last four recorded encounters into the backstage prompt only. A meeting is evidence of contact, not an obligation to create a plot or inform the player. The source is distinct from the player-facing projection in the [story-first design](../../proposed/architecture/2026-11-16-worldaxis-story-first-implementation.md).

## Alternatives considered

Settling every pair in one tick would scale quadratically and fill the encounter history in crowded rooms. Creating a current for each contact would confuse ordinary interaction with a consequential change.

## Consequences

No extra model call or storage bucket. Fair coverage needs a stable roster; neither the tick nor a meeting establishes elapsed story time or player knowledge. The scenario exercises the snapshot and settlement with a simulated model result, not live generation or all player-facing paths. The separate rules that let narrative time drive this tick and keep backstage facts out of the scene prompt are recorded in [narrative time and stage knowledge](2026-12-03-narrative-time-and-stage-knowledge.md).
