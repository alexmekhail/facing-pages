# Engineering Evidence Log — Week 9: Incident Response and Regression Repair

*AI assistance: carried out by Claude in one session on 2026-12-25, after the course's final session. Alex asked for the open pull requests to be merged and the remaining weeks completed to the curriculum. He has not yet reviewed this work.*

## 1. Goal and Acceptance Criteria

Inject one defect, diagnose it from evidence, protect the fix, and report it. Report: [`incidents/week-09-query-count.md`](../incidents/week-09-query-count.md).

| Criterion | Status | Evidence |
| --- | --- | --- |
| Isolated environment, known baseline | Met | Own branch, disposable local database, [baseline](../evidence/week-09/1-baseline.txt) |
| Reproducible symptom tied to a version | Met | [`9eaecea`](../evidence/week-09/3-defect-symptom.txt) |
| Two or more hypotheses and a deciding check | Met | Three; statement count decided it |
| Regression check red, then green | Met | [Red](../evidence/week-09/5-regression-red.txt), [green](../evidence/week-09/6-regression-green.txt) |
| **Reviewed** fix plus broader checks | Partial | 94 of 94 tests pass; no human review yet |
| Incident note | Met | Linked above |

## 2. Context and Architecture

`getBook` was chosen because every review screen depends on it and Week 6 left open whether a whole book can be returned at once. At 1,500 paragraphs it takes 2 queries, 264 KB and about 2.4 ms locally.

## 3. Validation and Findings

The important finding: **the existing 92 tests all passed on the defective build** ([output](../evidence/week-09/2-defect-existing-suite.txt)). Correct results hid the cost.

## 4. Agent Recovery and Human Intervention

The agent wrote both the defect and the repair, so this was not a blind diagnosis. No human stepped in.

**Alex's review:** *To complete.* What you checked yourself, what you'd change, and why.

## 5. Outcome and Limits

The test is part of the main line of work; the defect stays on `exercise/week-09-query-count` and must not be merged. Workflow improvement: count statements for any new read.
