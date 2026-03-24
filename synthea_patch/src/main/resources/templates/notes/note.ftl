<#setting number_format="computer">

<#function findReportBySystemAndCode reports system code>
  <#if reports?has_content>
    <#list reports as report>
      <#if report.codes?has_content && report.codes[0].system == system && report.codes[0].code == code>
        <#return report>
      </#if>
    </#list>
  </#if>
  <#return "">
</#function>

<#function findReportByCode reports code>
  <#if reports?has_content>
    <#list reports as report>
      <#if report.codes?has_content && report.codes[0].code == code>
        <#return report>
      </#if>
    </#list>
  </#if>
  <#return "">
</#function>

<#function findObservation report code>
  <#if report?has_content && report.observations?has_content>
    <#list report.observations as observation>
      <#if observation.codes?has_content && observation.codes[0].code == code>
        <#return observation>
      </#if>
    </#list>
  </#if>
  <#return "">
</#function>

<#function obsText report code>
  <#assign observation = findObservation(report, code)>
  <#if observation?has_content && observation.value??>
    <#if observation.unit?? && observation.unit?has_content>
      <#return observation.value?string + " " + observation.unit>
    </#if>
    <#return observation.value?string>
  </#if>
  <#return "">
</#function>

<#function shiftedDateText timestamp shiftText mode noteTime>
  <#if !(timestamp??)>
    <#return "">
  </#if>
  <#assign shiftDays = 0>
  <#if shiftText?has_content>
    <#assign shiftDays = shiftText?number>
  </#if>
  <#assign shiftedTimestamp = timestamp + (shiftDays * 86400000)>
  <#if noteTime?? && shiftedTimestamp gt noteTime>
    <#assign shiftedTimestamp = noteTime>
  </#if>
  <#assign formattedDate = shiftedTimestamp?number_to_date?string["yyyy-MM-dd"]>
  <#if mode == "approx">
    <#return "around " + formattedDate>
  </#if>
  <#return formattedDate>
</#function>

<#function surgeryLabel procedure>
  <#if procedure?? && procedure.codes?has_content>
    <#assign procedureCode = procedure.codes[0].code!"">
    <#if procedureCode == "44120">
      <#return "Ileocecectomy">
    </#if>
    <#if procedureCode == "44150">
      <#return "Colectomy">
    </#if>
  </#if>
  <#return "IBD surgery">
</#function>

<#assign ibdContext = findReportBySystemAndCode(ehr_reports![], "http://synthetichealth.github.io/synthea/ibd-note-context", "IBDNOTECTXFULL")>
<#if !(ibdContext?has_content)>
  <#assign ibdContext = findReportBySystemAndCode(ehr_reports![], "http://synthetichealth.github.io/synthea/ibd-note-context", "IBDNOTECTXBRIEF")>
</#if>

