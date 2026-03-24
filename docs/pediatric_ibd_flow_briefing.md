# Pediatric IBD Synthea Flow Briefing

This briefing documents the implemented pediatric IBD flow in [`modules/pediatric_ibd_complex.json`](../modules/pediatric_ibd_complex.json) and its supporting submodules in [`modules/pediatric_ibd/`](../modules/pediatric_ibd/). It is intentionally implementation-first: every branch, medication, procedure, note, and monitoring bundle described below is present in the module JSON.

PubMed links in the evidence map were validated on March 20, 2026.

## Purpose and data model

This module is designed to generate pediatric-onset inflammatory bowel disease trajectories that export as standard Synthea FHIR R4 content with emphasis on longitudinal pediatric GI signal:

- `Condition` resources for Crohn disease, ulcerative colitis, IBD-unclassified, and selected comorbidities
- `MedicationRequest` and medication-administration-style biologic exposure for steroids, anti-TNF therapy, later-line off-label biologics, methotrexate, and calcineurin rescue
- `Procedure` resources for colonoscopy and bowel surgery
- `Observation` and `DiagnosticReport` resources for vitals, labs, stool biomarkers, and note-context panels
- `Encounter` resources for ambulatory follow-up, flare care, inpatient severe flares, and discharge
- `CarePlan` resources for longitudinal IBD management, EEN, and postoperative care

Data-model references:

