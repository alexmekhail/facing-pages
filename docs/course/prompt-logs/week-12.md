# Engineering Evidence Log — Week 12: Final Demonstration and Job-Ready Portfolio

*AI assistance: carried out by Claude in one session on 2026-12-25, after the course's final session. Alex asked for the open pull requests to be merged and the remaining weeks completed to the curriculum.*

## 1. Goal and Acceptance Criteria

Package the project so someone else can run and judge it, and close gaps in core behavior first. See [`release.md`](../../release.md).

## 2. Context and Architecture

No new features. One broken behavior was fixed: books stranded by a restart ([case study](../../case-study-interrupted-translations.md), [D11](../../decisions.md#d11-interrupted-runs-resume-at-startup)). A job queue was rejected as new infrastructure for a single-process MVP.

## 3. Validation and Findings

- Reproduced on a running server before the fix, and gone after it.
- `npm run verify`: 94 backend tests, type check and frontend build pass. `npm run e2e`: 5 of 5 pass. `scripts/smoke.sh` passes.
- The recovery tests first failed because the method did not exist yet, which proves little. The live before/after run is the stronger evidence.

## 4. Agent Recovery and Human Intervention

The agent chose which gap to fix and how. No human stepped in.

## 5. Outcome and Limits

Not deployed and no demo recording.  Previous weeks: [SOP](../../ai-workflow-sop.md), [incident](../../incidents/week-09-query-count.md).
