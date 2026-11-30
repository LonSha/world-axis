# Agent Note: Reader tier changes only delivered optional context
Status: implemented

## Problem
The renderer counted proposed adjustments but did not change the delivered prompt. A fresh host also classified an untouched recallCue summary as invalid.

## Decision
Keep observation and application separate. Apply after existing budget and world-tier decisions, track changes by input index, and preserve caller-owned context. Count delivered UTF-8 bytes after the host accepts the main prompt; compare against a prior distinct round in the same store. Scene intensity is an explicit signal, not inferred from bytes. A missing or disabled input cannot justify a cut.

## Alternatives considered
Cutting by source name would also cut caller constraints sharing the same label. Treating an empty legacy cue array as corruption blames valid users; rewriting it on read would mutate the chat during diagnostics. Accept only the legacy empty array as an empty summary, without writing. Keep malformed nonempty arrays visible.

## Consequences
A high estimated load is not proof of what a player read. Missing evidence leaves the delivered text unchanged. Engine tests and a real host diagnostic exercise different boundaries; neither proves use by an online model.
