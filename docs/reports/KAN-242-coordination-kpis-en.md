# KAN-242 · Coordination monitoring KPIs and filter criteria

Checked against `dev@8e20699` on 2026-11-29. Story: [KAN-70](https://anasfady87-1789923749606.atlassian.net/browse/KAN-70). Owner: David. Reviewer: Yohanna. Spanish version: [KAN-242-coordination-kpis-es.md](KAN-242-coordination-kpis-es.md).

## 1. Purpose and scope

This document defines the indicators Coordination uses to understand volume, status, places and academic progress, and the criteria used to filter them. It documents what the server already calculates. It adds no new formulas to the code and sets no targets or thresholds: their validation belongs to the Product Owner and the Foundation (KAN-70 criterion A10).

## 2. Measurement principles

- **Single source.** Every indicator comes from the API. None is calculated or stored in the browser.
- **Academic population.** Cohort enrollments except `baja_voluntaria` (voluntary withdrawal). Completed enrollments are included.
- **Privacy through aggregation.** Coordination only receives totals (`aggregate_only=true`). Groups with fewer than 5 people (`min_group_size`) have their figures hidden. In admissions, each stage with 1 or 2 applications is also hidden (`min_cell_size` = 3). A hidden figure is a privacy safeguard, not a zero.
- **"No data" is not "zero".** Missing records are reported as missing and never presented as a zero result.
- **Traceability.** Every call summary request is recorded in the audit log (`call.summary_viewed`), without free text.

## 3. KPI catalogue

| ID | Indicator | Question it answers | Definition | Unit | Source |
| --- | --- | --- | --- | --- | --- |
| KPI-01 | Demand pressure | How much demand is there for the places offered? | Total applications / places offered | Applications per place | `GET /api/v1/calls` and `GET /api/v1/calls/{call_id}/summary` |
| KPI-02 | Admissions funnel | Which stage holds the applications? | Applications in each stage / total applications for the call | Count and share per stage | `GET /api/v1/calls/{call_id}/summary` (`by_stage`) |
| KPI-03 | Attendance rate | Does the group attend the sessions held? | Attended days / (attended + excused absences + unexcused absences). Late arrivals count as attended. | Ratio 0–1 | `GET /api/v1/cohorts/{cohort_id}/progress-overview` (`attendance`) |
| KPI-04 | Attendance recording coverage | Can the attendance data be trusted? | Unrecorded days / learner-days of the sessions held | Ratio 0–1 | Same (`unrecorded_days` and the day sums) |
| KPI-05 | Submission status | Is the group keeping up with published activities? | Per activity: on time, late, pending and overdue, over the population. "Reviewed" overlaps the others and is not added. | Enrollments per status and activity | Same (`submissions`) |
| KPI-06 | Competency distribution | How is the group progressing in C1–C10? | Per competency: each enrollment's latest assessment at level 1, 2, 3 or not assessed, over the population | Enrollments per level and competency | Same (`competencies`) |

**Interpretation notes**

- KPI-03: with no records at all, the rate is null (no data), not 0.
- KPI-04: the server returns the components and the ratio is derived from them. A high value signals a recording problem, not learner absences.
- KPI-06: there is no overall "progress percentage". Read it competency by competency.

**Example with a freshly loaded synthetic seed** (checked by `e2e/coordination-dashboard.mjs`, the first journey of the `e2e-f1` workflow on a disposable database, on every push to `dev`): in the IA programme, 50 applications for 25 places (KPI-01 = 2.0 applications per place). In the funnel, 16 are "enviada" (submitted) and 12 "convocada" (invited); "admitida" (admitted) is hidden as a small figure, and "lista espera" (waiting list) shows a real 0. A call with fewer than 5 applications hides its total and the whole breakdown.

## 4. Filter criteria

| Scope | Filter | Behaviour |
| --- | --- | --- |
| Admissions (KPI-01 and KPI-02) | Programme → Call | The call list is limited to the selected programme. Changing the programme resets the call. |
| Academic monitoring (KPI-03 to KPI-06) | Cohort | Only cohorts within the account's authorized scope. |
| Attendance (KPI-03 and KPI-04) | Period (`attendance_from` / `attendance_to`, inclusive) | Filters attendance only. Submissions and competencies use their current state. |

General rule: filters can only narrow the scope, never widen it. The server checks permissions again on every request.

## 5. Implementation status

| KPI | Calculated by the server | Visible to Coordination |
| --- | --- | --- |
| KPI-01 | Yes (components) | Yes, on Home. Places and applications are shown; the ratio is not. |
| KPI-02 | Yes | Yes, on Home. |
| KPI-03 to KPI-06 | Yes | No. The API serves them to Coordination within its scope, but their screen ("Analítica del grupo") is only in the teacher menu (`src/gistar/config.ts`). |

Under team rule 7, these extensions are future work: showing the KPI-01 ratio and bringing the academic indicators into the Coordination view.

## 6. Verification

**Automated**

- `e2e/coordination-dashboard.mjs`: filters, seed figures, suppression, recovery after a failure and refresh after a manual registration.
- `api/tests/test_progress_overview_*.py`: definitions, suppression and exclusion of withdrawals.
- `api/tests/test_attendance.py`: Coordination sees totals and never per-person rows.
- `src/gistar/__tests__/data-source.test.ts`: the Coordination dashboard uses the API.

**Manual**

With `coordinacion@gistar.example`, open Home, change Programme and Call, and check the places, the total and the stage breakdown.

Checked on 2026-11-30 locally, on a development database loaded with an earlier seed (hence the figures differ from the example):

- The Coordination menu shows Home, Events, Calendar and Cohorts, without "Analítica del grupo".
- In "Desarrollo IA Aplicada", spring 2027 call: 25 places and 6 applications (KPI-01 = 0.24). Stages with 1 or 2 applications show as "Oculta" (hidden) and real zeros as 0.
- In the data programme, with fewer than 5 applications, the total and the breakdown are hidden.
- Cohorts shows only the directory, without academic indicators.

## 7. Pending validation

- Product Owner acceptance of these definitions.
- Foundation validation of which KPIs are used and with which targets.

## References

- [KAN-187 · Indicator catalogue](KAN-187-indicator-catalogue.md)
- [KAN-187 · Aggregate overview](KAN-187-progress-overview.md)
- [RBAC matrix](RBAC_MATRIX_2026-11-18.md)
- [Coordination dashboard](../../src/gistar/views/api/ApiCoordinationDashboard.tsx)
