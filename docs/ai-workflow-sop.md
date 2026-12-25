# AI Workflow SOP

How agent-assisted changes are made in this repo. Agent-facing rules live in [`AGENTS.md`](../AGENTS.md); this is the procedure around them.

| Step | Trigger | Do | Evidence required |
| --- | --- | --- | --- |
| 1. Frame | Any change bigger than a typo | State the goal, what is out of scope, and how you will know it works. Read `docs/decisions.md` | Acceptance checks written before code |
| 2. Decide | The change alters a boundary, a permission or stored data | A human decides; record it as a new `D` entry | Decision with its rejected alternative |
| 3. Reproduce | Fixing a bug | Show the failure on a running system or in a test first | Failing output |
| 4. Build | — | Smallest change that passes. Don't weaken a test to get there | Diff limited to the goal |
| 5. Verify | Before every commit | `npm run verify` | Passing output |
| 6. Verify in a browser | The change touches `src/`, `e2e/` or an API route | `npm run e2e` as well | Passing output |
| 7. Challenge | A test is new, or a suite passes suspiciously easily | Break the code on purpose; the test must fail | Red, then green |
| 8. Review | Before merging | A human reads the diff and can explain it without the agent | Note in the week's log |

**Stop and ask a human** when a fix needs a second attempt for the same reason, a requirement is ambiguous, or the step touches credentials, cloud resources or real texts.

## Week 10 experiment: which check command should agents run?

**One change tested.** Replace the instruction "run the backend tests" (`npm test`, used in Week 7) with "run `npm run verify`" (frontend build + backend type check + the same tests).

**Method.** Same commit, same machine, eight defects seeded one at a time. The app was the earlier wireframe version (commit `eb29356`). The list was [committed before the first run](course/evidence/week-10/compare_checks.py). Everything was run twice ([run 1](course/evidence/week-10/results-run-1.md), [run 2](course/evidence/week-10/results-run-2.md)). `npm run e2e` is a reference column, not part of the comparison.

| Defect | Old: `npm test` | New: `npm run verify` | Reference: `npm run e2e` |
| --- | --- | --- | --- |
| 1 Paragraphs read without `ORDER BY` | caught | caught | missed, then caught |
| 2 Owner check skipped | caught | caught | missed |
| 3 Type error in backend source | caught | caught | missed |
| 4 Type error in a test file | missed | **caught** | missed |
| 5 Response field renamed in the client | missed | **caught** | missed |
| 6 Import of a missing file | missed | **caught** | caught |
| 7 Save sent to the wrong path | missed | missed | caught |
| 8 Save always claims version 0 | missed | missed | caught |
| **Caught** | **3 of 8** | **6 of 8** | |
| **Time on a healthy tree** | 3.2–3.4 s | 8.0–8.5 s | 6.1–6.4 s |

**Result.** `verify` caught three more defects for about five more seconds, with no false alarms. It still missed both frontend behavior defects, which only the browser tests caught. So `AGENTS.md` now requires `verify` always and `e2e` for frontend or API changes, and CI runs both.

**Limits**

- Eight defects chosen by the same agent that wrote the checks. This shows which *kinds* of defect each command can see, not a real-world catch rate.
- Defect 3 was meant to be a type-only error, but it also changed a response, so a test caught it. It does not show that `npm test` catches type errors; defect 4 shows it doesn't.
- Defect 1 gave different browser-test results in the two runs. The cause was not investigated; without `ORDER BY`, row order is not guaranteed.
- "Effort" here is command time only. No human or agent working time was measured.

## Three cases from this project

1. **Autonomous work helped (Week 8).** The browser test showed the "done" checkbox lagging until the server replied. The agent diagnosed it, fixed it and re-ran the test without help ([log](course/prompt-logs/week-08.md#4-agent-recovery-and-human-intervention)). It worked because the check was precise.
2. **Human judgment was needed (Week 6).** The agent's first schema stored one final translation per paragraph. Alex pointed out that the product should grow into crowdsourced review, which moved corrections into a per-reviewer table ([log](course/prompt-logs/week-06.md#4-agent-recovery-and-human-intervention)). No test could have caught this: the first schema met the requirements as written.
3. **Passing tests were not enough (Week 9).** 92 tests passed on a build that ran 1,502 queries to open one book ([incident](incidents/week-09-query-count.md)). Measurement found it; step 7 exists because of this.

## Extra agents

Never used on this project, so there is no evidence here on whether they help. The work was sequential: storage, then services, then routes, then UI, each depending on the last. They would be worth trying for independent pieces such as a `.docx` reader and a storage adapter, with separate files and one integration point.
