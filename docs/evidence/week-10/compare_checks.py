#!/usr/bin/env python3
"""Week 10 comparison: which seeded defects does each check command catch?

One defect at a time is applied to a clean tree, every command runs, and the file is restored.
The defect list was fixed before the first run. Needs TEST_DATABASE_URL and DATABASE_URL (migrated
and seeded), and optionally PLAYWRIGHT_CHROMIUM_PATH. Run from the repo root on a clean tree.
"""
import subprocess, time, pathlib, sys

COMMANDS = {
    "A: npm test (old)": "npm --prefix backend test",
    "B: npm run verify (new)": "npm run verify",
    "ref: npm run e2e": "npm run e2e",
}
STORE = "backend/src/storage/reviewStore.ts"
DEFECTS = [
    ("1 backend: paragraphs read without ORDER BY", STORE, "       ORDER BY p.position`,\n      [bookId, userId],", "       `,\n      [bookId, userId],"),
    ("2 backend: owner check skipped on delete/rename", "backend/src/services/bookService.ts", "if (!access.isOwner) throw", "if (false) throw"),
    ("3 backend: type-only error in source", "backend/src/http/app.ts", "async () => ({ status: 'ok' })", "async () => ({ status: 'ok', n: ('x' as string) satisfies number })"),
    ("4 test file: type-only error", "backend/test/component/store.test.ts", "let users: { alex: string; sam: string }", "let users: { alex: string; sam: number }"),
    ("5 frontend: response field renamed in the client type", "src/live/api.ts", "  pipeline_status: PipelineStatus\n  completed_at: string | null\n  is_owner: boolean\n  created_at: string\n  paragraphs", "  status: PipelineStatus\n  completed_at: string | null\n  is_owner: boolean\n  created_at: string\n  paragraphs"),
    ("6 frontend: import of a file that does not exist", "src/App.tsx", "from './live/LiveBook'", "from './live/LiveBok'"),
    ("7 frontend: save sent to a wrong path", "src/live/api.ts", "/edits/me`, body)", "/edit/me`, body)"),
    ("8 frontend: save always claims version 0", "src/live/LiveBook.tsx", "{ base_version: version, ...body }", "{ base_version: version * 0, ...body }"),
]

def run(cmd):
    t = time.time()
    ok = subprocess.run(cmd, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    subprocess.run("pkill -f src/server.ts; pkill -f 'vite --port 5173'; git checkout -q docs/evidence/week-08", shell=True)
    return ok, time.time() - t

if subprocess.run("git diff --quiet", shell=True).returncode: sys.exit("tree is not clean")
print("| Defect | " + " | ".join(COMMANDS) + " |\n|" + " --- |" * (len(COMMANDS) + 1))
def row(name, healthy=False):
    cells = []
    for c in COMMANDS.values():
        ok, s = run(c)
        cells.append(f"{('pass' if ok else 'FALSE ALARM') if healthy else ('missed' if ok else 'caught')} ({s:.1f}s)")
    print(f"| {name} | " + " | ".join(cells) + " |", flush=True)
row("0 none (baseline)", healthy=True)
for name, path, old, new in DEFECTS:
    f = pathlib.Path(path); src = f.read_text()
    assert src.count(old) == 1, (name, src.count(old))
    f.write_text(src.replace(old, new))
    try: row(name)
    finally: f.write_text(src)
