RETROSPECTIVE (Team 15) – Sprint 3
=====================================


- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 5 / 5 (MH-10, MH-20, MH-11, MH-21, MH-22)
- Total points committed vs done : 17 / 17 (5 + 2 + 5 + 3 + 2)
- Nr of hours planned vs spent (as a team) : 80h / 79h20m

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed

Additional DoD:

- Manual tests performed, recorded in `docs/manual-tests.md` with name and date
- Pages responsive and accessible (360 px, keyboard only, contrast, axe in every E2E test)
- No new SonarCloud issue on the new code (quality gate passed)

### Detailed statistics

| Story                            | # Tasks | Points | Hours est. | Hours actual |
|----------------------------------|---------|--------|------------|--------------|
| _#0_                             | 16      | -      | 39h30m     | 38h35m       |
| MH-10 Define menus               | 8       | 5      | 12h00m     | 11h25m       |
| MH-20 Register a hike            | 8       | 5      | 11h45m     | 11h40m       |
| MH-11 View meal details          | 5       | 2      | 5h30m      | 5h55m        |
| MH-21 View active hikes          | 5       | 3      | 6h45m      | 6h10m        |
| MH-22 Confirm safe arrival       | 5       | 2      | 4h30m      | 5h35m        |
| **Total**                        | **47**  | **17** | **80h00m** | **79h20m**   |

> place technical tasks corresponding to story `#0` and leave out story points (not applicable in this case)
> `#0`: technical tasks without a story – M1–M4 (sprint planning, daily scrums, retrospective meeting, story doubts meeting), U1–U3 (API contract, migration to schema v5, demo data), TD1 (`TD_strategy.md`), D1–D2 (Docker release 2, deployment test), R1–R2 (reviews of `#0`), C1, C2, C4, C6 (final checks, manual tests, demo preparation, retrospective document).

- Hours per task  <span style="color:red">per person</span>  (average, standard deviation)

| Person                | Tasks | Hours est. | Hours actual | Estimate mean | Estimate StDev | Actual mean | Actual StDev |
|-----------------------|-------|------------|--------------|---------------|----------------|-------------|--------------|
| Alessandro Vallillo   | 13    | 16h00m     | 16h05m       | 1h14m         | 0h28m          | 1h14m       | 0h32m        |
| Andrea Romano         | 13    | 16h00m     | 16h00m       | 1h14m         | 0h30m          | 1h14m       | 0h30m        |
| Federico Angeloni     | 13    | 16h00m     | 15h30m       | 1h14m         | 0h28m          | 1h12m       | 0h32m        |
| Mohammad Mahdi Faraji | 14    | 16h00m     | 16h15m       | 1h09m         | 0h29m          | 1h10m       | 0h31m        |
| Yaël Vincent          | 14    | 16h00m     | 15h30m       | 1h09m         | 0h31m          | 1h06m       | 0h34m        |


How the values are computed:
- Tasks ($n$): the tasks of the person, plus the shared meetings (M1, M2, M3, M4) counted once for each person with their own time (M1 2h, M2 1h, M3 30m, M4 30m). The tasks done by two people count for each of them with their own estimate and time.
- Mean, with $x_i$ the hours of task $i$ (estimate or actual):

  $$\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$$

- Standard deviation (population):

  $$\sigma = \sqrt{\frac{1}{n}\sum_{i=1}^{n} \left(x_i - \bar{x}\right)^2}$$


- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

  $$\frac{\sum_i estimation_{task_i}}{\sum_i spent_{task_i}} - 1 = \frac{80h00}{79h20} - 1 = \frac{4800}{4760} - 1 = +0.8\%$$


## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: 2h45m
  - Total hours spent: 2h38m
  - Nr of automated unit test cases: 1485 (492 server + 993 client)
  - Coverage (if available): 100% statements, branches, functions and lines on both server and client (the mock mode and main.jsx are excluded).
- Integration testing:
  - Total hours estimated: 2h45m
  - Total hours spent: 2h37m
  - Nr of automated integration test cases: 507
- E2E testing:
  - Total hours estimated: 7h00m
  - Total hours spent: 7h45m
  - Nr of E2E test cases: 63 (each run on desktop and on a 360 px phone, 126 runs, with axe)