<#if ibdContext?has_content>
<#assign noteType = obsText(ibdContext, "NOTE_TYPE")>
<#assign subtype = obsText(ibdContext, "DISEASE_SUBTYPE")>
<#assign activity = obsText(ibdContext, "DISEASE_ACTIVITY")>
<#assign history = obsText(ibdContext, "HISTORY")>
<#assign currentRegimen = obsText(ibdContext, "CURRENT_REGIMEN")>
<#assign failedTherapies = obsText(ibdContext, "FAILED_THERAPIES")>
<#assign pucai = obsText(ibdContext, "PUCAI_SUMMARY")>
<#assign plan = obsText(ibdContext, "PLAN")>
<#assign disposition = obsText(ibdContext, "DISPOSITION")>
<#assign procedureSummary = obsText(ibdContext, "PROCEDURE_SUMMARY")>
<#assign bowelPattern = obsText(ibdContext, "BOWEL_PATTERN")>
<#assign symptomStatus = obsText(ibdContext, "SYMPTOM_STATUS")>
<#assign dietStatus = obsText(ibdContext, "DIET_STATUS")>
<#assign dataAvailability = obsText(ibdContext, "DATA_AVAILABILITY")>
<#assign noteOnlyItems = obsText(ibdContext, "NOTE_ONLY_ITEMS")>
<#assign biologicNoteOnlyItems = obsText(ibdContext, "BIOLOGIC_NOTE_ONLY_ITEMS")>
<#assign surgeryNoteOnlyItems = obsText(ibdContext, "SURGERY_NOTE_ONLY_ITEMS")>
<#assign phenotypeDetailMode = obsText(ibdContext, "PHENOTYPE_DETAIL_MODE")>
<#assign diagnosisDateMode = obsText(ibdContext, "DIAGNOSIS_DATE_MODE")>
<#assign endoscopyDateMode = obsText(ibdContext, "ENDOSCOPY_DATE_MODE")>
<#assign firstMedDateMode = obsText(ibdContext, "FIRST_MED_DATE_MODE")>
<#assign firstAntiTNFDateMode = obsText(ibdContext, "FIRST_ANTI_TNF_DATE_MODE")>
<#assign surgeryDateMode = obsText(ibdContext, "SURGERY_DATE_MODE")>
<#assign diagnosisDateShift = obsText(ibdContext, "DIAGNOSIS_DATE_SHIFT_DAYS")>
<#assign endoscopyDateShift = obsText(ibdContext, "ENDOSCOPY_DATE_SHIFT_DAYS")>
<#assign firstMedDateShift = obsText(ibdContext, "FIRST_MED_DATE_SHIFT_DAYS")>
<#assign firstAntiTNFDateShift = obsText(ibdContext, "FIRST_ANTI_TNF_DATE_SHIFT_DAYS")>
<#assign surgeryDateShift = obsText(ibdContext, "SURGERY_DATE_SHIFT_DAYS")>
<#assign responseAssessment = obsText(ibdContext, "RESPONSE_ASSESSMENT")>
<#assign cdParisLocation = obsText(ibdContext, "CD_PARIS_LOCATION")>
<#assign cdParisBehavior = obsText(ibdContext, "CD_PARIS_BEHAVIOR")>
<#assign cdParisL4a = obsText(ibdContext, "CD_PARIS_L4A")>
<#assign cdParisL4b = obsText(ibdContext, "CD_PARIS_L4B")>
<#assign cdParisPerianal = obsText(ibdContext, "CD_PARIS_PERIANAL")>
<#assign ucParisLocation = obsText(ibdContext, "UC_PARIS_LOCATION")>
<#assign ucParisSeverity = obsText(ibdContext, "UC_PARIS_SEVERITY")>
<#assign weight = obsText(ibdContext, "29463-7")>
<#assign bmi = obsText(ibdContext, "39156-5")>
<#assign systolic = obsText(ibdContext, "8480-6")>
<#assign diastolic = obsText(ibdContext, "8462-4")>
<#assign heartRate = obsText(ibdContext, "8867-4")>
<#assign temperature = obsText(ibdContext, "8310-5")>
<#assign labReport = findReportByCode(ehr_reports![], "11502-2")>
<#assign hemoglobin = obsText(labReport, "718-7")>
<#assign crp = obsText(labReport, "1988-5")>
<#assign esr = obsText(labReport, "4537-7")>
<#assign albumin = obsText(labReport, "1751-7")>
<#assign calprotectin = obsText(labReport, "38445-3")>
<#assign diagnosisTimelineAvailable = diagnosisDateMode?has_content && diagnosisDateMode != "none" && ibd_index_diagnosis_entry?? && ibd_index_diagnosis_entry.start?? && ibd_index_diagnosis_entry.start lte time>
<#assign endoscopyTimelineAvailable = endoscopyDateMode?has_content && endoscopyDateMode != "none" && ibd_index_endoscopy_procedure?? && ibd_index_endoscopy_procedure.start?? && ibd_index_endoscopy_procedure.start lte time>
<#assign firstMedTimelineAvailable = firstMedDateMode?has_content && firstMedDateMode != "none" && ibd_first_ibd_med_entry?? && ibd_first_ibd_med_entry.start?? && ibd_first_ibd_med_entry.start lte time>
<#assign firstAntiTNFTimelineAvailable = firstAntiTNFDateMode?has_content && firstAntiTNFDateMode != "none" && ibd_first_anti_tnf_med_entry?? && ibd_first_anti_tnf_med_entry.start?? && ibd_first_anti_tnf_med_entry.start lte time>
<#assign surgeryTimelineAvailable = surgeryDateMode?has_content && surgeryDateMode != "none" && ibd_index_surgery_procedure?? && ibd_index_surgery_procedure.start?? && ibd_index_surgery_procedure.start lte time>
<#assign anyTimelineAvailable = diagnosisTimelineAvailable || endoscopyTimelineAvailable || firstMedTimelineAvailable || firstAntiTNFTimelineAvailable || surgeryTimelineAvailable>

${time?number_to_date?string["yyyy-MM-dd"]}

# Note Type
${noteType}

# Chief Complaint
<#if ehr_symptoms?has_content>
<#list ehr_symptoms as symptom>
- ${symptom}
</#list>
<#else>
- Ongoing inflammatory bowel disease follow-up.
</#if>

# History
${history}

# IBD Summary
- Disease subtype: ${subtype}
- Disease activity: ${activity}
- Current IBD regimen: ${currentRegimen}
- Prior failed therapies: ${failedTherapies}
- PUCAI: ${pucai}

