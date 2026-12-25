| Defect | A: npm test (old) | B: npm run verify (new) | ref: npm run e2e |
| --- | --- | --- | --- |
| 0 none (baseline) | pass (3.2s) | pass (8.0s) | pass (6.1s) |
| 1 backend: paragraphs read without ORDER BY | caught (3.4s) | caught (8.1s) | caught (3.6s) |
| 2 backend: owner check skipped on delete/rename | caught (3.1s) | caught (7.8s) | missed (6.2s) |
| 3 backend: type-only error in source | caught (3.2s) | caught (4.8s) | missed (6.1s) |
| 4 test file: type-only error | missed (3.2s) | caught (4.8s) | missed (6.2s) |
| 5 frontend: response field renamed in the client type | missed (3.1s) | caught (1.6s) | missed (6.1s) |
| 6 frontend: import of a file that does not exist | missed (3.1s) | caught (1.6s) | caught (7.6s) |
| 7 frontend: save sent to a wrong path | missed (3.0s) | missed (7.6s) | caught (8.4s) |
| 8 frontend: save always claims version 0 | missed (3.0s) | missed (7.7s) | caught (9.0s) |