- Code review:
  - Total hours estimated: 11h00m
  - Total hours spent: 11h20m
- Technical Debt management:
  - Strategy adopted (summary): SonarCloud checks every pull request and `main` with the quality gate on new code; a pull request is merged only with the gate passed, lint and all tests green (Definition of Done). The author of the pull request fixes what SonarCloud reports; an issue that is not a problem is marked *False positive* or *Accepted* with the reason written, and the reviewer checks it. The old debt is triaged at every sprint planning and before every demo (fix, accept or false positive), by category (security, reliability, maintainability), then severity, then type (bugs, vulnerabilities, code smells), and fixed in the sprint's technical debt task. In sprint 3 the 12 open issues of `main` (sprint 1 code) were handled in TD1: 6 fixed, 1 accepted for sprint 4, 5 false positives. Details in `TD_strategy.md`.
  - Total hours estimated estimated at sprint planning: 3h00m (TD1, 1h30m × 2)
  - Total hours spent: 2h30m



## ASSESSMENT

- What caused your errors in estimation (if any)?
  - As a team, we were very close again: we spent 79h20 instead of the planned 80h, only 40 minutes less than estimated (+0.84%). However, some differences between stories and tasks balanced each other out.
  - MH-22 had the biggest difference (1h05 more, +24%). This was because, instead of just adding a button and a dialog, we took the opportunity to implement shared components. We also had to handle two different cases: indicating a safe arrival and cancelling a hike.


- What lessons did you learn (both positive and negative) in this sprint?
  - **Positive:** Having SonarCloud directly integrated into GitHub is an efficient way to catch code duplication and other issues, even before the code review, saving time during the review process.
  - **Positive:** Reusing existing components and services helped us avoid duplicating work. For example, the navigation used on weekly pages, such as the staff slot page, was reused for the meals page.
  - **Negative:** Some stories were still being developed in parallel, even though they depended on work from other stories. For example, MH-21 and MH-22 were using commits from MH-20 before it had been merged into dev, which meant that unrelated commits were appearing in their pull requests.
  - **Negative:** For some stories, we overestimated the backend work and underestimated the frontend work (for example MH-21, and MH-10 as menu rendering is handled on the frontend). With a bigger application, some backend work will only need a route, validation and a call to the database.
  


- Which improvement goals set in the previous retrospective were you able to achieve?
  - **Goal 1: Start every story in the first days. Set merge-date objectives.** Partially achieved: each of us had less time to spend at the beginning of the sprint due to personal reasons. The API contract was completed quickly and updated later, directly in the stories, when needed based on PO issues. We then started working on the two main stories, MH-10 and MH-20, and focused on them.
  - **Goal 2: Check PO answers daily.** All issues raised in the PO repository were followed up. No clarifications were missed or misinterpreted in a way that delayed our work.

- Which ones you were not able to achieve? Why?
  - As mentioned above, Goal 1 was only partially achieved, as some work was still being built on top of stories that had not yet been merged. One reason is that our rule of having three different people handle the implementation, tests and review, combined with assigning every task during sprint planning, makes the workflow a bit restrictive when someone is not available at the right moment.
  - The story ownership rule was not really followed either, since we sometimes assigned ownership to someone who didn't took part of the last task so he was not available when it was approved.

- Improvement goals for the next sprint and how to achieve them (technical tasks, team coordination, etc.)
  > - **Make story ownership more flexible and ensure stories are merged as soon as they are ready.** The person who merges the last approved PR of a story should also be responsible for merging the story into dev, instead of waiting for the originally assigned story owner. This is something we were already often doing in practice, but had never explicitly agreed on. This should avoid unnecessary delays when the story owner is unavailable and prevent other stories from having to build on top of unmerged work.
  > - **Improve task estimation using data from previous sprints.** When estimating a task, use more the actual time spent on similar tasks in previous sprints as a reference, rather than relying only on intuition. In particular, take into account the differences we observed between backend and frontend work, as we tended to overestimate the former and underestimate the latter for smaller stories.


- One thing you are proud of as a Team!!
  - All five stories were completed according to our Definition of Done, with 100% coverage on both the server and client sides and every manual check passing. We also delivered a new Docker release and fixed the issues identified by SonarCloud.
