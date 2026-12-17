## Technical Debt Strategy

### Quality gate (every pull request)

- SonarCloud checks every pull request and `main` (since 15 Nov 2026) with the "Sonar way" gate on new code.
  A pull request is merged only with the gate passed, lint and tests green (Definition of Done).
- The author fixes what SonarCloud reports **in the same pull request** (e.g. #53, #66, #82). An issue that is not a
  problem is marked in SonarCloud as *False positive* or *Accepted*, with the reason written; the reviewer checks it.

### Prioritization Principles

1. **Category First**
   - Handle issues by categories in the following sequence:
     1. Security
     2. Reliability
     3. Maintainability
2. **Severity First**
   - For issues of the same category, handle issues in descending severity (Blocker → High → Medium → Low).
   - Within each severity level, fix the issues in code shared by several stories before localized ones.
3. **Type order**
   - When the previous rules still leave a tie, prefer the following order:
     1. Bugs
     2. Vulnerabilities
     3. Code smells

### Execution Workflow

1. **Triage:** at every sprint planning and before every demo, check the open issues on `main` and decide for each
   one: fix, accept, or false positive.
2. **Remediation:** the fixes go in the sprint's technical debt task, reviewed by another member (sprint 3: TD1, the
   same task as this document). No change in behaviour, unless the pull request says so.
3. **Verification:** lint and all tests green; after the merge into `main`, SonarCloud shows the issue as closed.

### Sprint 3 issues to handle

On 1 Dec 2026 `main` had 12 open issues (0 bugs, 5 vulnerabilities, 7 code smells), all in sprint 1 code written
before SonarCloud. Handled in TD1:

| Issue (rule) | Where | Decision |
|---|---|---|
| Slow email regex (S8786) ×4 | server `authService.js`, `passwordResetService.js`; client `validation.js`, `mocks/auth.js` | **Fixed:** a 40 000-character email took ~1 s per request. New regex, one copy per side |
| Slow regex `/\/+$/` (S8786) | `server/src/config.js` | **Fixed:** replaced by a loop |
| `NaN` → `Number.NaN` (S7773) | `server/src/dao/sessionStore.js` | **Fixed** |
| Async work in a constructor (S7059) | `server/src/dao/sessionStore.js` | **Accepted, sprint 4:** no bug (errors handled), but the fix changes the server startup |
| Hard-coded password (S2068) ×3 | `e2e/helpers/booking.js`, `docs/openapi.yaml` | **False positive:** E2E test password and API examples |
| Insecure `http` (S5332) ×2 | `server/src/notifications/mailer.js` | **False positive:** SMTP uses STARTTLS or TLS; the other transports do not use the network |

### Sprint 4 issues to handle

On 17 Dec 2026 `main` had 6 open issues (0 bugs, 5 vulnerabilities, 1 code smell): S7059 and the 5 false positives of sprint 3, still open because they had not been marked in SonarCloud. The sprint 3 code added no new issue: every pull request passed the gate, with its issues fixed in the
same pull request. Handled in TD1:

| Issue (rule) | Where | Decision |
|---|---|---|
| Async work in a constructor (S7059) | `server/src/dao/sessionStore.js` | **Fixed:** the static factory `SqliteSessionStore.open()` opens the file, creates the table and starts the cleanup timer; the constructor only keeps the connection and `ready`. No change in behaviour: the server starts as before and every request still waits for `ready` |
| Hard-coded password (S2068) ×3 | `e2e/helpers/booking.js`, `docs/openapi.yaml` | **False positive** (as in sprint 3), now marked in SonarCloud: E2E test password and API examples |
| Insecure `http` (S5332) ×2 | `server/src/notifications/mailer.js` | **False positive** (as in sprint 3), now marked in SonarCloud: the JSON transports of the tests and of development do not use the network; real emails use SMTP with STARTTLS or TLS |

The sprint 4 code reaches `main` at the end of the sprint: its issues are handled in its pull requests, which must pass the quality gate.