<#if anyTimelineAvailable>
# Timeline Highlights
<#if diagnosisTimelineAvailable>
- IBD diagnosis date: ${shiftedDateText(ibd_index_diagnosis_entry.start, diagnosisDateShift, diagnosisDateMode, time)}
</#if>
<#if endoscopyTimelineAvailable>
- Endoscopic confirmation date: ${shiftedDateText(ibd_index_endoscopy_procedure.start, endoscopyDateShift, endoscopyDateMode, time)}
</#if>
<#if firstMedTimelineAvailable>
- First IBD medication date: ${shiftedDateText(ibd_first_ibd_med_entry.start, firstMedDateShift, firstMedDateMode, time)}
</#if>
<#if firstAntiTNFTimelineAvailable>
- First anti-TNF date: ${shiftedDateText(ibd_first_anti_tnf_med_entry.start, firstAntiTNFDateShift, firstAntiTNFDateMode, time)}
</#if>
<#if surgeryTimelineAvailable>
- ${surgeryLabel(ibd_index_surgery_procedure)} date: ${shiftedDateText(ibd_index_surgery_procedure.start, surgeryDateShift, surgeryDateMode, time)}
</#if>
</#if>

<#if phenotypeDetailMode == "yes">
# Phenotype Review
<#if cdParisLocation?has_content || cdParisBehavior?has_content>
- Crohn Paris classification: <#if cdParisLocation?has_content>${cdParisLocation}</#if><#if cdParisLocation?has_content && cdParisBehavior?has_content>; </#if><#if cdParisBehavior?has_content>${cdParisBehavior}</#if><#if cdParisL4a == "true">; L4a present<#else>; L4a absent</#if><#if cdParisL4b == "true">; L4b present<#else>; L4b absent</#if><#if cdParisPerianal == "true">; perianal modifier present<#else>; perianal modifier absent</#if>
</#if>
<#if ucParisLocation?has_content || ucParisSeverity?has_content>
- UC Paris classification: <#if ucParisLocation?has_content>${ucParisLocation}</#if><#if ucParisLocation?has_content && ucParisSeverity?has_content>; </#if><#if ucParisSeverity?has_content>${ucParisSeverity}</#if>
</#if>
</#if>

<#if responseAssessment?has_content>
# Treatment Assessment
- ${responseAssessment}
</#if>

<#if bowelPattern?has_content || symptomStatus?has_content || dietStatus?has_content>
# Symptoms and Status
<#if bowelPattern?has_content>
- Bowel pattern: ${bowelPattern}
</#if>
<#if symptomStatus?has_content>
- Symptom status: ${symptomStatus}
</#if>
<#if dietStatus?has_content>
- Diet and nutrition: ${dietStatus}
</#if>
</#if>

<#if dataAvailability?has_content || noteOnlyItems?has_content || biologicNoteOnlyItems?has_content || surgeryNoteOnlyItems?has_content>
# Data Availability
<#if dataAvailability?has_content>
- Structured data context: ${dataAvailability}
</#if>
<#if noteOnlyItems?has_content>
- Early outside items: ${noteOnlyItems}
</#if>
<#if biologicNoteOnlyItems?has_content>
- Outside biologic administrations: ${biologicNoteOnlyItems}
</#if>
<#if surgeryNoteOnlyItems?has_content>
- Outside surgery details: ${surgeryNoteOnlyItems}
</#if>
</#if>

<#if weight?has_content || bmi?has_content || systolic?has_content || diastolic?has_content || heartRate?has_content || temperature?has_content>
# Objective
<#if weight?has_content || bmi?has_content>
- Growth and weight: <#if weight?has_content>weight ${weight}</#if><#if weight?has_content && bmi?has_content>; </#if><#if bmi?has_content>BMI ${bmi}</#if>
</#if>
<#if systolic?has_content || diastolic?has_content || heartRate?has_content || temperature?has_content>
- Vitals: <#if systolic?has_content && diastolic?has_content>BP ${systolic}/${diastolic}</#if><#if (systolic?has_content || diastolic?has_content) && heartRate?has_content>; </#if><#if heartRate?has_content>heart rate ${heartRate}</#if><#if (heartRate?has_content || systolic?has_content || diastolic?has_content) && temperature?has_content>; </#if><#if temperature?has_content>temperature ${temperature}</#if>
</#if>
<#if hemoglobin?has_content || crp?has_content || esr?has_content || albumin?has_content || calprotectin?has_content>
- Key labs: <#if hemoglobin?has_content>hemoglobin ${hemoglobin}</#if><#if hemoglobin?has_content && crp?has_content>; </#if><#if crp?has_content>CRP ${crp}</#if><#if (hemoglobin?has_content || crp?has_content) && esr?has_content>; </#if><#if esr?has_content>ESR ${esr}</#if><#if (hemoglobin?has_content || crp?has_content || esr?has_content) && albumin?has_content>; </#if><#if albumin?has_content>albumin ${albumin}</#if><#if (hemoglobin?has_content || crp?has_content || esr?has_content || albumin?has_content) && calprotectin?has_content>; </#if><#if calprotectin?has_content>stool calprotectin ${calprotectin}</#if>
</#if>
</#if>

