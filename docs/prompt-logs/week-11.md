# Engineering Evidence Log — Week 11: Interviews: Explain, Repair, and Defend

*AI assistance: carried out by Claude in one session on 2026-12-25, after the course's final session. Alex asked for the open pull requests to be merged and the remaining weeks completed to the curriculum. He has not yet reviewed this work.*

**This week is not complete.** It needs two real rounds with a peer. No interview, feedback or unaided explanation has been invented here.

| Criterion | Status | Notes |
| --- | --- | --- |
| Tool rules recorded; unaided explanation | **Unmet** | Rules are proposed in the [kit](../interview/README.md); the explanation must be Alex's |
| Defect identified through behavior | **Unmet** | Two practice defects prepared and verified |
| Repair with allowed and denied checks | **Unmet** | Expected checks are in the interviewer notes |
| Architecture defense | **Unmet** | Alex and a peer |
| Peer feedback and a follow-up action | **Unmet** | Alex and a peer |
| Truthful portfolio narrative | Partial | [Draft](../release.md#project-narrative-draft-for-alex-to-confirm-or-rewrite) for Alex to rewrite |

**What was checked.** Each patch applies cleanly, type-checks and passes all 94 tests. On a running server, round A let `dev-sam` read the title of Alex's book, and round B let `dev-sam` list other people's books through an injected search. With both protections in place, the same requests returned nothing for `dev-sam`, and Alex still found his own book.
