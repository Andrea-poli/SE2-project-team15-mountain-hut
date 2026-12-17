RETROSPECTIVE (Team 15) – Sprint 4
=====================================


- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 4 / 4 (MH-12, MH-24, MH-23, MH-13)
- Total points committed vs done : 19 / 19 (3 + 5 + 3 + 8)
- Nr of hours planned vs spent (as a team) : 82h45m / 79h50m

> Planned at the sprint planning: 80h. After the PO answer on Issue #60 (11 Dec) the seating plan of MH-13 was no longer required: MH-13 BE3 and FE3 (3h45m estimated) were closed with 0h spent, not implemented, and the home page tasks H1 and H1T (2h45m) were added to `#0`. The YouTrack estimate is therefore 82h45m.

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- End-to-End tests performed

Additional DoD:

- Integration tests passing
- Manual tests performed, recorded in `docs/manual-tests.md`
- Pages responsive and accessible
- No new SonarCloud issue on the new code (quality gate passed)

### Detailed statistics

| Story                            | # Tasks | Points | Hours est. | Hours actual |
|----------------------------------|---------|--------|------------|--------------|
| _#0_                             | 21      | -      | 42h45m     | 42h40m       |
| MH-12 Monitor occupancy          | 5       | 3      | 5h15m      | 5h35m        |
| MH-24 Identify overdue hikers    | 8       | 5      | 11h30m     | 11h00m       |
| MH-23 Register party members     | 6       | 3      | 6h45m      | 6h45m        |
| MH-13 Change a reservation       | 11 (*)  | 8      | 16h30m     | 13h50m       |
| **Total**                        | **51**  | **19** | **82h45m** | **79h50m**   |

