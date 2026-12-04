# AI ethics and governance in EduGest

Spanish version: `04-etica-y-gobernanza-es.md`. Date: 1 December 2026.

This document gathers in one place how EduGest uses AI, where we decided **not** to use it, which risks we see and how they are controlled. It adds no new rules: it summarises what the project constitution (`CONSTITUTION.md`, sections C and D) and the documents linked at the end already say, so it can be reviewed without going through the whole repository.

**Starting limit:** everything was developed and measured with **synthetic data**. Nothing here shows how the system would behave with real people.

## 1. What counts as AI in EduGest and how it fits the AI Act

**Preliminary team analysis, not legal advice.** We claim no classification: the Foundation would have to confirm it with legal advice before using the system with real people.

### 1.1 Conventional software versus AI components

Most of EduGest is **conventional software**: rules, calculations and flows defined by people (application, requirements, prefilter, advisory ranking, attendance, competencies, test-based grader, template feedback drafts). Under the EU AI Act (Article 3(1) and recital 12), the definition of an AI system does not cover systems based on rules defined solely by natural persons to execute operations automatically. There are only **two AI components**:

1. **The document assistant**, which uses Gemini to interpret questions, search by meaning and write answers about the course documents.
2. **The experimental dropout prediction model**, a logistic regression trained on synthetic data. It is not connected to the platform automatically: its scores only arrive as alerts pending review through a manual import, with an explicit mapping and only for synthetic people (KAN-66).

### 1.2 How each component fits

Annex III, point 3, treats as high risk the AI systems intended to: (a) decide access or admission; (b) evaluate learning outcomes, including when they are used to steer the learning process; (c) assess the level of education a person will receive or be able to access; and (d) monitor and detect prohibited behaviour during tests. Article 6(3) lets an Annex III system not be considered high risk if it does not pose a significant risk of harm to the health, safety or fundamental rights of natural persons (for example, if it only performs a narrow procedural or preparatory task). That exception does not apply if the system performs profiling of natural persons, that is, automated processing of personal data to evaluate personal aspects (Article 3(52), referring to Article 4(4) GDPR). In addition, a provider who considers that its Annex III system is not high risk must document that assessment before placing it on the market or putting it into service, and register it (Articles 6(4) and 49(2)).

| Component | Intended purpose | Preliminary fit |
|---|---|---|
| Document assistant | Answer questions about the calendar, rules, criteria and projects, with a citation | It does not admit, evaluate learning outcomes, assign a level or monitor tests: it does not fit cases (a) to (d). The Article 50 transparency obligation does apply: people know they are talking to an AI, and the web says so on every answer |
| Dropout model (experiment) | Point a tutor to coders who might need support, for a person to review | **Uncertain.** It neither admits nor evaluates learning outcomes, but its signals use attendance and competency levels and could steer the learning process (case b). Today it only uses synthetic data, so it processes no personal data and performs no profiling. If it were used with real coders' data, scoring each person from their attendance and competencies would be profiling, and it could not rely on the Article 6(3) exception. As a precaution we treat it **as if it were high risk**: guidance only, with abstention and human review, and not connected to the platform automatically without a prior documented assessment. Today there is only a manual import of synthetic scores as alerts that a person reviews (KAN-66) |
| Conventional components involved in admission (prefilter, ranking, quorum) | Help review applications | Not AI, but they affect decisions about people: we apply the same human oversight and traceability |

### 1.3 Principles we apply to everything

- **Nothing decides about a person, with or without AI.** Admission, exclusion, withdrawal or grades are always decided by a person, and it is recorded (constitution, D.5).
- **Synthetic data only**, demos included (C.1).
- **Minimal personal data**, and none in prompts or model logs (C.5).
- **Permissions on the server**, by role and scope, denying by default (C.3).

## 2. Where AI is used and where we decided not to use it

| Piece | Uses AI? | Why | Human control |
|---|---|---|---|
| Application requirement prefilter | No: rules | A missing document must not become an automatic rejection | It always proposes human review; it never rejects (KAN-181 matrix, R01) |
| Advisory application ranking (engine not connected, increment F6) | No: rules with explicit weights | Ordering and explaining helps deliberation; an opaque model could not be justified | It only accepts exercises, interview and session, and rejects protected attributes; the capacity line is a proposal, never a state change; the breakdown never reaches the applicant (`docs/incrementos/F6-vision-stakeholder.md`) |
| Selection and admission decision | No | It is a decision about a person | A quorum of 2 different people by default, configurable per call |
| Closing for lack of response | No: rules | Silence does not prove lack of interest | It only warns; a person decides to close or reopen (KAN-181, R11) |
| Access exercise grader | No: tests | A test is more reliable and explainable than a model for checking code | Readability and explanation are assessed by the teacher |
| Feedback draft | No: template | Rubric and tests are enough; generated text could invent | Never published without the teacher's approval |
| Assistant: greetings, help, staff figures | No: rules and read-only tools | A rule or an exact query is more reliable | The LLM never runs SQL or chooses its scope (C.6) |
| Assistant: questions about documents | **Yes:** Gemini interprets and writes | Questions phrased in many ways need to be understood | It only uses passages in its scope; the server checks citations and discards unsupported text |
| Dropout model | **Yes:** logistic regression (experiment) | Spot risk signals in time | Guidance only; abstains when data is missing; no automatic connection (its scores only enter through a manual import of synthetic data, KAN-66); every alert is reviewed by a person |

