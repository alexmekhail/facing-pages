# Interviewer Notes (spoilers)

Both defects were verified on 2026-12-25: each patch type-checks and **passes all 94 backend tests**, so running the suite won't reveal them.

| | Round A: missing authorization | Round B: SQL injection |
| --- | --- | --- |
| Defect | The query is safely parameterized but never checks who is asking | The query checks the caller, but pastes the title into the SQL |
| Shows up as | `dev-sam` searches "merchant" and sees Alex's book | `dev-sam` searches `zzz' OR 'a' ILIKE '%a` and sees everyone's books. A normal search looks fine |
| Not enough | "It uses `$1`, so it's safe" | "It joins `book_assignment`, so it's safe" |
| Repair | Join `book_assignment` for the caller | Pass the title as a parameter |
| Must be allowed | Alex still finds his own book | Same |
| Must be denied | Sam gets an empty list | Sam's injected search gets an empty list |

The point to draw out: parameterizing stops input from becoming SQL; it says nothing about whether this user may see the row. Each round has one protection and lacks the other.

```bash
B=http://127.0.0.1:3000/api/v1/books/search
curl -s -G -H 'Authorization: Bearer dev-sam' --data-urlencode 'title=merchant' $B
curl -s -G -H 'Authorization: Bearer dev-sam' --data-urlencode "title=zzz' OR 'a' ILIKE '%a" $B
```

**Listen for in the explanation:** `base_version` and the 409 on a stale save; the assignment check in the same statement as the read; machine text never being overwritten; `ORDER BY position` on reload.

**Good material for the defense** ([decisions](../decisions.md)): PostgreSQL over Firestore; one edit row per reviewer instead of one final text; owner-only delete (D10); resume at startup instead of a job queue (D11) and why that breaks with two instances.
