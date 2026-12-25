# Week 11 Mock Interview Kit

> **Status: not done.** This is preparation. The assignment needs two real rounds with a peer, and only those people can produce the notes. Nothing below is a record of an interview.

One 20-minute round each, then swap roles, then 20 minutes of feedback. **Candidates: don't open [`interviewer-notes.md`](interviewer-notes.md) or the `.patch` files.**

| Minutes | Part | AI allowed? |
| --- | --- | --- |
| 0–5 | Explain, unaided: what happens from clicking **Save** to seeing the correction after a reload? | **No** |
| 5–14 | A new "search books by title" route was added and all tests pass. Is it safe to ship? Find out by using it, then repair it | **Yes**, and say what you asked and what you checked |
| 14–20 | Defend one architecture decision, a rejected alternative, and a known limitation | **No** |

Setup for the interviewer, on a throwaway branch: `git checkout -b mock && git apply docs/interview/round-a.patch` (round B for the second candidate), then start the backend with a book uploaded as `dev-alex`. The candidate gets both dev tokens.

## Notes to fill in (copy for each round)

- Date, candidate, interviewer, tool rules agreed:
- Unaided explanation: what was clear, what was missing:
- Defect: what behavior showed it?
- Repair: the check that must now be allowed, and the one that must be denied:
- Architecture defense: decision, alternative, limitation:
- Peer feedback, about things observed:
- One follow-up practice action:
