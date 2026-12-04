# Agent Note: Narrative time drives offstage life; stage text gets only witnessed facts

Status: implemented

## Problem

Two nearby facts were being conflated. A stated span such as “半个月后” had to advance the world, but repeated replies during one dinner must not give offstage characters another day of life. Conversely, once a private offstage fact entered the store, ordinary prompt assembly could leak it to the scene as though the viewpoint character had seen it.

## Decision

The calendar remains the sole narrative-time owner. Its `after` result now delivers `routineSteps`; the living-world and stage-presence nodes advance only when that count is positive. Explicit one-step engine calls remain available for direct tools, but are not the automatic narrative path. Clear spans (“半个月后”, “十五天”, “15天”) are calendar spans of 21,600 minutes, even though the elapsed-evidence parser keeps its existing one-week limit.

Stage text is assembled through a knowledge gate. A named mention is not presence; explicit encounter sentences are. A present person authorizes only their outward appearance. The viewpoint receives no private life, plan, or intelligence block unless the lens is explicitly omniscient. Elsewhere dossiers and offstage queues stay backstage; `livingWorld` produces a scene-audience projection of visible fatigue. A hidden current becomes perceivable only with a matching public place and public trace, and an indistinct echo does not carry its internal title.

## Alternatives considered

Reusing raw reply count as the offstage tick would be cheap and would have preserved the old ten-round dinner bug: narrative replies are not elapsed story time. Adding a second offstage clock would also work mechanically, but would let two owners disagree after rollback; the calendar already owns rollback-safe story time. Loosening the evidence parser's one-week cap would make “半个月后” flow through existing parsing, but would weaken a guard that exists to reject ungrounded elapsed claims.

## Consequences

Ten replies at one meal no longer advance offstage routines; a rollback recalculates the same routine steps from the restored clock. The product can keep offstage records while ordinary scene prompts do not disclose them. The tested path covers calendar-driven ticks, rollback, same-floor deduplication, explicit and non-explicit encounters, and a reunion where the private shift change exists backstage but is absent from the extension prompt. ## Follow-up audit (2026-12-03)

- **Absolute dates and non-standard skips.** `autoAdvance` only converts an evidence-backed elapsed span or a part-of-day word. Absolute dates (`七月十五`) and vague wording (`半晌`, `良久`, `一炷香`) do not auto-advance the world clock; explicit `setClock` remains the only writer for those. This is deliberate: guessing minutes from prose would make offstage life tick on wording nobody can recompute.
- **Travel positioning.** Relocation goes through the explicit `travel` clock source and `world.journeys` / `no-journey` state. The automatic narrative path does not infer a move from scenery language, so a journey cannot silently re-time offstage routines.
- **Injection consumers closed.** `opinion.buildOpinionBlock` draws only from `publicity=trace|public` candidates: public events may appear as news titles, trace events only as forum topics with a claim status, and no private body text is emitted. `directorRedline.buildBlock` emits paired writing boundaries, not facts; its cast face now treats `stagePresence.activeCast` as authoritative and no longer falls back to director-scheduled people while that face exists, because a scheduled person's `drive.line` is private and scheduling is not presence.
- **Removed leak surface.** `offstageLife.buildBlock` had no remaining product consumer after the stage-knowledge gate landed; it was deleted together with its export so no prompt path can re-emit private offstage life by accident. Readings were backfilled accordingly (`refs 14837 / members 7084 / dead 2407`).
- **Still open.** Real SillyTavern long-session acceptance was not run (host absent), and the isolated full regression on the final tree is the remaining release-level gate. See [peer continuity](2026-12-03-offstage-peer-continuity.md) for the separate backstage-encounter rule.


## Char-forge stitch (2026-12-03)

- **What was stitched, and what deliberately was not.** The external artifact was a 206 KB SillyTavern *script* (`type=script`), not a card: it produces worldbook entries, and it has zero `first_mes` / `mes_example` / `character_book`. So only its data contract was taken — field table, banned-name / banned-word lists, the two-stage blueprint→dossier flow, and the archive-entry draft. Its window UI, its own worldbook write path, and its own `localStorage` store were refused on purpose: this repo already has one write path per concern (`registry.setProfileSafe`, `wb-inject`'s per-book serial queue), and a second one would recreate the "two writers each create one entry" failure.
- **Name-as-key is refused in code, not by convention.** The source defaults to using the character name as the entry key (`finalKeys = keys.length ? keys : [entryTitle]`). Here `toArchiveEntry` returns `no-explicit-keys` when no key is supplied and `name-as-key` when any key equals or contains the name, because presence is decided by `stagePresence.activeCast`; a name-keyed static entry would push the whole private dossier into the prompt face the moment prose mentions the name.
- **Private facts stay out of the injectable profile.** Home, past, private traits (quirks / soft spots / small obsessions), and untold suspense go to `vault`; only observable facts (role, look, voice, age, gender) go to `profileSafe`. Personality is split line by line: an item containing a privacy marker goes to `vault.traits`, the rest becomes `personality`. The archive draft is built from the public face only and reports what it excluded.
- **Evidence.** `tests/char-forge-v2624.js` runs 53 assertions: 34 behavioural (including refusals and a frozen-input purity check), source-level invariants (no `localStorage` / `WA.store` / `Date` / `Math.random` after comment stripping), and three real-source breaks that must make the corresponding judgement pass. The page is `charforge`, registered in PAGES / PAGE_CAT / RENDERERS / bindBody, and **not** in `PLAYER_PAGES` — same tier as faces/desk/tools, i.e. developer mode by default.
- **Still open.** No real-host end-to-end run (host absent), and the isolated full regression must be re-run after the edits stop; several baselines had drifted before this batch (page count, static controls, overview first-screen size) and were aligned with per-item notes rather than a blanket bump.