**General criterion:** AI is used only where judgement is needed (understanding language or spotting patterns). Anything with an exact answer is solved with rules, tests or queries, which are more reliable and easier to audit.

## 3. Main risks and how they are controlled

| Risk | Control | What remains open |
|---|---|---|
| Indirect discrimination by nationality, country of birth or gender (they can act as proxies for origin) | Kept by Product Owner decision, but **not used to rank, score or prioritise** anyone (KAN-107 privacy assessment, R3) | Prove the funder requirement before using them with real data |
| Health or vulnerability data in the form | Treated as a special category, with restricted access (KAN-107, R4) | Legal basis to be decided by the data protection officer |
| Automatic rejection or closing of applications, or a ranking taken as a decision | Prefilter, silence warnings and ranking with no effect on the application; audited human decision (KAN-181, F6) | No future screen may present a proposal as a decision |
| The assistant invents or answers wrongly | Only passages in scope; server-side citation check; "no source" when there is none; visible label of when the AI answers | Small synthetic evaluation: 0 of 23 wrong in the main bank and 1 of 10 in the held-out bank (h05). A safeguard, not a guarantee |
| Data leaking across cohorts or people | Scope decided on the server before searching; 403 for another cohort; negative tests | Only proven with the test cases |
| Personal data sent to an external provider | Personal-data filter before the AI; synthetic data only, because Gemini's free tier lets Google use the content | With real data: paid tier, a service in Europe or an own model |
| Dropout risk signals taken as causes or certainty | Abstention with insufficient data; signals are observations, not causes; a low risk does not prove absence of risk | The KAN-114 label and windows are still pending acceptance |
| Presenting scenarios as real savings (70% target) | The runner requires evidence and marks scenarios as hypothetical (KAN-205) | **Not demonstrated**: it must be measured with real data |
| Believing synthetic data proves fairness | The constitution and the matrix say so explicitly (KAN-181, R14) | An impact and disparity assessment with real data would be needed |

## 4. Data lineage: where each thing comes from

- **Demo data:** generated by the team with fixed seeds (`docs/datos/seed-v2-en.md`), flagged as synthetic in the database.
- **Assistant documents:** shared only by the teaching team (Melissa, round 3, Q16), from the repository or from the «Assistant documents» screen, where only the cohort's teachers can upload, retire or delete. Each document stores version, validity and a content fingerprint; the search uses only valid ones and every answer cites the document and its version.
- **Dropout model:** data generated with a fixed seed; people and cohorts do not mix between training and test; every artefact stores the data, model and evaluation hashes (`ml/README.md`).
- **Decisions and access:** recorded in the audit with who, what and when. For the assistant, neither the question nor the answer is stored, only the mode, the model and the documents used.

## 5. What would be needed before using it with real people

Outside the scope of this project, and the Foundation's responsibility:

1. Legal basis, a data protection impact assessment (DPIA) and review by the data protection officer.
2. Confirming with legal advice the classification of each AI component (section 1.2). If any is high risk, meeting its obligations (risk management, technical documentation, human oversight and logging); if an Annex III system is concluded not to be high risk, documenting that assessment and registering it before putting it into service (Articles 6(4) and 49(2)).
3. An AI provider with guarantees (paid tier or a service in Europe) or an own model.
4. A fairness assessment of the dropout model with representative data, and formal acceptance of its definition (KAN-114).
5. Measuring time savings with real data before claiming any figure.

## Source documents

- Project constitution: `CONSTITUTION.md` (sections C and D)
- Preselection risk matrix: `docs/reports/KAN-181-preselection-risk-matrix.md`
- Form privacy assessment: `docs/producto/kan-107-3-evaluacion-privacidad.md`
- Ethical record of requirement exceptions: `docs/reports/KAN-154-exception-ethics-evidence.md`
- Dropout definition: `docs/reports/KAN-114-dropout-definition.md`
- Dropout experiment and model card: `ml/README.md`
- Assistant technology: `docs/adr/0005-stack-ia-asistente-en.md`
- Assistant behaviour and policy: `docs/rag/assistant-ask-en.md`
- Assistant log privacy: `docs/reports/KAN-209-assistant-log-privacy.md`
- 70% target scenarios: `docs/reports/KAN-205-scenario-results.md`
- Advisory ranking and stakeholder vision: `docs/incrementos/F6-vision-stakeholder.md`