# Procedures
<#if procedureSummary?has_content>
- ${procedureSummary}
</#if>
<#if ehr_procedures?has_content>
<#list ehr_procedures as entry>
- ${entry.codes[0].display?lower_case}
</#list>
</#if>

<#if ehr_medications?has_content>
# Medications This Encounter
<#list ehr_medications as entry>
- ${entry.codes[0].display?lower_case}
</#list>
</#if>

# Assessment and Plan
${plan}

# Disposition
${disposition}
<#else>
${time?number_to_date?string["yyyy-MM-dd"]}

# Chief Complaint
<#if ehr_symptoms?has_content>
<#list ehr_symptoms as symptom>
- ${symptom}
</#list><#else>No complaints.</#if>

# History of Present Illness
<#if name??>${name?keep_before_last(" ")}<#else><#if gender=='F'>Jane<#else>John</#if> Doe</#if> is a <#if ehr_ageInYears gt 0>${ehr_ageInYears} year-old<#elseif ehr_ageInMonths gt 0>${ehr_ageInMonths} month-old<#else>newborn</#if> ${ethnicity} ${race} <#if gender=='F'>female<#else>male</#if>.<#if ehr_activeConditions?has_content> Patient has a history of <#list ehr_activeConditions as display>${display?lower_case}<#sep>, </#list>.</#if>

# Social History
<#if ehr_ageInYears gt 18 && marital_status??><#if marital_status=='M'>Patient is married.<#else>Patient is single.</#if></#if><#if ehr_ageInYears gt 18 && homeless?? && homeless> <#if homelessness_category=='chronic'>Patient is chronically homeless.<#else>Patient is temporarily homeless.</#if></#if><#if opioid_addiction_careplan??> Patient has a documented history of opioid addiction.</#if><#if ehr_ageInYears gt 16 && smoker?? && smoker> Patient is an active smoker<#elseif quit_smoking_age??> Patient quit smoking at age ${quit_smoking_age}<#else> Patient has never smoked</#if><#if alcoholic?? && alcoholic> and is an alcoholic.<#else>.</#if>
<#if ehr_ageInYears gte 16 && sexual_orientation??> Patient identifies as ${sexual_orientation}.</#if>

<#if socioeconomic_category??>Patient comes from a ${socioeconomic_category?lower_case} socioeconomic background.</#if>
<#if ehr_ageInYears gte 18 && education??><#if education == 'less_than_hs'> Patient did not finish high school.<#elseif education == 'hs_degree'> Patient has a high school education.<#elseif education == 'some_college'> Patient has completed some college courses.<#elseif education == 'bs_degree'> Patient is a college graduate.</#if></#if>
Patient currently has ${ehr_insurance?replace("_", " ")}.

# Allergies
<#if ehr_activeAllergies?has_content><#list ehr_activeAllergies as allergy>${allergy?lower_case}<#sep>, </#list><#else>No Known Allergies.</#if>

# Medications
<#if ehr_activeMedications?has_content><#list ehr_activeMedications as medication>${medication?lower_case}<#sep>; </#list><#else>No Active Medications.</#if>

# Assessment and Plan
<#if ehr_conditions?has_content>Patient is presenting with <#list ehr_conditions as entry>${entry.codes[0].display?lower_case}<#sep>, </#list>. </#if><#if ehr_allergies?has_content>Patient is presenting with <#list ehr_allergies as entry>${entry.codes[0].display?lower_case}<#sep>, </#list>. </#if>
<#if ehr_note??>${ehr_note}</#if>

## Plan
<#if ehr_immunizations?has_content>Patient was given the following immunizations: <#list ehr_immunizations as entry>${entry.codes[0].display?lower_case}<#sep>, </#list>. </#if>
<#if ehr_procedures?has_content>The following procedures were conducted:
<#list ehr_procedures as entry>
- ${entry.codes[0].display?lower_case}<#if entry.note??>
  - ${entry.note} </#if>
</#list></#if>
<#if ehr_reports?has_content>The following lab reports were completed:
<#list ehr_reports as entry>
- ${entry.codes[0].display?lower_case}
</#list></#if>
<#if ehr_medications?has_content>The patient was prescribed the following medications:
<#list ehr_medications as entry>
- ${entry.codes[0].display?lower_case}<#if entry.note??>
  - ${entry.note}</#if>
</#list></#if>
<#if ehr_careplans?has_content>The patient was placed on a careplan:
<#list ehr_careplans as entry>
- ${entry.codes[0].display?lower_case}<#if entry.note??>
  - ${entry.note}</#if>
</#list></#if>
</#if>
