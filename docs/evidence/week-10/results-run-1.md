| Defect | A: npm test (old) | B: npm run verify (new) | ref: npm run e2e |
| --- | --- | --- | --- |
| 0 none (baseline) | pass (3.4s) | pass (8.5s) | pass (6.4s) |
| 1 backend: paragraphs read without ORDER BY | caught (3.2s) | caught (7.9s) | missed (6.4s) |
| 2 backend: owner check skipped on delete/rename | caught (3.2s) | caught (7.9s) | missed (6.7s) |
| 3 backend: type-only error in source | caught (3.4s) | caught (5.0s) | missed (6.4s) |
| 4 test file: type-only error | missed (3.8s) | caught (5.5s) | missed (6.8s) |
| 5 frontend: response field renamed in the client type | missed (3.2s) | caught (1.7s) | missed (5.8s) |
| 6 frontend: import of a file that does not exist | missed (3.2s) | caught (1.6s) | caught (7.8s) |
| 7 frontend: save sent to a wrong path | missed (3.1s) | missed (7.6s) | caught (8.2s) |
| 8 frontend: save always claims version 0 | missed (3.0s) | missed (7.6s) | caught (9.0s) |