> place technical tasks corresponding to story `#0` and leave out story points (not applicable in this case)
> `#0`: technical tasks without a story – M1–M4 (sprint planning, daily scrums, retrospective meeting, story doubts meeting), U1–U3 (API contract, migration to schema v6, demo data), TD1 (technical debt), I1 and I1T (menu in New slot, issue #123, and its tests), H1 and H1T (new home page and its tests), D1–D2 (Docker final release `release-3`, deployment test), R1–R3 (reviews of `#0` and of TD1), C1, C2, C4, C6 (final checks, manual tests, demo preparation, retrospective document).

- Hours per task  <span style="color:red">per person</span>  (average, standard deviation)

| Person                | Tasks | Hours est. | Hours actual | Estimate mean | Estimate StDev | Actual mean | Actual StDev |
|-----------------------|-------|------------|--------------|---------------|----------------|-------------|--------------|
| Alessandro Vallillo   | 14    | 16h00m     | 16h15m       | 1h09m         | 0h34m          | 1h10m       | 0h31m        |
| Andrea Romano         | 15    | 17h45m     | 15h50m       | 1h11m         | 0h28m          | 1h03m       | 0h34m        |
| Federico Angeloni     | 13    | 16h00m     | 16h35m       | 1h14m         | 0h28m          | 1h17m       | 0h34m        |
| Mohammad Mahdi Faraji | 13    | 16h00m     | 15h30m       | 1h14m         | 0h27m          | 1h12m       | 0h27m        |
| Yaël Vincent          | 15    | 17h00m     | 15h40m       | 1h08m         | 0h27m          | 1h03m       | 0h32m        |
| **Team**              | -     | **82h45m** | **79h50m**   |               |                |             |              |


How the values are computed:
- Tasks ($n$): the tasks of the person, plus the shared meetings (M1, M2, M3, M4) counted once for each person with their own time (M1 2h, M2 1h, M3 30m, M4 30m). The tasks done by two people (C1, C4, C6) count for each of them with their own estimate and time. MH-13 BE3 (Andrea, 1h45m) and FE3 (Yaël, 2h), not implemented after PO #60, are counted with their estimate and 0h spent, so the estimates per person add up to the 82h45m of the team; H1 (Andrea) and H1T (Yaël) were added after them.
- Mean, with $x_i$ the hours of task $i$ (estimate or actual):

  $$\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$$

- Standard deviation (population):

  $$\sigma = \sqrt{\frac{1}{n}\sum_{i=1}^{n} \left(x_i - \bar{x}\right)^2}$$


- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

  $$\frac{\sum_i estimation_{task_i}}{\sum_i spent_{task_i}} - 1 = \frac{82h45}{79h50} - 1 = \frac{4965}{4790} - 1 = +3.7\%$$

  Without MH-13 BE3 and FE3 (not implemented, 0h spent): $\frac{79h00}{79h50} - 1 = \frac{4740}{4790} - 1 = -1.0\%$


## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: 2h45m
  - Total hours spent: 2h45m
  - Nr of automated unit test cases: 1758 in total (616 server + 1142 client), 273 added in sprint 4 (124 server + 149 client)
  - Coverage (if available): 100% statements, branches, functions and lines on both server and client.
- Integration testing:
  - Total hours estimated: 2h30m
  - Total hours spent: 2h30m
  - Nr of automated integration test cases: 605 in total, 98 added in sprint 4
- E2E testing (with the frontend unit tests, written in the same tasks):
  - Total hours estimated: 7h15m
  - Total hours spent: 6h35m
  - Nr of E2E test cases: 148 in total, 22 added in sprint 4
- Code review:
  - Total hours estimated: 10h00m
  - Total hours spent: 10h35m
- Technical Debt management:
  - Strategy adopted (summary): SonarCloud checks every pull request and `main` with the quality gate on new code; a pull request is merged only with the gate passed, lint and all tests green. The author of the pull request fixes what SonarCloud reports; an issue that is not a problem is marked *False positive* or *Accepted* with the reason written, and the reviewer checks it. The old debt is triaged at every sprint planning and before every demo (fix, accept or false positive), by category (security, reliability, maintainability), then severity, then type (bugs, vulnerabilities, code smells), and fixed in the sprint's technical debt task. In sprint 4 `main` had 6 open issues, none added by the sprint 3 code: S7059 (accepted in sprint 3) was fixed in TD1 and the 5 false positives of sprint 3 were marked in SonarCloud with their reason. After the release `main` has 0 open issues and the quality gate passed. Details in `TD_strategy.md`.
  - Total hours estimated estimated: 1h15m
  - Total hours spent: 1h00m


## ASSESSMENT

- What caused your errors in estimation (if any)?
  - As a team we were close again: without MH-13 BE3 and FE3, removed after the PO answer, we spent 79h50m for 79h00m planned (−1.0%). The stories were also close, with small differences that balanced out. The biggest one was MH-13, about one hour over, mostly on the change reservation page and its review.

- What lessons did you learn (both positive and negative) in this sprint?
  - **Positive:** we adapted the plan quickly when the PO removed a feature. After the answer on Issue #60 (11 Dec), the contract was updated without the seating plan and the time freed by MH-13 BE3 and FE3 went to the new home page (H1, H1T), useful for the final video.
  - **Positive:** flexible story ownership worked: every story was merged into `dev` by whoever was available when it was ready, not by its planned owner.
  - **Negative:** some decisions that touched more than one story were taken late, during the reviews. For example, whether "Almost full" also applies to a single table (MH-12) was decided while reviewing MH-13, after the code was written.
  - **Negative:** it was not clear how to log a review that was not a task of its own (the H1 review, done inside H1T), so the time was added later and the task description was updated afterwards.

- Which improvement goals set in the previous retrospective were you able to achieve?
  - **Goal 1: flexible story ownership, merge stories as soon as they are ready.** Achieved for the ownership: all four stories were merged by whoever merged their last approved pull request, without waiting for the planned owner, so no story had to be built on unmerged work of another one.
  - **Goal 2: estimate with the data of previous sprints.** Partially achieved: the backend tasks are no longer overestimated and the stories ended almost exactly on their estimate, but the frontend tasks are still a little underestimated (MH-13 FE2 and MH-23 FE2, 30 minutes each).

- Which ones you were not able to achieve? Why?
  - The merge dates were still not met: MH-12 Thu 10 → Sat 12, MH-23 Sat 12 → Wed 16, MH-24 Mon 14 → Tue 15, MH-13 Mon 14 → Wed 16. MH-13 waited for the PO answer of 11 December and the new contract, MH-23's frontend waited for its backend, and for MH-12 the tests and the review came two days after the code. The tests and the reviews of a story are planned after its code and done by people busy on their own tasks, so every day of delay in the code moves the merge by one or two days.

- Improvement goals for the next sprint and how to achieve them (technical tasks, team coordination, etc.)
  > Sprint 4 is the last sprint, so these are the goals we would keep for a next sprint or project:
  > - **Decide the shared rules at the beginning, not during the reviews.** In the story doubts meeting, list the choices that touch more than one story (badges and thresholds, popups shown on every page, emails) and write the decision in the contract or in the task description. The reviewer then checks the code against what was decided, instead of opening a new discussion.
  > - **Bring `dev` into every story branch every day.** Each story branch takes the new `dev` as soon as another story is merged, and its tests are run again, so the problems between stories (like the overdue popup of MH-24 that broke a MH-13 test) are found during the sprint and not at the final merge.

- One thing you are proud of as a Team!!
  - All four stories (19 points) are done according to our Definition of Done, together with the stakeholders' request of Issue #123 (menu in New slot) and a new home page. The application has 100% coverage on server and client, 148 E2E tests passing on desktop and phone, no open SonarCloud issue on `main`, and the final release, `release-3`, is on Docker Hub for PCs and Apple-silicon Macs.
