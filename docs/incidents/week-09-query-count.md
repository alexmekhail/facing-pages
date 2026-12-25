# Incident: opening a book ran one query per paragraph

*Controlled exercise. The defect was injected on purpose, on the branch [`exercise/week-09-query-count`](https://github.com/alexmekhail/facing-pages/tree/exercise/week-09-query-count), against a local disposable database. No users or real data were involved, and the defect was never on `main`.*

| | |
| --- | --- |
| Affected version | `9eaecea` (baseline `7ea5948`) |
| Impact | Reading a 1,500-paragraph book took 1,502 SQL statements instead of 2, and a median of 124 ms instead of 2.4 ms on a local database. Results were still correct |
| Detection | `scripts/measure-read.ts`. **The test suite did not notice: 92 of 92 passed** |
| Fix | `621a8bf`: paragraphs and edits read in one joined query again |
| Protection | [`queryBudget.test.ts`](../../backend/test/component/queryBudget.test.ts) |

## Timeline (2026-12-25, PST)

| Time | Event |
| --- | --- |
| 02:45:13 | Baseline measured; defect committed; full suite still green |
| 02:45:16–35 | Measurement shows statements and time growing with book size |
| 02:45:35 | Regression test fails: `expected 62 to be 5` |
| 02:45:36 | Fix applied; the same test passes |
| 02:45:39 | Full suite passes (94); measurement back to baseline |

The gaps are short because an agent both injected and repaired the defect. This is not a realistic time to diagnose.

## Symptom

| Paragraphs | Baseline: queries / median ms | Defect: queries / median ms | After fix |
| ---: | ---: | ---: | ---: |
| 5 | 2 / 0.7 | 7 / 1.2 | 2 / 0.6 |
| 100 | 2 / 1.2 | 102 / 10.5 | 2 / 0.8 |
| 500 | 2 / 1.5 | 502 / 42.0 | 2 / 1.4 |
| 1500 | 2 / 2.4 | 1502 / 124.1 | 2 / 2.5 |

## Hypotheses and the checks that separated them

| Hypothesis | Predicts | Observed | Verdict |
| --- | --- | --- | --- |
| One slow query (missing index or bad plan) | A single statement takes most of the time | The paragraph read executes in 0.9 ms for 1,500 rows ([plan](../course/evidence/week-09/4-hypothesis-check.txt)) | Rejected |
| Bigger response to serialize | Payload grows versus baseline | Identical: 264 KB in both | Rejected |
| One query per paragraph | Statements = paragraphs + 2 | 7, 102, 502, 1,502 | **Confirmed** |

Counting statements was the deciding check. Timing alone fits all three.

## Cause and recovery

`getBook` fetched each paragraph's edit inside a loop instead of using a `LEFT JOIN`. Tests missed it because fixtures have five paragraphs and assertions look at results, not at how they were fetched. The fix restores the join. Evidence: [red](../course/evidence/week-09/5-regression-red.txt), [green](../course/evidence/week-09/6-regression-green.txt), [full suite](../course/evidence/week-09/7-recovery-full-suite.txt), [measurement](../course/evidence/week-09/8-recovery-measure.txt).

## Prevention

- The regression test compares statement counts for 3 and 60 paragraphs, and for 1 and 10 books. It counts statements rather than time, so machine speed can't make it flaky.
- `AGENTS.md` now says reads must not query inside a loop.

## Remaining uncertainty

- Timings come from a local database with almost no network latency. Over a network, each extra query costs more, so real impact would be worse; that was not measured.
- Only `getBook` and `listBooks` have a query budget. Drafting still updates paragraphs one at a time, by design.
- Whoever injects a defect knows the answer. The hypotheses were tested honestly, but this shows the method, not blind diagnosis.
