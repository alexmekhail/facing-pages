# Engineering Evidence Log — Week 10: Workflow Audit and Measured Improvement

*AI assistance: carried out by Claude in one session on 2026-12-25, after the course's final session. Alex asked for the open pull requests to be merged and the remaining weeks completed to the curriculum. He has not yet reviewed this work.*

## 1. Goal and Acceptance Criteria

Test one workflow change fairly. Result and SOP: [`ai-workflow-sop.md`](../ai-workflow-sop.md).

| Criterion | Status | Evidence |
| --- | --- | --- |
| Three linked cases | Met | Weeks 6, 8 and 9. Weeks 2–4 are in other repos and were not audited |
| One controlled comparison | Met | [Script](../evidence/week-10/compare_checks.py), [run 1](../evidence/week-10/results-run-1.md), [run 2](../evidence/week-10/results-run-2.md) |
| Effort, outcomes, limits, negative results | Partial | Command time only; working time was not measured |
| SOP with triggers and evidence | Met | SOP table |
| Instruction updated because of the result | Met | `AGENTS.md` now requires `verify`, plus `e2e` for UI/API changes |
| When extra agents helped or cost | Partial | None were used, so there is nothing to report |

## 2. Context and Architecture

Baseline: `eb29356`. Same model, tools and machine for both commands, so none of those confound the comparison. The commands are deterministic scripts; no model takes part in the measurement.

## 3. Validation and Findings

Old command 3 of 8, new command 6 of 8, identical in both runs. About five extra seconds.

## 4. Agent Recovery and Human Intervention

- **Flawed seed kept.** Defect 3 was meant to be type-only but changed a response. It was recorded as a limitation instead of being replaced after seeing results.
- **Between the runs,** the browser tests were changed to stop overwriting committed screenshots. That touched neither compared command.
- One browser-test result differed between runs and is reported as inconsistent, not explained.

**Alex's review:** *To complete.* What you checked yourself, what you'd change, and why.

## 5. Outcome and Limits

Small, self-chosen sample. A fairer test would use defects written by someone else.
