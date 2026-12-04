# KAN-231 · Validation of the pending intake fields

Checked against `dev@8e20699` on 2026-11-30. Owner: David. Reviewer: Yohanna. Spanish version: [KAN-231-intake-fields-validation-es.md](KAN-231-intake-fields-validation-es.md).

## 1. Purpose and scope

The [current intake contract (KAN-111)](kan-111-public-intake-contract.md) leaves eight fields of the real Somos F5 form out of the current intake. Before adding them, it asks for each one's options, required status, access, retention and minimisation to be validated. This document does that validation, based on the decisions already taken by the Product Owner and on the KAN-107 data governance. It does not replace or repeat them: it consolidates them and flags what is still open.

It changes no code, models or contract. Adding these fields to the intake is new functionality, so under team rule 7 it is future work (KAN-42).

## 2. Common principles

- **Synthetic data only.** Fictitious phone numbers and emails in every project environment.
- **No automatic exclusion.** Age, residence, computer access and personal situation are always reviewed by a person.
- **No scoring or quotas.** Nationality, gender and personal situation take no part in any preselection calculation.
- **Kept out of lists and logs.** Protected groups (G3 and G6) are only shown in the application detail, never in lists, logs or exports.
- **Configured per call.** Options and required status depend on each form (bootcamp, 15-hour course…), not on a global rule.

## 3. Field-by-field validation

| Field | Options and format | Required | Access (KAN-107 group) | Minimisation |
| --- | --- | --- | --- | --- |
| Phone | International E.164 format, fictitious numbers only | Yes | G1: recruitment, selection and administration within their scope | Contact and reminders only |
| Birth year | List of years; never the full date | Yes | G2: same as G1 | Age requirement per call (bootcamp: adulthood; 15-hour course: 16 or older), checked at course start. With the year only, doubtful cases go to human review |
| Province or locality | List matching what each call publishes | Yes, when the call has a territorial requirement | G4: same as G1 | Not requested without a territorial requirement or a documented purpose |
| Nationality and country of birth | Countries per ISO 3166-1 | Yes (PO decision, 17/11) | Protected G3: administration and selection by default; other profiles only with an audited grant | Detail only; never used to assess or exclude |
| Gender | Per form version. Reference: Woman · Man · Other (non-binary) · Prefer not to say | Yes, with the "Prefer not to say" option | Protected G3 | Aggregated bias statistics only |
| Programming experience | Text of 1 to 1,500 characters, with a warning not to include sensitive data | Per call (yes for the bootcamp; absent from the 15-hour course) | G5: same as G1 | Supports human assessment; no professional experience required |
| Computer or internet access | Own computer · Borrowed computer · None | Per call | G5 | For support and logistics; never excludes |
| Current situation | Multiple options with stable IDs, configurable per call; "None of the above" is exclusive | Yes, at least one | Protected G6 as a whole group, because it includes disability (special category, GDPR art. 9) | Justify each option; human review, no ranking |

**Retention (all eight fields).** Periods pending the Foundation, coordinated with [KAN-209](../reports/KAN-209-logs-export-retention.md). This document sets no period.

## 4. Open points

| Point | Who decides | Effect |
| --- | --- | --- |
| The funder's purpose for nationality, country of birth and gender | Foundation (Melissa) | Without it, their necessity with real data is not justified |
| Retention periods and erasure procedure | Foundation / DPO | Needed before any real data is used |
| Legal basis for real data | Foundation / DPO | Outside the project's scope (synthetic data only) |
| Minimum common set of fields across forms | Product Owner (KAN-42) | Defines which fields are common and which depend on the call |

## 5. Conclusion

The eight fields are validated for the synthetic design: their options, required status, access and minimisation are decided and consistent with KAN-107. Adding them to the intake is future work (KAN-42), subject to the open points in section 4.

## References

- [Current intake contract (KAN-111)](kan-111-public-intake-contract.md)
- [Application field inventory (KAN-92/93)](diccionario-campos-candidatura.md)
- [Consolidated data dictionary (KAN-107)](kan-107-1-diccionario-datos-consolidado.md)
- [Privacy assessment (KAN-107)](kan-107-3-evaluacion-privacidad.md)