- [Synthea README](https://github.com/synthetichealth/synthea)
- [US Core IG home](https://hl7.org/fhir/us/core/)
- [US Core MedicationRequest](https://hl7.org/fhir/us/core/STU6.1/StructureDefinition-us-core-medicationrequest.html)
- [US Core Laboratory Result Observation](https://hl7.org/fhir/us/core/STU6.1/StructureDefinition-us-core-laboratory-result-observation.html)
- [US Core Body Weight](https://hl7.org/fhir/us/core/STU6.1/StructureDefinition-us-core-body-weight.html)
- [US Core Procedure](https://hl7.org/fhir/us/core/STU7/StructureDefinition-us-core-procedure.html)

## Quick orientation

- The module does not start until age 6, then delays diagnosis by 0 to 6 years, so modeled IBD onset occurs between ages 6 and 12.
- Very early onset IBD is intentionally out of scope; infant and toddler-onset disease is not modeled.
- The top-level phenotype split is Crohn disease 55%, ulcerative colitis 35%, and IBD-unclassified 10%.
- The medication ladder now includes mesalamine, prednisolone, infliximab, adalimumab, vedolizumab, ustekinumab, methotrexate, tacrolimus, and cyclosporine.
- Exclusive enteral nutrition is modeled, but only as a `CarePlanStart`, not as a medication or nutrition order.
- Colonoscopy with biopsy is the only structured diagnostic procedure. Upper endoscopy, small-bowel imaging, and pathology review are implied in notes but not emitted as separate structured resources.
- The module emits note-context `DiagnosticReport` panels rather than FHIR `Composition` resources, and raw Synthea note export also adds a narrative note `DiagnosticReport` plus matching `DocumentReference` for each encounter note.
- PUCAI is retained in note context for eligible UC and IBD-U encounters, and the module no longer emits a standalone `PUCAI` observation resource.

## 1. High-level flow

```mermaid
flowchart TD
  A["Age gate: wait until age >= 6"] --> B["Delay to diagnosis: 0-6 years"]
  B --> C["Phenotype assignment and comorbidity seeding"]
  C --> D["Documentation path:<br/>local workup<br/>outside workup only<br/>outside workup + prior therapy"]
  D --> E["Initial GI consult encounter<br/>+ active-disease labs/vitals"]
  E --> F{"Need local colonoscopy?"}
  F -->|Yes| G["Diagnostic colonoscopy with biopsy"]
  F -->|No| H["Start IBD care plan"]
  G --> H
  H --> I["Initial therapy by phenotype"]
  I --> J["Maintenance encounter loop"]
  J --> K{"Subtype review due?"}
  K -->|Yes| L["Repeat colonoscopy and possible phenotype revision"]
  K -->|No| M["Course decision"]
  L --> M
  M -->|Maintenance| J
  M -->|Outpatient flare| N["Outpatient flare branch"]
  M -->|Severe flare| O["Severe flare branch"]
  M -->|Surgery| P["Surgery branch"]
  N --> J
  O --> J
  P --> Q["Post-op follow-up"]
  Q -->|Crohn| M
  Q -->|UC or IBD-U after colectomy| R["End postop + IBD care plans"]
  M -->|Age >= 18 or follow-up count >= 8| S["End IBD care plan"]
```

## 2. Loop and escalation diagram

```mermaid
flowchart TD
  A["Maintenance / remission"] --> B{"Course decision"}
  B -->|Outpatient flare after 1-6 weeks| C["Outpatient flare"]
  B -->|Severe flare after 3-21 days| D["Severe flare"]
  B -->|Repeated flares| E["Surgery delay / surgery"]
  C --> F["Prednisolone rescue"]
  F --> G{"Escalate?"}
  G -->|No active biologic| H["Start best remaining biologic line"]
  G -->|Anti-TNF failing| I["Switch to next biologic line"]
  G -->|No escalation| J["Return to maintenance in 1-2 months"]
  H --> J
  I --> J
  D --> K["Inpatient prednisolone rescue"]
  K --> L{"Escalate or operate?"}
  L -->|No active biologic| M["Start best remaining line or colitis rescue"]
  L -->|Anti-TNF failing| N["Switch to next biologic line"]
  L -->|Refractory recurrent colitis| O["Pre-op severe flare note then surgery"]
  M --> P["2-7 day inpatient stay, discharge summary, then maintenance in 2-6 weeks"]
  N --> P
  O --> E
  E --> Q["Post-op follow-up in 1-3 months"]
  Q -->|Crohn| B
  Q -->|UC or IBD-U after colectomy| R["End care plans"]
```

## 3. Entry, phenotype split, and comorbidities

### 3.1 Entry timing

- `Wait_Until_Age_6` blocks the module until age 6.
- `Delay_To_Diagnosis` then waits another 0 to 6 years.
- The module therefore models pediatric-onset disease, but not infant or toddler-onset disease or very early onset IBD.

### 3.2 Phenotype split

| Phenotype | Probability | Structured condition |
| --- | ---: | --- |
| Crohn disease | 55% | SNOMED CT `34000006` |
| Ulcerative colitis | 35% | SNOMED CT `64766004` |
| IBD-unclassified | 10% | ICD-10-CM `K52.3` "Indeterminate colitis" |

### 3.3 Comorbidity seeding

The module adds up to two phenotype-linked comorbidity slots before the first diagnostic encounter.

| Phenotype | First-slot options | Second-slot options |
| --- | --- | --- |
| Crohn disease | Iron deficiency anemia 32%, growth failure 18%, anal fissure 12%, anal fistula 8%, none 30% | Enteropathic arthritis 10%, anxiety 12%, depression 8%, vitamin D deficiency 20%, none 50% |
| Ulcerative colitis | Iron deficiency anemia 30%, growth failure 15%, PSC 6%, none 49% | Enteropathic arthritis 10%, anxiety 12%, depression 8%, vitamin D deficiency 20%, none 50% |
| IBD-unclassified | Iron deficiency anemia 30%, growth failure 15%, PSC 4%, none 51% | Enteropathic arthritis 10%, anxiety 12%, depression 8%, vitamin D deficiency 20%, none 50% |

### 3.4 Initial nutritional effect

- At diagnosis the module assigns `ibd_weight_delta_kg` from 0.8 to 2.5 kg, representing pre-diagnostic weight loss.

## 4. Documentation path and record-gap modeling

Before the first GI encounter, the module chooses how complete the local record is.

| Path | Probability | What it means in the record |
| --- | ---: | --- |
| Local diagnosis path | 72% | Full local consult, local colonoscopy, and structured initial treatment |
| External workup path | 18% | Outside diagnostic workup is narrative-only; no local structured initial colonoscopy |
| External workup and prior therapy path | 10% | Outside workup plus some early therapy are narrative-only |

### 4.1 Outside-workup variants

If the patient arrives with outside prior therapy, the module records note-only history rather than local structured treatment:

| Phenotype | Narrative-only early therapy options |
| --- | --- |
| Crohn disease | Exclusive enteral nutrition 45%, prednisolone 35%, both 20% |
| UC or IBD-U | Mesalamine 35%, mesalamine plus prednisolone 65% |

### 4.2 Later note-only gaps

The module also injects later documentation gaps:

- Infliximab maintenance administrations are narrative-only 14% of the time.
- Adalimumab maintenance administrations are narrative-only 16% of the time.
- Postoperative infliximab administrations are narrative-only 18% of the time.
- Postoperative adalimumab administrations are narrative-only 16% of the time.
- Surgery is modeled as outside the local institution 16% of the time once surgery is needed.

These gaps feed the note-context summaries in the note bundles.

## 5. Diagnostic workup phase

### 5.1 Initial consult encounter

The first encounter is always an ambulatory GI problem encounter. It does two things:

1. It calls [`modules/pediatric_ibd/outpatient_flare_bundle.json`](../modules/pediatric_ibd/outpatient_flare_bundle.json).
2. It emits an initial consult note via [`modules/pediatric_ibd/prepare_initial_consult_note.json`](../modules/pediatric_ibd/prepare_initial_consult_note.json).

This is an important modeling choice: the initial consult uses the same bundle as an outpatient flare, so the baseline structured vitals and labs look like active moderate disease rather than a separate bespoke diagnostic workup bundle.

### 5.2 Local versus outside colonoscopy

- If `ibd_external_records_missing = false`, the module creates a local colonoscopy encounter after a 1 to 21 day scheduling delay so the diagnostic procedure exports as its own visit rather than collapsing into the initial consult.
- If `ibd_external_records_missing = true`, it skips straight to the care plan and leaves the outside endoscopy in narrative history only.

### 5.3 Structured diagnostic procedure

| Procedure | Code | When used |
| --- | --- | --- |
| Flexible colonoscopy with biopsy | CPT `45380` | Initial local diagnostic staging |

The colonoscopy duration is 30 to 60 minutes once the separate procedure encounter starts.

## 6. Initial therapy by phenotype

After diagnosis, the module starts a longitudinal IBD care plan with medication reconciliation, nutrition therapy, and diet education.

### 6.1 Implemented initial therapy logic

| Phenotype | Implemented branch |
| --- | --- |
| Crohn disease | 45% exclusive enteral nutrition care plan, 55% infliximab start, then 35% methotrexate adjunct if infliximab is chosen |
| Ulcerative colitis | Mesalamine start |
| IBD-unclassified | Mesalamine start |

### 6.2 Steroid induction

- Crohn disease then has an additional `Crohn_Prednisolone_Decision`: 65% receive prednisolone, 35% do not.
- UC and IBD-U always proceed from mesalamine start to prednisolone start.

### 6.3 Implemented medication table

| Medication or therapy | Code / representation | Where the module uses it | Notes |
| --- | --- | --- | --- |
| Mesalamine | RxNorm `52582` | Initial UC therapy, initial IBD-U therapy, after subtype revision to UC or IBD-U | Chronic `MedicationOrder` |
| Prednisolone | RxNorm `8638` | Diagnosis induction, outpatient flare rescue, severe flare rescue | Ended at the first maintenance encounter if still active |
| Infliximab 100 MG Injection | RxNorm `310994` | Initial Crohn biologic, first escalation biologic, severe colitis rescue option, maintenance administrations, postoperative Crohn restart or continuation | `administration: true` on biologic states |
| Adalimumab | RxNorm `327361` | Second-line biologic after infliximab failure in outpatient, severe flare, or postoperative Crohn pathways, plus later maintenance administrations | Never used as first-line therapy |
| Vedolizumab | RxNorm `1538097` | Third-line biologic after adalimumab failure in UC or IBD-U pathways, later maintenance administrations, and postoperative Crohn continuation if already active | Later-line off-label pediatric maintenance branch |
| Ustekinumab | RxNorm `847083` | Third-line biologic after adalimumab failure in Crohn pathways, later maintenance administrations, and postoperative Crohn restart or continuation after prior anti-TNF failure | Later-line off-label pediatric maintenance branch |
| Methotrexate 2.5 MG Oral Tablet | RxNorm `105585` | Adjunct to selected Crohn infliximab starts at diagnosis | Chronic `MedicationOrder`; not currently added during later infliximab starts |
| Tacrolimus 1 MG Oral Capsule | RxNorm `108514` | Severe UC or IBD-U rescue in a subset of inpatient flares | Short rescue course ended before discharge follow-up resumes |
| cycloSPORINE, modified 100 MG Oral Capsule | RxNorm `241834` | Severe UC or IBD-U rescue in a subset of inpatient flares | Short rescue course ended before discharge follow-up resumes |
| Exclusive enteral nutrition | `CarePlanStart` only | 45% of Crohn initial therapy | No discrete medication, order, or administration resource |

### 6.4 What is not implemented

The module does not emit structured exposures for thiopurines, budesonide, golimumab, tofacitinib, upadacitinib, or antibiotics for perianal disease.

## 7. Maintenance loop and remission monitoring

### 7.1 Timing

- After induction, `Maintenance_Delay` waits 2 to 4 months.
- The next encounter is an ambulatory follow-up encounter.

### 7.2 Remission monitoring bundle

[`modules/pediatric_ibd/remission_bundle.json`](../modules/pediatric_ibd/remission_bundle.json) does the following:

- Regains 0.2 to 1.2 kg of weight.
- Recalculates BMI.
- Emits height, weight, BMI, blood pressure, heart rate, and temperature observations.
- Emits a remission `DiagnosticReport` with CBC, inflammatory, nutrition, and stool calprotectin measurements.
- Generates PUCAI internally only for UC or IBD-U patients who have not had surgery, so the score can be summarized in notes without creating a standalone `PUCAI` observation resource.

### 7.3 Remission ranges

| Domain | Implemented ranges |
| --- | --- |
| Blood pressure | Systolic 98-114 mmHg, diastolic 60-74 mmHg |
| Heart rate / temperature | 72-92 bpm, 36.6-37.2 C |
| CBC | WBC 4.5-8.5, hemoglobin 11.8-13.9 g/dL, hematocrit 36-41%, platelets 250-420 |
| Inflammation | CRP 0.1-1.5 mg/L, ESR 3-18 mm/h |
| Nutrition / micronutrients | Albumin 3.8-4.6 g/dL, ferritin 12-45 ng/mL, vitamin D 20-38 ng/mL |
| Stool marker | Calprotectin 50-250 ug/g |
| PUCAI if eligible | 0 in 45%, 5 in 55% |

### 7.4 Maintenance medication administration

If the patient is already on biologic therapy:

- Infliximab maintenance administration is emitted 86% of the time; otherwise the administration is note-only.
- Adalimumab maintenance administration is emitted 84% of the time; otherwise the administration is note-only.
- Vedolizumab maintenance administration is emitted whenever that branch is active.
- Ustekinumab maintenance administration is emitted whenever that branch is active.

If a steroid is still active:

- The maintenance encounter explicitly ends the current prednisolone medication and clears the steroid flag.

## 8. One-time subtype review and phenotype revision

Subtype reassessment is intentionally limited to a single early review window.

### 8.1 When it happens

Subtype review occurs only if all of the following are true:

- Age is still under 18.
- `ibd_subtype_review_complete = false`.
- `ibd_surgery_done = false`.
- Follow-up count is 1 or 2.

The review then waits another 2 to 8 months before a repeat colonoscopy encounter.

### 8.2 Structured subtype-review procedure

| Procedure | Code | When used |
| --- | --- | --- |
| Flexible colonoscopy with biopsy | CPT `45380` | One-time follow-up phenotype reassessment |

### 8.3 Reclassification probabilities

| Starting phenotype | No change | Reclassify to Crohn | Reclassify to UC | Reclassify to IBD-U |
| --- | ---: | ---: | ---: | ---: |
| Crohn disease | 97.9% | n/a | 1.4% | 0.7% |
| Ulcerative colitis | 92.7% | 5.0% | n/a | 2.3% |
| IBD-unclassified | 55.8% | 27.0% | 17.2% | n/a |

### 8.4 What changes after revision

- The current primary IBD condition is ended.
- The longitudinal IBD care plan is ended and restarted.
- All phenotype flags are reset and the revised phenotype is applied.
- If the revised phenotype becomes Crohn while mesalamine is active, mesalamine is ended.
- If the revised phenotype becomes UC or IBD-U, mesalamine is started only if the patient is not already on it and has not had surgery.

## 9. Course-decision loop

After maintenance or subtype review, the module decides what happens next.

### 9.1 Hard stop conditions

The module ends the IBD care plan if either condition is met:

- Age is 18 years or older.
- Follow-up count is 8 or greater.

### 9.2 Recurrent course logic

| Condition at course decision | Next-step distribution |
| --- | --- |
| Crohn disease with prior surgery | Post-surgery remission delay 70%, outpatient flare 20%, severe flare 10% |
| Flare count >= 3 | Surgery 35%, severe flare delay 25%, outpatient flare delay 25%, maintenance 15% |
| Biologic line >= 1 | Maintenance 55%, outpatient flare delay 30%, severe flare delay 15% |
| Otherwise | Maintenance 35%, outpatient flare delay 45%, severe flare delay 20% |

Two counters drive this loop:

- `Outpatient_Flare_Delay` waits 1 to 6 weeks before the ambulatory flare branch.
- `Severe_Flare_Delay` waits 3 to 21 days before the inpatient severe-flare branch.
- `ibd_followup_count` increments after maintenance encounters and after Crohn postoperative follow-up encounters that rejoin the main loop.
- `ibd_flare_count` increments when the patient enters either outpatient flare or severe flare branches.

## 10. Outpatient flare branch

### 10.1 Trigger and monitoring

- The module increments flare count.
- It assigns additional weight loss of 1.0 to 3.0 kg.
- It opens an ambulatory flare encounter.
- It calls the outpatient flare bundle, then starts prednisolone.

### 10.2 Outpatient flare bundle ranges

| Domain | Implemented ranges |
| --- | --- |
| Blood pressure | Systolic 94-110 mmHg, diastolic 55-70 mmHg |
| Heart rate / temperature | 88-118 bpm, 37.2-38.1 C |
| CBC | WBC 7.0-12.0, hemoglobin 9.8-12.2 g/dL, hematocrit 30-36%, platelets 350-550 |
| Inflammation | CRP 5-25 mg/L, ESR 20-45 mm/h |
| Nutrition / micronutrients | Albumin 3.0-3.8 g/dL, ferritin 5-25 ng/mL, vitamin D 15-30 ng/mL |
| Stool marker | Calprotectin 400-1200 ug/g |
| PUCAI if eligible | 35, 40, 45, 50, 55, or 60 |

### 10.3 Escalation logic

| Situation | Implemented action |
| --- | --- |
| No active biologic and no prior anti-TNF failure | Mark mesalamine failure if active, then start infliximab |
| No active biologic after infliximab failure | Start adalimumab |
| No active biologic after adalimumab failure | Start ustekinumab for Crohn disease or vedolizumab for UC or IBD-U |
| On infliximab and flare count >= 2 | Mark infliximab failure, end infliximab, start adalimumab |
| On adalimumab and flare count >= 2 | Mark adalimumab failure, end adalimumab, then start ustekinumab for Crohn disease or vedolizumab for UC or IBD-U |
| Phenotype-specific later-line options already exhausted | Do not restart prior biologics; keep rescue prednisolone only and document the flare |
| Any other outpatient flare | Keep rescue prednisolone only and return to follow-up |

### 10.4 Recovery timing

- `Recovery_Delay` waits 1 to 2 months before returning to the maintenance encounter.

## 11. Severe flare branch

### 11.1 Trigger and monitoring

- The module increments flare count.
- It assigns weight loss of 2.0 to 5.0 kg.
- It opens an inpatient encounter.
- It calls the severe flare bundle, then starts prednisolone.

### 11.2 Severe flare bundle ranges

| Domain | Implemented ranges |
| --- | --- |
| Blood pressure | Systolic 86-102 mmHg, diastolic 48-64 mmHg |
| Heart rate / temperature | 110-135 bpm, 37.8-39.2 C |
| CBC | WBC 10-16, hemoglobin 8.4-11.0 g/dL, hematocrit 27-34%, platelets 450-700 |
| Inflammation | CRP 20-80 mg/L, ESR 35-75 mm/h |
| Nutrition / micronutrients | Albumin 2.6-3.3 g/dL, ferritin 3-18 ng/mL, vitamin D 10-24 ng/mL |
| Stool marker | Calprotectin 800-2000 ug/g |
| PUCAI if eligible | 65, 70, 75, 80, or 85 |

### 11.3 Severe-flare decision logic

| Situation | Implemented action |
| --- | --- |
| UC or IBD-U with flare count >= 3 | Mark active therapy failures as applicable and move to surgery pathway |
| No active biologic and no prior anti-TNF failure in Crohn disease | Mark mesalamine failure if active, then start infliximab |
| No active biologic and no prior anti-TNF failure in UC or IBD-U | Mark mesalamine failure if active, then choose infliximab 70%, tacrolimus 18%, or cyclosporine 12% |
| No active biologic after infliximab failure | Start adalimumab |
| No active biologic after adalimumab failure | Start ustekinumab for Crohn disease or vedolizumab for UC or IBD-U |
| On infliximab with flare count >= 2 | Mark infliximab failure, end infliximab, start adalimumab |
| On adalimumab with flare count >= 2 | Mark adalimumab failure, end adalimumab, then start ustekinumab for Crohn disease or vedolizumab for UC or IBD-U |
| Phenotype-specific later-line options already exhausted | Move directly to the refractory severe-flare surgery note |
| None of the above | Severe-flare progress note, then discharge note and return to follow-up |

### 11.4 Discharge and recovery

If the patient improves medically:

- The module creates a severe-flare progress note.
- It ends the inpatient encounter.
- `Severe_Flare_Inpatient_Delay` then waits 2 to 7 days before the discharge encounter.
- It creates a discharge encounter and discharge summary.
- If tacrolimus or cyclosporine rescue was used, that medication is explicitly ended before the discharge pathway returns to ambulatory follow-up.
- `Post_Severe_Recovery_Delay` waits 2 to 6 weeks before returning to maintenance.

If the patient does not improve:

- The module marks current therapy failures, ends any active biologic and mesalamine before the note if they are still on board, creates a preoperative severe-flare note, and then moves to surgery after a 1 to 4 week delay.

## 12. Surgery branch

Surgery can be reached from either the severe-flare pathway or directly from `Course_Decision` once flare count reaches 3.

### 12.1 Local versus outside surgery

| Surgery origin | Probability | Record effect |
| --- | ---: | --- |
| Local surgery | 84% | Structured operative encounter, procedure, operative note, and discharge summary |
| Outside surgery | 16% | No local procedure resource; surgery detail remains narrative-only |

### 12.2 Biologic shutdown before surgery

If infliximab, adalimumab, vedolizumab, or ustekinumab is active:

- The module marks adalimumab failure if applicable.
- The module marks infliximab failure if applicable.
- The module marks vedolizumab or ustekinumab failure if applicable.
- The current biologic medication is ended.
- All active biologic flags are cleared.

### 12.3 Implemented surgical procedures

| Phenotype path | Procedure | Code | Duration |
| --- | --- | --- | --- |
| Crohn disease | Enterectomy, single resection and anastomosis | CPT `44120` | 2 to 4 hours |
| UC or IBD-U | Total abdominal colectomy with ileostomy or ileoproctostomy | CPT `44150` | 3 to 5 hours |
| UC or IBD-U postoperative status | Ileostomy status | ICD-10-CM `Z93.2` | Persistent condition after colectomy branch |

### 12.4 Post-surgery medication effects

- Surgery sets `ibd_surgery_done = true`.
- If mesalamine is active, the module marks mesalamine failure, ends it, and clears the mesalamine flag.

### 12.5 Surgical care plans and notes

- Local surgery starts a postoperative care plan coded as SNOMED CT `737567002` "Major surgery care management (procedure)".
- Local surgery emits an operative note, then waits 3 to 7 inpatient days before emitting the surgical discharge summary.
- Outside surgery skips the operative and discharge note pair and moves directly into delayed postoperative follow-up with narrative-only surgical detail.

## 13. Postoperative follow-up branch

### 13.1 Timing

| Delay state | Range | When used |
| --- | --- | --- |
| `Post_Surgery_Delay` | 1 to 3 months | After surgery or outside-surgery recognition |
| `Post_Surgery_Remission_Delay` | 3 to 6 months | If the course decision chooses postoperative remission |

### 13.2 Postoperative monitoring bundle

[`modules/pediatric_ibd/post_surgery_bundle.json`](../modules/pediatric_ibd/post_surgery_bundle.json) does the following:

- Regains 0.5 to 2.0 kg of weight.
- Recalculates BMI.
- Emits height, weight, BMI, BP, HR, and temperature observations.
- Emits a postoperative lab report.
- Does not emit PUCAI.

### 13.3 Postoperative ranges

| Domain | Implemented ranges |
| --- | --- |
| Blood pressure | Systolic 96-114 mmHg, diastolic 58-72 mmHg |
| Heart rate / temperature | 78-98 bpm, 36.6-37.5 C |
| CBC | WBC 5.0-10.0, hemoglobin 9.5-12.5 g/dL, hematocrit 30-38%, platelets 250-500 |
| Inflammation | CRP 0.5-12 mg/L, ESR 8-30 mm/h |
| Nutrition / micronutrients | Albumin 3.3-4.3 g/dL, ferritin 10-40 ng/mL, vitamin D 18-36 ng/mL |
| Stool marker | Calprotectin 50-300 ug/g |

### 13.4 Postoperative biologic strategy

Only Crohn disease has explicit postoperative biologic logic.

| Situation | Implemented action |
| --- | --- |
| Crohn disease already on infliximab | Emit postoperative infliximab administration 82% of the time; otherwise mark it as note-only |
| Crohn disease already on adalimumab | Emit postoperative adalimumab administration 84% of the time; otherwise mark it as note-only |
| Crohn disease already on vedolizumab | Emit postoperative vedolizumab administration |
| Crohn disease already on ustekinumab | Emit postoperative ustekinumab administration |
| Crohn disease with no active biologic and no prior anti-TNF failure | Start infliximab and set biologic line back to 1 |
| Crohn disease with no active biologic after infliximab failure | Start adalimumab and set biologic line to 2 |
| Crohn disease with no active biologic after adalimumab failure | Start ustekinumab and set biologic line to 3 |
| Crohn disease after ustekinumab failure | No postoperative biologic restart |
| UC or IBD-U after colectomy | No postoperative biologic restart; after postoperative follow-up, end any remaining steroid, end the postoperative care plan, and then end the longitudinal IBD care plan |

## 14. Notes, reports, and when they fire

### 14.1 Note inventory

| Note module | Note type emitted | Full or brief context panel | When used |
| --- | --- | --- | --- |
| [`prepare_initial_consult_note.json`](../modules/pediatric_ibd/prepare_initial_consult_note.json) | Initial diagnostic consult note, or transfer-of-care pediatric IBD consult note | Full | First GI encounter |
| [`prepare_colonoscopy_note.json`](../modules/pediatric_ibd/prepare_colonoscopy_note.json) | Colonoscopy procedure report | Brief | Local initial colonoscopy |
| [`prepare_maintenance_note.json`](../modules/pediatric_ibd/prepare_maintenance_note.json) | Routine follow-up progress note | Full | Maintenance encounters |
| [`prepare_subtype_review_note.json`](../modules/pediatric_ibd/prepare_subtype_review_note.json) | Diagnostic reassessment and colonoscopy report | Brief | One-time subtype review |
| [`prepare_outpatient_flare_note.json`](../modules/pediatric_ibd/prepare_outpatient_flare_note.json) | Outpatient flare progress note | Full | Outpatient flare encounters |
| [`prepare_severe_flare_discharge_note.json`](../modules/pediatric_ibd/prepare_severe_flare_discharge_note.json) | Inpatient severe flare history and progress note | Full | Medically managed severe flares |
| [`prepare_severe_flare_discharge_summary_note.json`](../modules/pediatric_ibd/prepare_severe_flare_discharge_summary_note.json) | Discharge summary | Brief | After medically managed severe flares |
| [`prepare_severe_flare_surgery_note.json`](../modules/pediatric_ibd/prepare_severe_flare_surgery_note.json) | Inpatient severe flare history and progress note | Full | Refractory severe flare before surgery |
| [`prepare_operative_note.json`](../modules/pediatric_ibd/prepare_operative_note.json) | Operative note | Brief | Local surgery |
| [`prepare_surgery_discharge_summary_note.json`](../modules/pediatric_ibd/prepare_surgery_discharge_summary_note.json) | Discharge summary | Brief | Local surgical discharge |
| [`prepare_postop_followup_note.json`](../modules/pediatric_ibd/prepare_postop_followup_note.json) | Post-operative follow-up progress note | Full | Postoperative ambulatory follow-up |

### 14.2 Full versus brief note context

The note bundles emit custom `DiagnosticReport` panels:

| Context bundle | Code | Content |
| --- | --- | --- |
| [`note_context_full_bundle.json`](../modules/pediatric_ibd/note_context_full_bundle.json) | `IBDNOTECTXFULL` | Note type, disease subtype, activity, history, regimen, failed therapies, PUCAI summary, plan, disposition, procedure summary, bowel pattern, symptom status, diet status, data availability, note-only items, outside biologic detail, outside surgery detail, note-date modes and shifts, response assessment, Paris fields, and vital signs |
| [`note_context_brief_bundle.json`](../modules/pediatric_ibd/note_context_brief_bundle.json) | `IBDNOTECTXBRIEF` | Same narrative and note-extraction support fields, but without the vital sign observations |

### 14.3 Summary-builder behavior

The note-preparation modules call helper submodules that standardize note wording:

- [`build_subtype_summary.json`](../modules/pediatric_ibd/build_subtype_summary.json) writes Crohn, UC, or IBD-U phenotype labels.
- [`build_current_regimen_summary.json`](../modules/pediatric_ibd/build_current_regimen_summary.json) writes the active regimen across mesalamine, prednisolone, methotrexate, infliximab, adalimumab, vedolizumab, ustekinumab, tacrolimus, and cyclosporine branches.
- [`build_failed_med_summary.json`](../modules/pediatric_ibd/build_failed_med_summary.json) summarizes mesalamine, infliximab, adalimumab, vedolizumab, and ustekinumab failures, with mesalamine phrased as failure of mesalamine alone rather than a blanket contraindication to later adjunctive use.
- [`build_pucai_summary.json`](../modules/pediatric_ibd/build_pucai_summary.json) omits PUCAI for Crohn and after surgery, but writes remission, moderate, or severe PUCAI summaries for UC and IBD-U.
- [`build_record_gap_summary.json`](../modules/pediatric_ibd/build_record_gap_summary.json) explains outside workup, outside early therapy, note-only biologic administrations, and outside surgery gaps.
- [`build_note_extraction_support.json`](../modules/pediatric_ibd/build_note_extraction_support.json) adds chart-level note realism controls for partial date coverage, phenotype detail, treatment-response wording, and modest cross-note date noise.

### 14.4 Note extraction realism controls

- The module assigns chart-level note coverage profiles for dates, phenotype detail, and response wording using `ibd_chart_date_coverage`, `ibd_chart_phenotype_coverage`, and `ibd_chart_response_coverage`.
- `ibd_chart_minor_date_noise` allows small date shifts in selected notes so the same chart can contain mild disagreement without implausible chronology.
- Date phrases only appear once the underlying event has occurred by that encounter. The note template suppresses future timeline items rather than leaking later events back into earlier notes.
- Not every note contains every field, and some patients remain missing certain note-derived variables across the entire chart by design.
- The richer note narrative is rendered in FHIR `DocumentReference` attachments and optional `output/notes` text export. Raw bundle export also includes a duplicate narrative note `DiagnosticReport`; the provided post-processing scripts remove that duplicate and keep the `DocumentReference`. Synthea's generic `output/text` files still show the standard encounter dump instead of the IBD-oriented note narrative.

## 15. PUCAI summary implementation details

PUCAI values are generated only for UC and IBD-U patients who have not had surgery. The remission, outpatient flare, and severe flare bundles now set `ibd_pucai_score` without emitting a standalone `PUCAI` observation. Note-preparation submodules still convert that score into `ibd_note_pucai`, and the note-context report carries the resulting `PUCAI_SUMMARY` field for note rendering. If a downstream NDJSON pipeline needs all PUCAI-coded observations removed, post-process the export after generation.

| Clinical state | Implemented PUCAI values |
| --- | --- |
| Remission | 0 or 5 |
| Outpatient flare | 35, 40, 45, 50, 55, 60 |
| Severe flare | 65, 70, 75, 80, 85 |
| Crohn disease | No PUCAI summary |
| After surgery | No PUCAI summary |

The underlying module observation code is local rather than LOINC:

- System: `http://synthetichealth.github.io/synthea/ibd-activity-index`
- Code: `PUCAI`

## 16. Modeling choices and omissions worth knowing

These are not hidden branches; they are the intended implementation.

### 16.1 Diagnostic workflow is narrower than guideline-level real care

- Porto guidance supports upper endoscopy, ileocolonoscopy, and usually small-bowel imaging for suspected pediatric IBD.
- The module only emits structured colonoscopy with biopsy.
- Pathology review and broader staging are described in notes, not in separate resources.

### 16.2 IBD-U follows a UC-like backbone

- IBD-U shares the same mesalamine, steroid, PUCAI, severe-flare, and colectomy backbone as UC.
- This is explicit in both the therapy logic and the note summaries.

### 16.3 EEN is represented, but lightly

- Exclusive enteral nutrition appears only as a care plan branch for Crohn disease.
- There is no explicit formula order, nutrition supplement order, or EEN completion state.

### 16.4 Biologic scope is broader, but still bounded

- Infliximab is the only first biologic.
- Adalimumab is the standard next anti-TNF after infliximab failure and can also be used as a postoperative Crohn restart after prior infliximab failure.
- Vedolizumab and ustekinumab remain phenotype-specific later-line branches after adalimumab failure, and can be continued postoperatively in Crohn disease if already active.
- There is no golimumab or small-molecule rescue branch before surgery.

### 16.5 Very early onset disease is not modeled

- The age gate remains age 6 with an additional 0 to 6 year diagnostic delay.
- This module therefore remains in pediatric-onset territory and intentionally excludes very early onset IBD logic.

### 16.6 Surgery is phenotype-simplified

- Crohn surgery is always modeled as small-bowel resection.
- UC and IBD-U surgery is always modeled as total colectomy with ileostomy or ileoproctostomy.
- The module does not branch into strictureplasty, ileocecectomy, IPAA pouch creation, perianal surgery, or ostomy reversal.

### 16.7 Phenotype mix is pragmatic

- The Crohn, UC, and IBD-U split is case-generation oriented rather than epidemiology-grade.
- The intent is to yield useful pediatric IBD synthetic records, not a calibrated population-prevalence model.

### 16.8 Terminology stays export-friendly

- Where a highly pediatric-specific code was not required for Synthea runtime behavior, the module favors simple interoperable codes that export cleanly.
- That is why some concepts are represented with common CPT, SNOMED CT, ICD-10-CM, RxNorm, or local synthetic codes instead of more granular pediatric terminologies.

## 17. Validated evidence map

The table below ties the implemented branches back to pediatric IBD literature and guidelines. The links were checked against the actual PubMed paper titles.

| Module feature | Evidence and why it fits |
| --- | --- |
| Pediatric diagnostic staging centered on ileocolonoscopy and fecal biomarkers | *ESPGHAN revised porto criteria for the diagnosis of inflammatory bowel disease in children and adolescents*. PMID [24231644](https://pubmed.ncbi.nlm.nih.gov/24231644/). Supports endoscopic and biomarker-based pediatric diagnosis. |
| Crohn branch uses EEN, steroid induction when needed, early anti-TNF use, and tight monitoring | *The Medical Management of Paediatric Crohn's Disease: an ECCO-ESPGHAN Guideline Update*. PMID [33026087](https://pubmed.ncbi.nlm.nih.gov/33026087/). Supports EEN, corticosteroids, early anti-TNF in selected patients, and serial objective monitoring. |
| UC and IBD-U ambulatory branch uses mesalamine, steroids, biologic escalation, and longitudinal monitoring | *Management of paediatric ulcerative colitis, part 1: Ambulatory care-An updated evidence-based consensus guideline from the European Society of Paediatric Gastroenterology, Hepatology and Nutrition and the European Crohn's and Colitis Organisation*. PMID [40677018](https://pubmed.ncbi.nlm.nih.gov/40677018/). Fits the module's UC/IBD-U outpatient backbone. |
| Severe inpatient flare branch with rescue escalation and surgery option | *Management of Paediatric Ulcerative Colitis, Part 2: Acute Severe Colitis-An Evidence-based Consensus Guideline From the European Crohn's and Colitis Organization and the European Society of Paediatric Gastroenterology, Hepatology and Nutrition*. PMID [30044358](https://pubmed.ncbi.nlm.nih.gov/30044358/). Supports inpatient severe colitis rescue logic and colectomy consideration. |
| Single early subtype-review branch with highest revision pressure in IBD-U | *Diagnosis change in pediatric inflammatory bowel disease*. PMID [38504401](https://pubmed.ncbi.nlm.nih.gov/38504401/). The module directly mirrors the phenotype-specific diagnosis-change rates from the abstract. |
| PUCAI scoring ranges used for note summaries in remission, moderate flare, and severe flare | *Development, validation, and evaluation of a pediatric ulcerative colitis activity index: a prospective multicenter study*. PMID [17681163](https://pubmed.ncbi.nlm.nih.gov/17681163/). *Appraisal of the pediatric ulcerative colitis activity index (PUCAI)*. PMID [19161178](https://pubmed.ncbi.nlm.nih.gov/19161178/). Supports the remission cutoff under 10 and clinical use of PUCAI. |
| Calprotectin-heavy monitoring in both flare and remission bundles | *Fecal calprotectin is useful in predicting disease relapse in pediatric inflammatory bowel disease*. PMID [18240279](https://pubmed.ncbi.nlm.nih.gov/18240279/). *Consecutive fecal calprotectin measurements for predicting relapse in pediatric Crohn's disease patients*. PMID [30886509](https://pubmed.ncbi.nlm.nih.gov/30886509/). Supports serial fecal calprotectin in relapse prediction. |
| Explicit growth failure, weight loss, and nutritional recovery modeling | *Review article: The clinical importance of growth in children with inflammatory bowel disease*. PMID [18081649](https://pubmed.ncbi.nlm.nih.gov/18081649/). Supports growth and nutrition as core pediatric disease signals. |
| Vitamin D monitoring in lab bundles | *Vitamin D in pediatric gastrointestinal disease*. PMID [27930380](https://pubmed.ncbi.nlm.nih.gov/27930380/). Supports routine vitamin D follow-up in pediatric GI disease including IBD. |
| Crohn perianal branch includes anal fissure and anal fistula | *A child presents with perianal symptoms - how often is this Crohn's disease?*. PMID [33280851](https://pubmed.ncbi.nlm.nih.gov/33280851/). Supports pediatric Crohn linkage to perianal fissure and fistula presentations. |
| PSC as a UC/IBD-U linked comorbidity | *Primary sclerosing cholangitis in children with inflammatory bowel disease: An ESPGHAN position paper from the Hepatology Committee and the IBD Porto group*. PMID [39741383](https://pubmed.ncbi.nlm.nih.gov/39741383/). Supports PSC as a meaningful pediatric IBD-associated comorbidity. |
| Anxiety and depression as modeled pediatric IBD comorbidities | *Systematic review with meta-analysis: anxiety and depression in children and adolescents with inflammatory bowel disease*. PMID [29984495](https://pubmed.ncbi.nlm.nih.gov/29984495/). *Risk of Anxiety, Depression, and Attention-Deficit/Hyperactivity Disorder in Pediatric Patients With Inflammatory Bowel Disease: A Population-Based Cohort Study*. PMID [37934192](https://pubmed.ncbi.nlm.nih.gov/37934192/). These support the mental health burden reflected in the anxiety and depression branches. |
| Surgery remains clinically relevant despite biologics; postoperative anti-TNF can matter in Crohn disease | *Impact of antitumour necrosis factor therapy on surgery in inflammatory bowel disease: a population-based study*. PMID [38777566](https://pubmed.ncbi.nlm.nih.gov/38777566/). *Major Abdominal Surgery for Pediatric Crohn's Disease in the Anti-TNF Era: 10-Year Analysis of Data From the IBD Registry of Italian Society of Pediatric Gastroenterology, Hepatology, and Nutrition*. PMID [38180842](https://pubmed.ncbi.nlm.nih.gov/38180842/). These support both persistent surgical relevance and postoperative anti-TNF benefit in Crohn-focused pediatric data. |

## 18. Bottom line

This module is best understood as a focused pediatric IBD state machine with:

- an active-disease diagnostic entry,
- a Crohn versus UC/IBD-U treatment split,
- a single early phenotype-revision checkpoint,
- recurrent flare loops,
- a three-biologic ceiling plus short calcineurin rescue in selected severe colitis admissions,
- and a surgery plus postoperative recovery branch.

If you need to extend it, the biggest current gaps are diagnostic breadth, thiopurines or small molecules, more realistic nutrition therapy objects, and a richer surgery taxonomy.
