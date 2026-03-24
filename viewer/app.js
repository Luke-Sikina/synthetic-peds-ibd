const MANIFEST_URL = new URL("../examples/manifest.tsv", window.location.href).toString();
const SAMPLE_BASE_URL = new URL("../examples/ndjson/", window.location.href).toString();

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric"
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit"
});

const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short"
});

const TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit"
});

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const TYPE_COLLATOR = new Intl.Collator("en-US", {
  numeric: true,
  sensitivity: "base"
});

const TREE_LABEL_COLLATOR = new Intl.Collator("en-US", {
  numeric: true,
  sensitivity: "base"
});

const IBD_DIRECT_PATTERNS = [
  /\bcrohn'?s?\b/i,
  /\bulcerative colitis\b/i,
  /\bibd-u\b/i,
  /\binflammatory bowel\b/i,
  /\bcolitis\b/i,
  /\bileitis\b/i,
  /\bproctitis\b/i,
  /\bperianal\b/i,
  /\b(colonoscopy|sigmoidoscopy|endoscopy)\b/i,
  /\b(mre|mr enterography)\b/i,
  /\b(colectomy|ileostomy|ostomy|proctocolectomy|bowel resection|hemicolectomy)\b/i,
  /\b(mesalamine|sulfasalazine|prednisone|prednisolone|budesonide|infliximab|adalimumab|vedolizumab|ustekinumab|azathioprine|mercaptopurine|methotrexate)\b/i,
  /\b(fecal calprotectin|calprotectin|pucai|ses-cd)\b/i,
  /\b(gastroenterology|gi clinic)\b/i
];

const IBD_ENCOUNTER_CONTEXT_TYPES = new Set([
  "Encounter",
  "Condition",
  "Observation",
  "Procedure",
  "MedicationRequest",
  "MedicationAdministration",
  "MedicationStatement",
  "ServiceRequest",
  "DiagnosticReport",
  "DocumentReference",
  "CarePlan",
  "Goal",
  "Claim",
  "ExplanationOfBenefit"
]);

const IBD_ONE_HOP_TYPES = new Set([
  "Encounter",
  "Condition",
  "Observation",
  "Procedure",
  "MedicationRequest",
  "MedicationAdministration",
  "MedicationStatement",
  "ServiceRequest",
  "DiagnosticReport",
  "DocumentReference",
  "CarePlan",
  "Goal"
]);

const DEFAULT_UNCHECKED_RESOURCE_TYPES = new Set(["Claim", "ExplanationOfBenefit"]);
const FILTER_FACET_LABEL_OVERRIDES = new Map([
  ["encounter-diagnosis", "Encounter Diagnosis"],
  ["problem-list-item", "Problem List"],
  ["vital-signs", "Vital Signs"],
  ["laboratory", "Laboratory"]
]);

const state = {
  manifest: [],
  sampleLookup: new Map(),
  entries: [],
  entriesByKey: new Map(),
  resourceMap: new Map(),
  referenceIndex: new Map(),
  selectedTypes: new Set(),
  typeSelections: new Map(),
  textFilter: "",
  ibdOnly: false,
  dateStart: "",
  dateEnd: "",
  sortOrder: "asc",
  collapsedEncounterKeys: new Set(),
  sourceLabel: "No patient loaded",
  modalStack: [],
  activeTab: "tree"
};

const dom = {};
let textFilterDebounceHandle = 0;
const heatmapDrag = {
  pointerId: null,
  anchorStart: "",
  anchorEnd: "",
  currentStart: "",
  currentEnd: "",
  active: false
};

document.addEventListener("DOMContentLoaded", init);

function init() {
  cacheDom();
  bindEvents();
  render();
  loadManifest();
}

function cacheDom() {
  dom.sampleSelect = document.getElementById("sampleSelect");
  dom.textFilterInput = document.getElementById("textFilterInput");
  dom.ibdOnlyToggle = document.getElementById("ibdOnlyToggle");
  dom.sortOrderSelect = document.getElementById("sortOrderSelect");
  dom.typeFilter = document.querySelector(".type-filter");
  dom.resourceTypeSummary = document.getElementById("resourceTypeSummary");
  dom.resourceTypeFilters = document.getElementById("resourceTypeFilters");
  dom.startDateInput = document.getElementById("startDateInput");
  dom.endDateInput = document.getElementById("endDateInput");
  dom.clearDateRangeButton = document.getElementById("clearDateRangeButton");
  dom.dateHeatmap = document.getElementById("dateHeatmap");
  dom.dateHeatmapStartLabel = document.getElementById("dateHeatmapStartLabel");
  dom.dateHeatmapEndLabel = document.getElementById("dateHeatmapEndLabel");
  dom.timeline = document.getElementById("timeline");
  dom.timelineSummary = document.getElementById("timelineSummary");
  dom.toggleEncounterGroupsButton = document.getElementById("toggleEncounterGroupsButton");

  dom.modalRoot = document.getElementById("modalRoot");
  dom.modalBackdrop = document.getElementById("modalBackdrop");
  dom.modalBackButton = document.getElementById("modalBackButton");
  dom.modalCloseButton = document.getElementById("modalCloseButton");
  dom.modalTitle = document.getElementById("modalTitle");
  dom.modalSubtitle = document.getElementById("modalSubtitle");
  dom.modalResourceId = document.getElementById("modalResourceId");
  dom.modalTabs = document.getElementById("modalTabs");
  dom.modalTreePanel = document.getElementById("modalTreePanel");
  dom.modalAttachmentPanel = document.getElementById("modalAttachmentPanel");
  dom.modalJsonPanel = document.getElementById("modalJsonPanel");
}

function bindEvents() {
  dom.sampleSelect.addEventListener("change", async () => {
    const fileName = String(dom.sampleSelect.value || "").trim();
    if (!fileName) {
      return;
    }
    const row = state.sampleLookup.get(fileName) || null;
    await loadSample(fileName, row);
  });

  dom.textFilterInput.addEventListener("input", (event) => {
    const nextValue = String(event.target.value || "").trim().toLowerCase();
    window.clearTimeout(textFilterDebounceHandle);
    textFilterDebounceHandle = window.setTimeout(() => {
      state.textFilter = nextValue;
      renderFilterResults();
    }, 180);
  });

  dom.ibdOnlyToggle.addEventListener("change", (event) => {
    state.ibdOnly = !!event.target.checked;
    renderFilterResults();
  });

  dom.sortOrderSelect.addEventListener("change", (event) => {
    state.sortOrder = event.target.value === "desc" ? "desc" : "asc";
    renderFilterResults();
  });

  dom.startDateInput.addEventListener("input", (event) => {
    state.dateStart = normalizeDateInputValue(event.target.value);
    if (state.dateEnd && state.dateStart && state.dateStart > state.dateEnd) {
      state.dateEnd = state.dateStart;
      dom.endDateInput.value = state.dateEnd;
    }
    renderFilterResults();
  });

  dom.endDateInput.addEventListener("input", (event) => {
    state.dateEnd = normalizeDateInputValue(event.target.value);
    if (state.dateStart && state.dateEnd && state.dateEnd < state.dateStart) {
      state.dateStart = state.dateEnd;
      dom.startDateInput.value = state.dateStart;
    }
    renderFilterResults();
  });

  dom.clearDateRangeButton.addEventListener("click", () => {
    state.dateStart = "";
    state.dateEnd = "";
    dom.startDateInput.value = "";
    dom.endDateInput.value = "";
    renderFilterResults();
  });

  dom.toggleEncounterGroupsButton.addEventListener("click", () => {
    const visibleKeys = getVisibleEncounterGroupKeys();
    if (!visibleKeys.length) {
      return;
    }

    const allCollapsed = visibleKeys.every((key) => state.collapsedEncounterKeys.has(key));
    if (allCollapsed) {
      visibleKeys.forEach((key) => state.collapsedEncounterKeys.delete(key));
    } else {
      visibleKeys.forEach((key) => state.collapsedEncounterKeys.add(key));
    }

    renderTimeline();
  });

  dom.modalBackdrop.addEventListener("click", closeModal);
  dom.modalCloseButton.addEventListener("click", closeModal);
  dom.modalBackButton.addEventListener("click", modalBack);
  dom.dateHeatmap.addEventListener("pointerdown", handleHeatmapPointerDown);

  document.addEventListener("pointermove", handleHeatmapPointerMove);
  document.addEventListener("pointerup", handleHeatmapPointerUp);
  document.addEventListener("pointercancel", cancelHeatmapPointerDrag);

  document.addEventListener("click", (event) => {
    if (dom.typeFilter && dom.typeFilter.hasAttribute("open") && !dom.typeFilter.contains(event.target)) {
      dom.typeFilter.removeAttribute("open");
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isModalOpen()) {
      closeModal();
    }
    if (event.key === "Escape" && dom.typeFilter && dom.typeFilter.hasAttribute("open")) {
      dom.typeFilter.removeAttribute("open");
    }
  });
}

async function loadManifest() {
  if (window.location.protocol === "file:") {
    dom.sampleSelect.innerHTML = '<option value="">Serve over HTTP to use built-in samples</option>';
    setStatus("Built-in samples unavailable on file://");
    return;
  }

  try {
    setStatus("Loading sample manifest...");
    const response = await fetch(MANIFEST_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Manifest request failed (${response.status}).`);
    }

    const text = await response.text();
    const rows = parseManifestTsv(text);
    state.manifest = rows;
    state.sampleLookup = new Map(rows.map((row) => [row.ndjson_file, row]));
    populateSampleSelect();

    if (rows.length) {
      dom.sampleSelect.value = rows[0].ndjson_file;
      await loadSample(rows[0].ndjson_file, rows[0]);
    } else {
      setStatus("No sample patients were found in the manifest.");
    }
  } catch (error) {
    dom.sampleSelect.innerHTML = '<option value="">Samples unavailable</option>';
    setStatus(error instanceof Error ? error.message : "Failed to load manifest.");
  }
}

function parseManifestTsv(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    return [];
  }

  const headers = lines[0].split("\t");
  return lines.slice(1).map((line) => {
    const cells = line.split("\t");
    const row = {};
    headers.forEach((header, index) => {
      row[header] = String(cells[index] || "").trim();
    });
    return row;
  });
}

function populateSampleSelect() {
  dom.sampleSelect.innerHTML = "";
  if (!state.manifest.length) {
    dom.sampleSelect.innerHTML = '<option value="">No samples available</option>';
    return;
  }

  for (const row of state.manifest) {
    const option = document.createElement("option");
    option.value = row.ndjson_file;
    option.textContent = [
      row.index,
      prettifySlug(row.phenotype),
      prettifySlug(row.surgery),
      row.patient.replace(/_/g, " ")
    ].join(" · ");
    dom.sampleSelect.appendChild(option);
  }
}

async function loadSample(fileName, row) {
  try {
    setStatus(`Loading ${fileName}...`);
    const url = new URL(fileName, SAMPLE_BASE_URL).toString();
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Sample request failed (${response.status}).`);
    }
    const ndjsonText = await response.text();
    const label = row
      ? `${row.index} · ${prettifySlug(row.phenotype)} · ${prettifySlug(row.surgery)} · ${row.patient.replace(/_/g, " ")}`
      : fileName;
    loadNdjsonText(ndjsonText, label);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : `Failed to load ${fileName}.`);
  }
}

function loadNdjsonText(ndjsonText, sourceLabel) {
  const resources = parseNdjsonText(ndjsonText);
  const dataset = buildDataset(resources, sourceLabel);

  state.textFilter = getTextFilterValue();
  window.clearTimeout(textFilterDebounceHandle);
  state.entries = dataset.entries;
  state.entriesByKey = dataset.entriesByKey;
  state.resourceMap = dataset.resourceMap;
  state.referenceIndex = dataset.referenceIndex;
  state.selectedTypes = getSelectedTypesForDataset(dataset.filters);
  state.sourceLabel = dataset.sourceLabel;
  state.collapsedEncounterKeys = new Set();
  state.modalStack = [];
  state.activeTab = "tree";
  render();
}

function parseNdjsonText(ndjsonText) {
  const resources = [];
  const lines = String(ndjsonText || "").split(/\r?\n/);

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    try {
      const resource = JSON.parse(trimmed);
      if (!resource || typeof resource !== "object") {
        throw new Error("Line is not a JSON object.");
      }
      resources.push(resource);
    } catch (error) {
      throw new Error(`NDJSON parse error on line ${index + 1}: ${error instanceof Error ? error.message : "Invalid JSON."}`);
    }
  });

  if (!resources.length) {
    throw new Error("The supplied file did not contain any FHIR resources.");
  }

  return resources;
}

function buildDataset(resources, sourceLabel) {
  const keyed = resources.map((resource, index) => {
    const key = createResourceKey(resource, index);
    return { key, resource, index };
  });

  const resourceMap = new Map(keyed.map((item) => [item.key, item.resource]));
  const referenceIndex = buildReferenceIndex(keyed);

  const entries = keyed.map((item) =>
    buildEntry(item.key, item.resource, item.index, resourceMap, referenceIndex)
  );
  applyIbdRelatedFlags(entries, referenceIndex);

  const entriesByKey = new Map(entries.map((entry) => [entry.key, entry]));
  const types = Array.from(new Set(entries.map((entry) => entry.resourceType))).sort(TYPE_COLLATOR.compare);
  const filters = getFilterOptionsFromEntries(entries);
  const patientEntry = entries.find((entry) => entry.resourceType === "Patient");
  const derivedSourceLabel = patientEntry ? `${sourceLabel} · ${patientEntry.title}` : sourceLabel;

  return {
    entries,
    entriesByKey,
    resourceMap,
    referenceIndex,
    types,
    filters,
    sourceLabel: derivedSourceLabel
  };
}

function getTextFilterValue() {
  return String(dom.textFilterInput.value || "").trim().toLowerCase();
}

function normalizeDateInputValue(value) {
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function parseDateInputTimestamp(value, endOfDay = false) {
  const text = normalizeDateInputValue(value);
  if (!text) {
    return null;
  }

  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = endOfDay
    ? new Date(year, month, day, 23, 59, 59, 999)
    : new Date(year, month, day, 0, 0, 0, 0);
  const timestamp = date.getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatDateInputValue(timestamp) {
  if (!Number.isFinite(timestamp)) {
    return "";
  }

  const date = new Date(timestamp);
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getSelectedTypesForDataset(filters) {
  const nextSelectedTypes = new Set();

  for (const filter of filters || []) {
    const filterKey = String(filter && filter.key || "");
    const resourceType = String(filter && filter.resourceType || "");
    if (!filterKey || !resourceType) {
      continue;
    }

    if (!state.typeSelections.has(filterKey)) {
      const fallbackSelection = state.typeSelections.has(resourceType)
        ? state.typeSelections.get(resourceType)
        : !DEFAULT_UNCHECKED_RESOURCE_TYPES.has(resourceType);
      state.typeSelections.set(filterKey, !!fallbackSelection);
    }

    if (state.typeSelections.get(filterKey)) {
      nextSelectedTypes.add(filterKey);
    }
  }

  return nextSelectedTypes;
}

function setTypeSelection(type, checked) {
  const resourceType = String(type || "");
  if (!resourceType) {
    return;
  }
  state.typeSelections.set(resourceType, !!checked);
}

function createResourceKey(resource, index) {
  const resourceType = cleanText(resource && resource.resourceType) || "Resource";
  const id = cleanText(resource && resource.id) || `row-${index + 1}`;
  return `${resourceType}/${id}`;
}

function buildReferenceIndex(keyedResources) {
  const index = new Map();

  function addReference(ref, key) {
    const text = cleanText(ref);
    if (!text || index.has(text)) {
      return;
    }
    index.set(text, key);
  }

  for (const item of keyedResources) {
    const { key, resource } = item;
    const resourceType = cleanText(resource.resourceType);
    const id = cleanText(resource.id);

    addReference(key, key);
    if (id) {
      addReference(id, key);
      addReference(`urn:uuid:${id}`, key);
      addReference(`${resourceType}/${id}`, key);
    }

    for (const identifier of toArray(resource.identifier)) {
      const system = cleanText(identifier && identifier.system);
      const value = cleanText(identifier && identifier.value);
      if (!resourceType || !system || !value) {
        continue;
      }
      addReference(`${resourceType}?identifier=${system}|${value}`, key);
    }
  }

  return index;
}

function buildEntry(key, resource, index, resourceMap, referenceIndex) {
  const dateInfo = deriveDateInfo(resource, resourceMap, referenceIndex);
  const attachments = extractAttachments(resource);
  const title = buildResourceTitle(resource, resourceMap, referenceIndex);
  const facts = collectSummaryFacts(resource, resourceMap, referenceIndex);
  const subtitle = buildResourceSubtitle(resource, resourceMap, referenceIndex);
  const notePreview = buildNotePreview(attachments, resource);
  const searchBlob = buildSearchBlob(resource, title, subtitle, facts, attachments);
  const leafEntries = buildTreeLeafEntries(resource);
  const treeRoot = compressTree(buildPathTree(leafEntries));
  const resourceType = cleanText(resource.resourceType) || "Resource";
  const primaryEncounterKey = derivePrimaryEncounterKey(resource, referenceIndex);
  const filterInfo = deriveFilterInfo(resource);

  return {
    key,
    index,
    resource,
    resourceType,
    primaryEncounterKey,
    filterKey: filterInfo.key,
    filterLabel: filterInfo.label,
    typeTone: getResourceTypeTone(resourceType),
    title,
    subtitle,
    facts,
    attachments,
    notePreview,
    dateInfo,
    leafEntries,
    treeRoot,
    searchBlob,
    jsonText: JSON.stringify(resource, null, 2)
  };
}

function derivePrimaryEncounterKey(resource, referenceIndex) {
  if (!resource || cleanText(resource.resourceType) === "Encounter") {
    return "";
  }

  const candidates = [
    resource.encounter,
    resource.context,
    resource.context && resource.context.encounter,
    toArray(resource.item).flatMap((item) => toArray(item && item.encounter))
  ];
  const resolved = new Set();

  candidates.forEach((candidate) => collectResolvedReferenceKeys(candidate, referenceIndex, resolved));

  for (const key of resolved) {
    if (String(key || "").startsWith("Encounter/")) {
      return key;
    }
  }

  return "";
}

function deriveFilterInfo(resource) {
  const resourceType = cleanText(resource && resource.resourceType) || "Resource";

  if (resourceType === "Observation") {
    const category = getPrimaryObservationCategoryFacet(resource);
    return buildFilterInfo(resourceType, category);
  }

  if (resourceType === "Condition") {
    const category = getPrimaryConditionCategoryFacet(resource);
    return buildFilterInfo(resourceType, category);
  }

  if (resourceType === "Encounter") {
    const encounterClass = getEncounterClassFacet(resource);
    return buildFilterInfo(resourceType, encounterClass);
  }

  return buildFilterInfo(resourceType, null);
}

function buildFilterInfo(resourceType, facet) {
  const type = cleanText(resourceType) || "Resource";
  if (!facet || !facet.key || !facet.label) {
    return {
      key: type,
      label: type
    };
  }

  return {
    key: `${type}::${facet.key}`,
    label: `${type} (${facet.label})`
  };
}

function getPrimaryObservationCategoryFacet(resource) {
  return getPrimaryCodeableFacet(resource && resource.category);
}

function getPrimaryConditionCategoryFacet(resource) {
  return getPrimaryCodeableFacet(resource && resource.category);
}

function getEncounterClassFacet(resource) {
  const coding = resource && resource.class;
  if (!coding || typeof coding !== "object") {
    return null;
  }

  const code = cleanText(coding.code);
  const display = cleanText(coding.display);
  const rawKey = code || display;
  if (!rawKey) {
    return null;
  }

  return {
    key: normalizeFilterFacetKey(rawKey),
    label: code || formatFilterFacetLabel(display)
  };
}

function getPrimaryCodeableFacet(value) {
  for (const concept of toArray(value)) {
    if (!concept || typeof concept !== "object") {
      continue;
    }

    const coding = toArray(concept.coding).find((item) => cleanText(item && (item.code || item.display)));
    const code = cleanText(coding && coding.code);
    const display = cleanText(coding && coding.display);
    const text = cleanText(concept.text);
    const rawKey = code || display || text;
    const rawLabel = display || text || code;

    if (!rawKey || !rawLabel) {
      continue;
    }

    return {
      key: normalizeFilterFacetKey(rawKey),
      label: formatFilterFacetLabel(rawLabel)
    };
  }

  return null;
}

function normalizeFilterFacetKey(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatFilterFacetLabel(value) {
  const text = cleanText(value);
  if (!text) {
    return "";
  }

  const override = FILTER_FACET_LABEL_OVERRIDES.get(text.toLowerCase());
  if (override) {
    return override;
  }

  if (/^[A-Z0-9]{2,8}$/.test(text)) {
    return text;
  }

  return text
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function getFilterOptionsFromEntries(entries) {
  const seen = new Map();

  (entries || []).forEach((entry) => {
    if (!entry || !entry.filterKey) {
      return;
    }
    if (!seen.has(entry.filterKey)) {
      seen.set(entry.filterKey, {
        key: entry.filterKey,
        label: entry.filterLabel,
        resourceType: entry.resourceType
      });
    }
  });

  return [...seen.values()].sort(compareFilterOptions);
}

function compareFilterOptions(left, right) {
  const typeCompare = TYPE_COLLATOR.compare(String(left && left.resourceType || ""), String(right && right.resourceType || ""));
  if (typeCompare !== 0) {
    return typeCompare;
  }

  return TYPE_COLLATOR.compare(String(left && left.label || ""), String(right && right.label || ""));
}

function deriveDateInfo(resource, resourceMap, referenceIndex) {
  const candidates = [
    resource.effectiveDateTime,
    resource.effectiveInstant,
    resource.effectivePeriod && resource.effectivePeriod.start,
    resource.issued,
    resource.date,
    resource.recordedDate,
    resource.authoredOn,
    resource.occurrenceDateTime,
    resource.occurrencePeriod && resource.occurrencePeriod.start,
    resource.performedDateTime,
    resource.performedPeriod && resource.performedPeriod.start,
    resource.onsetDateTime,
    resource.onsetPeriod && resource.onsetPeriod.start,
    resource.abatementDateTime,
    resource.abatementPeriod && resource.abatementPeriod.start,
    resource.assertedDate,
    resource.period && resource.period.start,
    resource.context && resource.context.period && resource.context.period.start,
    resource.billablePeriod && resource.billablePeriod.start,
    resource.created,
    resource.sent,
    resource.start,
    resource.birthDate,
    resource.meta && resource.meta.lastUpdated
  ];

  let raw = firstValidDate(candidates);
  if (!raw) {
    const encounterReference = firstReferenceValue([
      resource.encounter,
      toArray(resource.context && resource.context.encounter)[0]
    ]);
    const resolved = resolveReferenceResource(encounterReference, resourceMap, referenceIndex);
    raw = resolved ? firstValidDate([resolved.period && resolved.period.start, resolved.date, resolved.effectiveDateTime]) : "";
  }

  if (!raw) {
    return {
      raw: "",
      timestamp: null,
      dayLabel: "Undated",
      timeLabel: "",
      fullLabel: "Undated"
    };
  }

  const date = parseDateValue(raw);
  if (!date || !Number.isFinite(date.getTime())) {
    return {
      raw,
      timestamp: null,
      dayLabel: raw,
      timeLabel: "",
      fullLabel: raw
    };
  }

  const hasTime = hasExplicitTime(raw);
  return {
    raw,
    timestamp: date.getTime(),
    dayLabel: DATE_FORMATTER.format(date),
    timeLabel: hasTime ? TIME_FORMATTER.format(date) : "",
    fullLabel: hasTime ? DATE_TIME_FORMATTER.format(date) : DATE_FORMATTER.format(date)
  };
}

function collectSummaryFacts(resource, resourceMap, referenceIndex) {
  const facts = [];
  const type = cleanText(resource.resourceType);

  switch (type) {
    case "Patient":
      addFact(facts, "Name", getHumanNameText(resource.name));
      addFact(facts, "Sex", cleanText(resource.gender));
      addFact(facts, "DOB", formatMaybeDate(resource.birthDate));
      addFact(facts, "MRN", getIdentifierValue(resource.identifier, "MR"));
      addFact(facts, "Language", getCodeableConceptText(toArray(resource.communication)[0] && toArray(resource.communication)[0].language));
      addFact(facts, "Address", getAddressText(toArray(resource.address)[0]));
      break;

    case "Encounter":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Type", getCodeableConceptText(resource.type));
      addFact(facts, "Class", getCodingText(resource.class));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Location", getReferenceText(toArray(resource.location).map((item) => item && item.location), resourceMap, referenceIndex));
      addFact(facts, "Clinician", getReferenceText(toArray(resource.participant).map((item) => item && item.individual), resourceMap, referenceIndex));
      break;

    case "Condition":
      addFact(facts, "Clinical status", getCodeableConceptText(resource.clinicalStatus));
      addFact(facts, "Verification", getCodeableConceptText(resource.verificationStatus));
      addFact(facts, "Severity", getCodeableConceptText(resource.severity));
      addFact(facts, "Onset", formatMaybeDate(resource.onsetDateTime || (resource.onsetPeriod && resource.onsetPeriod.start)));
      addFact(facts, "Body site", getCodeableConceptText(resource.bodySite));
      addFact(facts, "Encounter", getReferenceText(resource.encounter, resourceMap, referenceIndex));
      break;

    case "Observation":
      addFact(facts, "Value", getObservationValueText(resource));
      addFact(facts, "Interpretation", getCodeableConceptText(resource.interpretation));
      addFact(facts, "Category", getCodeableConceptText(resource.category));
      addFact(facts, "Body site", getCodeableConceptText(resource.bodySite));
      addFact(facts, "Components", getObservationComponentSummary(resource));
      addFact(facts, "Encounter", getReferenceText(resource.encounter, resourceMap, referenceIndex));
      break;

    case "Procedure":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Performed", formatMaybeDate(resource.performedDateTime || (resource.performedPeriod && resource.performedPeriod.start)));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Outcome", getCodeableConceptText(resource.outcome));
      addFact(facts, "Location", getReferenceText(resource.location, resourceMap, referenceIndex));
      addFact(facts, "Performer", getReferenceText(toArray(resource.performer).map((item) => item && item.actor), resourceMap, referenceIndex));
      break;

    case "MedicationRequest":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Intent", cleanText(resource.intent));
      addFact(facts, "Medication", getMedicationText(resource, resourceMap, referenceIndex));
      addFact(facts, "Dosage", getDosageText(resource));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Authored", formatMaybeDate(resource.authoredOn));
      break;

    case "MedicationAdministration":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Medication", getMedicationText(resource, resourceMap, referenceIndex));
      addFact(facts, "Dose", getQuantityText(resource.dosage && resource.dosage.dose));
      addFact(facts, "Rate", getRatioText(resource.dosage && resource.dosage.rateRatio));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Encounter", getReferenceText(resource.context || resource.encounter, resourceMap, referenceIndex));
      break;

    case "MedicationStatement":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Medication", getMedicationText(resource, resourceMap, referenceIndex));
      addFact(facts, "Dosage", getDosageText(resource));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Source", getReferenceText(resource.informationSource, resourceMap, referenceIndex));
      break;

    case "DiagnosticReport":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Category", getCodeableConceptText(resource.category));
      addFact(facts, "Results", getReferenceText(resource.result, resourceMap, referenceIndex));
      addFact(facts, "Conclusion", cleanText(resource.conclusion));
      addFact(facts, "Performer", getReferenceText(resource.performer, resourceMap, referenceIndex));
      addFact(facts, "Encounter", getReferenceText(resource.encounter, resourceMap, referenceIndex));
      break;

    case "DocumentReference":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Type", getCodeableConceptText(resource.type));
      addFact(facts, "Author", getReferenceText(resource.author, resourceMap, referenceIndex));
      addFact(facts, "Encounter", getReferenceText(toArray(resource.context && resource.context.encounter), resourceMap, referenceIndex));
      addFact(facts, "Custodian", getReferenceText(resource.custodian, resourceMap, referenceIndex));
      addFact(facts, "Attachments", String(extractAttachments(resource).length || 0));
      break;

    case "ServiceRequest":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Intent", cleanText(resource.intent));
      addFact(facts, "Reason", joinValues([getCodeableConceptText(resource.reasonCode), getReferenceText(resource.reasonReference, resourceMap, referenceIndex)]));
      addFact(facts, "Requester", getReferenceText(resource.requester, resourceMap, referenceIndex));
      addFact(facts, "Performer", getReferenceText(resource.performer, resourceMap, referenceIndex));
      addFact(facts, "Occurrence", formatMaybeDate(resource.occurrenceDateTime || (resource.occurrencePeriod && resource.occurrencePeriod.start)));
      break;

    case "Immunization":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Vaccine", getCodeableConceptText(resource.vaccineCode));
      addFact(facts, "Date", formatMaybeDate(resource.occurrenceDateTime));
      addFact(facts, "Location", getReferenceText(resource.location, resourceMap, referenceIndex));
      addFact(facts, "Encounter", getReferenceText(resource.encounter, resourceMap, referenceIndex));
      break;

    case "AllergyIntolerance":
      addFact(facts, "Clinical status", getCodeableConceptText(resource.clinicalStatus));
      addFact(facts, "Verification", getCodeableConceptText(resource.verificationStatus));
      addFact(facts, "Criticality", cleanText(resource.criticality));
      addFact(facts, "Category", joinValues(toArray(resource.category)));
      addFact(facts, "Reaction", getAllergyReactionSummary(resource));
      addFact(facts, "Recorder", getReferenceText(resource.recorder, resourceMap, referenceIndex));
      break;

    case "CarePlan":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Intent", cleanText(resource.intent));
      addFact(facts, "Category", getCodeableConceptText(resource.category));
      addFact(facts, "Description", cleanText(resource.description));
      addFact(facts, "Addresses", getReferenceText(resource.addresses, resourceMap, referenceIndex));
      addFact(facts, "Activities", getCarePlanActivitySummary(resource));
      break;

    case "Goal":
      addFact(facts, "Status", cleanText(resource.lifecycleStatus));
      addFact(facts, "Description", getCodeableConceptText(resource.description));
      addFact(facts, "Start", formatMaybeDate(resource.startDate));
      addFact(facts, "Target", getGoalTargetSummary(resource));
      break;

    case "Claim":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Type", getCodeableConceptText(resource.type));
      addFact(facts, "Provider", getReferenceText(resource.provider, resourceMap, referenceIndex));
      addFact(facts, "Facility", getReferenceText(resource.facility, resourceMap, referenceIndex));
      addFact(facts, "Total", getMoneyText(resource.total));
      addFact(facts, "Encounter", getReferenceText(resource.item && toArray(resource.item).flatMap((item) => toArray(item && item.encounter)), resourceMap, referenceIndex));
      break;

    case "ExplanationOfBenefit":
      addFact(facts, "Status", cleanText(resource.status));
      addFact(facts, "Outcome", cleanText(resource.outcome));
      addFact(facts, "Provider", getReferenceText(resource.provider, resourceMap, referenceIndex));
      addFact(facts, "Facility", getReferenceText(resource.facility, resourceMap, referenceIndex));
      addFact(facts, "Claim", getReferenceText(resource.claim, resourceMap, referenceIndex));
      addFact(facts, "Payment", getMoneyText(resource.payment && resource.payment.amount));
      break;

    case "Practitioner":
      addFact(facts, "Name", getHumanNameText(resource.name));
      addFact(facts, "Gender", cleanText(resource.gender));
      addFact(facts, "Identifier", getIdentifierValue(resource.identifier));
      addFact(facts, "Qualifications", getQualificationSummary(resource));
      break;

    case "Organization":
      addFact(facts, "Name", cleanText(resource.name));
      addFact(facts, "Type", getCodeableConceptText(resource.type));
      addFact(facts, "Phone", getTelecomText(resource.telecom));
      addFact(facts, "Address", getAddressText(toArray(resource.address)[0]));
      break;

    case "Location":
      addFact(facts, "Name", cleanText(resource.name));
      addFact(facts, "Type", getCodeableConceptText(resource.type));
      addFact(facts, "Address", getAddressText(resource.address));
      addFact(facts, "Managing org", getReferenceText(resource.managingOrganization, resourceMap, referenceIndex));
      break;
  }

  if (facts.length < 4) {
    addFact(facts, "Status", cleanText(resource.status));
    addFact(facts, "Code", getCodeableConceptText(resource.code));
    addFact(facts, "Subject", getReferenceText(resource.subject, resourceMap, referenceIndex));
    addFact(facts, "Encounter", getReferenceText(resource.encounter, resourceMap, referenceIndex));
  }

  return dedupeFacts(facts).slice(0, 6);
}

function buildResourceTitle(resource, resourceMap, referenceIndex) {
  const type = cleanText(resource.resourceType);

  switch (type) {
    case "Patient":
      return getHumanNameText(resource.name) || "Patient";
    case "Encounter":
      return getCodeableConceptText(resource.type) || getCodingText(resource.class) || "Encounter";
    case "Condition":
      return getCodeableConceptText(resource.code) || "Condition";
    case "Observation":
      return getCodeableConceptText(resource.code) || "Observation";
    case "Procedure":
      return getCodeableConceptText(resource.code) || "Procedure";
    case "MedicationRequest":
    case "MedicationAdministration":
    case "MedicationStatement":
      return getMedicationText(resource, resourceMap, referenceIndex) || type;
    case "DiagnosticReport":
      return getCodeableConceptText(resource.code) || "Diagnostic report";
    case "DocumentReference":
      return getCodeableConceptText(resource.type) || "Clinical note";
    case "ServiceRequest":
      return getCodeableConceptText(resource.code) || "Service request";
    case "Immunization":
      return getCodeableConceptText(resource.vaccineCode) || "Immunization";
    case "AllergyIntolerance":
      return getCodeableConceptText(resource.code) || cleanText(resource.recordedDate) || "Allergy";
    case "Organization":
    case "Location":
      return cleanText(resource.name) || type;
    case "Practitioner":
      return getHumanNameText(resource.name) || "Practitioner";
    case "Goal":
      return getCodeableConceptText(resource.description) || "Goal";
    default:
      return (
        getCodeableConceptText(resource.code) ||
        cleanText(resource.description) ||
        cleanText(resource.title) ||
        cleanText(resource.name) ||
        type ||
        "Resource"
      );
  }
}

function buildResourceSubtitle(resource, resourceMap, referenceIndex) {
  const parts = [];
  const type = cleanText(resource.resourceType);

  switch (type) {
    case "Encounter":
      pushUnique(parts, getReferenceText(resource.serviceProvider, resourceMap, referenceIndex));
      break;
    case "Observation":
      pushUnique(parts, getObservationValueText(resource));
      break;
    case "Condition":
      pushUnique(parts, getCodeableConceptText(resource.clinicalStatus));
      break;
    case "DocumentReference":
      pushUnique(parts, getReferenceText(resource.author, resourceMap, referenceIndex));
      break;
    case "DiagnosticReport":
      pushUnique(parts, cleanText(resource.conclusion));
      break;
    case "MedicationRequest":
      pushUnique(parts, getDosageText(resource));
      break;
    case "Procedure":
      pushUnique(parts, getCodeableConceptText(resource.outcome));
      break;
    case "Claim":
    case "ExplanationOfBenefit":
      pushUnique(parts, getMoneyText(resource.total));
      break;
  }

  return parts.join(" • ");
}

function extractAttachments(resource) {
  const attachments = [];
  const resourceType = cleanText(resource.resourceType);

  function pushAttachment(rawAttachment, labelPrefix, index) {
    if (!rawAttachment || typeof rawAttachment !== "object") {
      return;
    }

    let text = "";
    if (typeof rawAttachment.data === "string" && rawAttachment.data.trim()) {
      text = decodeBase64Utf8(rawAttachment.data);
    } else if (typeof rawAttachment.text === "string" && rawAttachment.text.trim()) {
      text = rawAttachment.text;
    }

    const normalizedText = normalizeAttachmentText(text);
    attachments.push({
      title: cleanText(rawAttachment.title) || `${labelPrefix} ${index + 1}`,
      contentType: cleanText(rawAttachment.contentType) || "text/plain",
      text: normalizedText
    });
  }

  if (resourceType === "DocumentReference") {
    toArray(resource.content).forEach((item, index) => pushAttachment(item && item.attachment, "Attachment", index));
  }

  if (resourceType === "DiagnosticReport") {
    toArray(resource.presentedForm).forEach((item, index) => pushAttachment(item, "Presented form", index));
  }

  if (resourceType === "Communication") {
    toArray(resource.payload).forEach((item, index) => pushAttachment(item && item.contentAttachment, "Payload", index));
  }

  return attachments.filter((attachment) => attachment.text);
}

function buildNotePreview(attachments, resource) {
  const noteText = attachments[0] && attachments[0].text;
  if (noteText) {
    const skipStandaloneDate = cleanText(resource && resource.resourceType) === "DocumentReference";
    return truncateText(firstMeaningfulLine(noteText, { skipStandaloneDate }), 280);
  }

  const narrative = stripHtml(resource.text && resource.text.div);
  if (narrative) {
    return truncateText(narrative, 220);
  }

  return "";
}

function buildSearchBlob(resource, title, subtitle, facts, attachments) {
  const factText = facts.map((fact) => `${fact.label} ${fact.value}`).join(" ");
  const attachmentText = attachments.map((attachment) => attachment.text).join(" ");
  const structuredText = collectSearchableStrings(resource).join(" ");
  return [
    cleanText(resource.resourceType),
    title,
    subtitle,
    factText,
    attachmentText,
    structuredText
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function applyIbdRelatedFlags(entries, referenceIndex) {
  const entryByKey = new Map(entries.map((entry) => [entry.key, entry]));
  const outgoing = new Map();
  const incoming = new Map();

  for (const entry of entries) {
    const references = collectResolvedReferenceKeys(entry.resource, referenceIndex);
    outgoing.set(entry.key, references);
    for (const referenceKey of references) {
      if (!incoming.has(referenceKey)) {
        incoming.set(referenceKey, new Set());
      }
      incoming.get(referenceKey).add(entry.key);
    }
  }

  const directKeys = new Set(entries.filter(matchesIbdDirectly).map((entry) => entry.key));
  const relatedKeys = new Set(directKeys);
  const encounterKeys = new Set();

  for (const entry of entries) {
    if (entry.resourceType === "Encounter" && directKeys.has(entry.key)) {
      encounterKeys.add(entry.key);
    }
  }

  for (const directKey of directKeys) {
    for (const referenceKey of outgoing.get(directKey) || []) {
      if (referenceKey.startsWith("Encounter/")) {
        encounterKeys.add(referenceKey);
      }
      const referencedEntry = entryByKey.get(referenceKey);
      if (referencedEntry && IBD_ONE_HOP_TYPES.has(referencedEntry.resourceType)) {
        relatedKeys.add(referenceKey);
      }
    }

    for (const referrerKey of incoming.get(directKey) || []) {
      const referrerEntry = entryByKey.get(referrerKey);
      if (referrerEntry && IBD_ONE_HOP_TYPES.has(referrerEntry.resourceType)) {
        relatedKeys.add(referrerKey);
      }
    }
  }

  let changed = true;
  while (changed) {
    changed = false;

    // Keep encounter parents visible whenever an already-related resource nests beneath them.
    for (const entry of entries) {
      if (!relatedKeys.has(entry.key) || !entry.primaryEncounterKey || encounterKeys.has(entry.primaryEncounterKey)) {
        continue;
      }

      encounterKeys.add(entry.primaryEncounterKey);
      changed = true;
    }

    for (const entry of entries) {
      if (
        !relatedKeys.has(entry.key) &&
        IBD_ENCOUNTER_CONTEXT_TYPES.has(entry.resourceType) &&
        intersects(outgoing.get(entry.key), encounterKeys)
      ) {
        relatedKeys.add(entry.key);
        changed = true;
      }
    }
  }

  for (const entry of entries) {
    entry.isIbdRelated = relatedKeys.has(entry.key) || encounterKeys.has(entry.key);
  }
}

function matchesIbdDirectly(entry) {
  const haystack = String(entry.searchBlob || "");
  return IBD_DIRECT_PATTERNS.some((pattern) => pattern.test(haystack));
}

function collectResolvedReferenceKeys(value, referenceIndex, out = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectResolvedReferenceKeys(item, referenceIndex, out));
    return out;
  }

  if (!value || typeof value !== "object") {
    return out;
  }

  for (const [key, child] of Object.entries(value)) {
    if (key === "reference" && typeof child === "string") {
      const resolved = resolveReferenceKey(child, referenceIndex);
      if (resolved) {
        out.add(resolved);
      }
      continue;
    }
    collectResolvedReferenceKeys(child, referenceIndex, out);
  }

  return out;
}

function intersects(left, right) {
  if (!(left instanceof Set) || !(right instanceof Set) || !left.size || !right.size) {
    return false;
  }

  for (const value of left) {
    if (right.has(value)) {
      return true;
    }
  }

  return false;
}

function render() {
  renderResourceTypeFilters();
  renderDateFilter();
  renderTimeline();
  renderModal();
}

function renderFilterResults() {
  renderDateFilter();
  renderTimeline();
}

function renderResourceTypeFilters() {
  dom.resourceTypeFilters.innerHTML = "";

  if (!state.entries.length) {
    dom.resourceTypeSummary.textContent = "All filters";
    const empty = document.createElement("span");
    empty.className = "empty-inline";
    empty.textContent = "Load a patient to filter resources.";
    dom.resourceTypeFilters.appendChild(empty);
    return;
  }

  const counts = new Map();
  for (const entry of state.entries) {
    counts.set(entry.filterKey, (counts.get(entry.filterKey) || 0) + 1);
  }

  const filterOptions = getFilterOptionsFromEntries(state.entries);
  const allFilterKeys = filterOptions.map((option) => option.key);
  const selectedCount = state.selectedTypes.size;
  dom.resourceTypeSummary.textContent =
    selectedCount === allFilterKeys.length
      ? "All filters"
      : selectedCount === 0
        ? "No filters"
        : `${selectedCount} filter${selectedCount === 1 ? "" : "s"}`;

  dom.resourceTypeFilters.appendChild(
    buildTypeFilterOption("All filters", state.selectedTypes.size === allFilterKeys.length, state.entries.length, () => {
      const selectAll = state.selectedTypes.size !== allFilterKeys.length;
      allFilterKeys.forEach((filterKey) => setTypeSelection(filterKey, selectAll));
      state.selectedTypes = getSelectedTypesForDataset(filterOptions);
      renderResourceTypeFilters();
      renderFilterResults();
    })
  );

  for (const option of filterOptions) {
    const checked = state.selectedTypes.has(option.key);
    dom.resourceTypeFilters.appendChild(
      buildTypeFilterOption(option.label, checked, counts.get(option.key), () => {
        if (checked) {
          setTypeSelection(option.key, false);
          state.selectedTypes = new Set([...state.selectedTypes].filter((item) => item !== option.key));
        } else {
          setTypeSelection(option.key, true);
          state.selectedTypes = new Set([...state.selectedTypes, option.key]);
        }
        renderResourceTypeFilters();
        renderFilterResults();
      })
    );
  }
}

function renderDateFilter() {
  const datasetBounds = getDatasetDateBounds(state.entries);
  const heatmap = buildDateHeatmapModel();

  dom.startDateInput.value = state.dateStart;
  dom.endDateInput.value = state.dateEnd;
  dom.startDateInput.disabled = !state.entries.length;
  dom.endDateInput.disabled = !state.entries.length;
  dom.clearDateRangeButton.disabled = !state.dateStart && !state.dateEnd;

  syncDateInputBounds(dom.startDateInput, datasetBounds);
  syncDateInputBounds(dom.endDateInput, datasetBounds);

  dom.dateHeatmap.innerHTML = "";
  dom.dateHeatmap.style.gridTemplateColumns = "";
  dom.dateHeatmapStartLabel.textContent = heatmap.startLabel;
  dom.dateHeatmapEndLabel.textContent = heatmap.endLabel;
  dom.dateHeatmap.setAttribute("aria-label", heatmap.ariaLabel);

  if (!heatmap.bins.length) {
    const empty = document.createElement("div");
    empty.className = "heatmap-empty";
    empty.textContent = heatmap.emptyLabel;
    dom.dateHeatmap.appendChild(empty);
    return;
  }

  dom.dateHeatmap.style.gridTemplateColumns = `repeat(${heatmap.bins.length}, minmax(0, 1fr))`;

  heatmap.bins.forEach((bin) => {
    const cell = document.createElement("div");
    cell.className = `heatmap-cell${bin.isActive ? " is-active" : ""}${bin.isOutside ? " is-outside" : ""}`;
    cell.dataset.startDate = formatDateInputValue(bin.start);
    cell.dataset.endDate = formatDateInputValue(bin.end);
    cell.style.setProperty("--heat-alpha", String(bin.alpha));
    cell.title = `${formatHeatmapHoverLabel(bin.start, bin.end)} · ${shortNumber(bin.count)} resource${bin.count === 1 ? "" : "s"}`;
    dom.dateHeatmap.appendChild(cell);
  });
}

function getDatasetDateBounds(entries) {
  const timestamps = entries
    .map((entry) => entry.dateInfo.timestamp)
    .filter((timestamp) => Number.isFinite(timestamp));

  if (!timestamps.length) {
    return null;
  }

  return {
    min: Math.min(...timestamps),
    max: Math.max(...timestamps)
  };
}

function syncDateInputBounds(input, bounds) {
  if (!bounds) {
    input.removeAttribute("min");
    input.removeAttribute("max");
    return;
  }

  input.min = formatDateInputValue(bounds.min);
  input.max = formatDateInputValue(bounds.max);
}

function buildDateHeatmapModel() {
  const entries = getFilteredEntries({ ignoreDate: true });
  const datedEntries = entries.filter((entry) => Number.isFinite(entry.dateInfo.timestamp));

  if (!datedEntries.length) {
    return {
      bins: [],
      startLabel: "",
      endLabel: "",
      emptyLabel: entries.length ? "No dated resources" : "No matching dates",
      ariaLabel: entries.length ? "No dated resources for the current filters." : "No matching resources for the current filters."
    };
  }

  const minTimestamp = Math.min(...datedEntries.map((entry) => entry.dateInfo.timestamp));
  const maxTimestamp = Math.max(...datedEntries.map((entry) => entry.dateInfo.timestamp));
  const bins = buildHeatmapBins(minTimestamp, maxTimestamp);
  const selectedStart = parseDateInputTimestamp(state.dateStart, false);
  const selectedEnd = parseDateInputTimestamp(state.dateEnd, true);
  const hasDateRange = selectedStart !== null || selectedEnd !== null;

  bins.forEach((bin) => {
    bin.count = 0;
    bin.alpha = 0;
    bin.isActive = !hasDateRange;
    bin.isOutside = false;
  });

  for (const entry of datedEntries) {
    const timestamp = entry.dateInfo.timestamp;
    const bin = bins.find((candidate) => timestamp >= candidate.start && timestamp <= candidate.end);
    if (bin) {
      bin.count += 1;
    }
  }

  const maxCount = Math.max(...bins.map((bin) => bin.count), 0);
  bins.forEach((bin) => {
    const overlap = isRangeOverlap(bin.start, bin.end, selectedStart, selectedEnd);
    bin.isActive = hasDateRange ? overlap : false;
    bin.isOutside = hasDateRange && !overlap;
    bin.alpha = bin.count && maxCount ? (bin.isOutside ? 0.08 : 0.16) + (bin.count / maxCount) * 0.64 : 0;
    bin.label = formatHeatmapBinLabel(bin.start, bin.end);
  });

  return {
    bins,
    startLabel: MONTH_FORMATTER.format(new Date(minTimestamp)),
    endLabel: MONTH_FORMATTER.format(new Date(maxTimestamp)),
    emptyLabel: "",
    ariaLabel: `${shortNumber(datedEntries.length)} dated resources between ${formatMaybeDate(formatDateInputValue(minTimestamp))} and ${formatMaybeDate(formatDateInputValue(maxTimestamp))}.`
  };
}

function buildHeatmapBins(minTimestamp, maxTimestamp) {
  if (!Number.isFinite(minTimestamp) || !Number.isFinite(maxTimestamp)) {
    return [];
  }

  const minDateValue = formatDateInputValue(minTimestamp);
  const maxDateValue = formatDateInputValue(maxTimestamp);
  const daySpan = getInclusiveDaySpan(minDateValue, maxDateValue);

  if (daySpan <= 31) {
    return buildDailyHeatmapBins(minDateValue, maxDateValue);
  }

  return buildMonthlyHeatmapBins(minDateValue, maxDateValue);
}

function buildDailyHeatmapBins(startDateValue, endDateValue) {
  const bins = [];
  const cursor = createLocalDateFromValue(startDateValue);
  const last = createLocalDateFromValue(endDateValue);

  while (cursor && last && cursor.getTime() <= last.getTime()) {
    const dateValue = formatDateInputValue(cursor.getTime());
    bins.push({
      start: parseDateInputTimestamp(dateValue, false),
      end: parseDateInputTimestamp(dateValue, true),
      label: formatMaybeDate(dateValue)
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return bins;
}

function buildMonthlyHeatmapBins(startDateValue, endDateValue) {
  const bins = [];
  const datasetStart = parseDateInputTimestamp(startDateValue, false);
  const datasetEnd = parseDateInputTimestamp(endDateValue, true);
  const cursor = createLocalDateFromValue(startDateValue);
  const last = createLocalDateFromValue(endDateValue);

  if (!cursor || !last || datasetStart === null || datasetEnd === null) {
    return bins;
  }

  cursor.setDate(1);
  last.setDate(1);

  while (cursor.getTime() <= last.getTime()) {
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12, 0, 0, 0);
    const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 12, 0, 0, 0);
    const monthStartValue = formatDateInputValue(monthStart.getTime());
    const monthEndValue = formatDateInputValue(monthEnd.getTime());
    const start = Math.max(parseDateInputTimestamp(monthStartValue, false), datasetStart);
    const end = Math.min(parseDateInputTimestamp(monthEndValue, true), datasetEnd);

    bins.push({
      start,
      end,
      label: formatHeatmapBinLabel(start, end)
    });

    cursor.setMonth(cursor.getMonth() + 1, 1);
    cursor.setHours(12, 0, 0, 0);
  }

  return bins;
}

function createLocalDateFromValue(dateValue) {
  const timestamp = parseDateInputTimestamp(dateValue, false);
  if (timestamp === null) {
    return null;
  }

  const date = new Date(timestamp);
  date.setHours(12, 0, 0, 0);
  return date;
}

function getInclusiveDaySpan(startDateValue, endDateValue) {
  const start = parseDateInputTimestamp(startDateValue, false);
  const end = parseDateInputTimestamp(endDateValue, false);
  if (start === null || end === null) {
    return 0;
  }

  return Math.max(1, Math.round((end - start) / DAY_IN_MS) + 1);
}

function isRangeOverlap(start, end, selectedStart, selectedEnd) {
  const left = selectedStart === null ? Number.NEGATIVE_INFINITY : selectedStart;
  const right = selectedEnd === null ? Number.POSITIVE_INFINITY : selectedEnd;
  return end >= left && start <= right;
}

function formatHeatmapBinLabel(start, end) {
  if (isFullCalendarMonth(start, end)) {
    return MONTH_FORMATTER.format(new Date(start));
  }

  const startLabel = formatMaybeDate(formatDateInputValue(start));
  const endLabel = formatMaybeDate(formatDateInputValue(end));
  return startLabel === endLabel ? startLabel : `${startLabel} to ${endLabel}`;
}

function formatHeatmapHoverLabel(start, end) {
  const monthLabel = MONTH_FORMATTER.format(new Date(start));
  if (isFullCalendarMonth(start, end)) {
    return monthLabel;
  }

  return `${monthLabel} · ${formatHeatmapBinLabel(start, end)}`;
}

function isFullCalendarMonth(start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return false;
  }

  const startDate = new Date(start);
  const endDate = new Date(end);
  const fullMonthStart = new Date(startDate.getFullYear(), startDate.getMonth(), 1, 0, 0, 0, 0).getTime();
  const fullMonthEnd = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0, 23, 59, 59, 999).getTime();

  return (
    start === fullMonthStart &&
    end === fullMonthEnd &&
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth()
  );
}

function buildTypeFilterOption(label, checked, count, onChange) {
  const row = document.createElement("div");
  row.className = "type-filter-option";

  const labelNode = document.createElement("label");

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", onChange);

  const text = document.createElement("span");
  text.textContent = label;

  const countNode = document.createElement("span");
  countNode.className = "type-filter-count";
  countNode.textContent = shortNumber(count);

  labelNode.append(input, text);
  row.append(labelNode, countNode);
  return row;
}

function getEncounterTimelineModel(entries) {
  const rows = [];
  const encounterGroups = new Map();

  if (!(entries || []).some((entry) => entry.resourceType === "Encounter")) {
    return {
      rows: entries.map((entry) => ({ type: "item", entry })),
      visibleEncounterGroups: []
    };
  }

  entries.forEach((entry) => {
    if (entry.resourceType === "Encounter") {
      encounterGroups.set(entry.key, {
        encounter: entry,
        children: []
      });
    }
  });

  if (!encounterGroups.size) {
    return {
      rows: entries.map((entry) => ({ type: "item", entry })),
      visibleEncounterGroups: []
    };
  }

  entries.forEach((entry) => {
    if (entry.resourceType === "Encounter") {
      rows.push({
        type: "encounter",
        group: encounterGroups.get(entry.key)
      });
      return;
    }

    const encounterKey = entry.primaryEncounterKey;
    if (encounterKey && encounterGroups.has(encounterKey)) {
      encounterGroups.get(encounterKey).children.push(entry);
      return;
    }

    rows.push({ type: "item", entry });
  });

  return {
    rows,
    visibleEncounterGroups: [...encounterGroups.values()].filter((group) => group.children.length)
  };
}

function getVisibleEncounterGroupKeys() {
  const visibleEntries = sortEntries(getFilteredEntries(), state.sortOrder);
  return getEncounterTimelineModel(visibleEntries).visibleEncounterGroups.map((group) => group.encounter.key);
}

function renderEncounterGroupToggle(encounterGroups) {
  if (!encounterGroups.length) {
    dom.toggleEncounterGroupsButton.classList.add("hidden");
    return;
  }

  const encounterKeys = encounterGroups.map((group) => group.encounter.key);
  const allCollapsed = encounterKeys.every((key) => state.collapsedEncounterKeys.has(key));
  dom.toggleEncounterGroupsButton.textContent = allCollapsed ? "Expand encounters" : "Collapse encounters";
  dom.toggleEncounterGroupsButton.classList.remove("hidden");
}

function renderTimeline() {
  const visibleEntries = sortEntries(getFilteredEntries(), state.sortOrder);
  const encounterTimeline = getEncounterTimelineModel(visibleEntries);
  const dateDisplayContext = {
    dayLabel: "",
    timeLabel: "",
    lastWasAssociated: false
  };
  const selectedTypesCount = state.selectedTypes.size;
  const totalTypes = new Set(state.entries.map((entry) => entry.filterKey)).size;
  const totalResources = state.entries.length;
  const summaryParts = [];

  if (state.entries.length) {
    summaryParts.push(`${shortNumber(visibleEntries.length)} of ${shortNumber(totalResources)} resources`);
    summaryParts.push(`${shortNumber(selectedTypesCount)} of ${shortNumber(totalTypes)} filters`);
    if (state.ibdOnly) {
      summaryParts.push("IBD only");
    }
  }

  dom.timelineSummary.textContent = summaryParts.join(" · ");
  renderEncounterGroupToggle(encounterTimeline.visibleEncounterGroups);

  dom.timeline.innerHTML = "";

  if (!state.entries.length) {
    renderEncounterGroupToggle([]);
    dom.timeline.appendChild(buildEmptyState("No patient loaded."));
    return;
  }

  if (!visibleEntries.length) {
    renderEncounterGroupToggle([]);
    dom.timeline.appendChild(buildEmptyState("No matching resources."));
    return;
  }

  for (const row of encounterTimeline.rows) {
    if (row.type === "encounter" && row.group.children.length) {
      dom.timeline.appendChild(buildEncounterGroup(row.group, dateDisplayContext));
      continue;
    }

    if (row.type === "encounter") {
      dom.timeline.appendChild(
        buildTimelineItem(row.group.encounter, {
          dateDisplay: getTimelineDateDisplay(row.group.encounter, dateDisplayContext)
        })
      );
      continue;
    }

    dom.timeline.appendChild(
      buildTimelineItem(row.entry, {
        dateDisplay: getTimelineDateDisplay(row.entry, dateDisplayContext)
      })
    );
  }
}

function buildEncounterGroup(group, dateDisplayContext) {
  const wrapper = document.createElement("section");
  wrapper.className = "encounter-group";
  const isCollapsed = state.collapsedEncounterKeys.has(group.encounter.key);

  wrapper.appendChild(
    buildTimelineItem(group.encounter, {
      associatedCount: group.children.length,
      encounterCollapsed: isCollapsed,
      dateDisplay: getTimelineDateDisplay(group.encounter, dateDisplayContext),
      onToggleEncounterChildren: () => toggleEncounterChildren(group.encounter.key)
    })
  );

  if (!isCollapsed) {
    const children = document.createElement("div");
    children.className = "encounter-children";
    group.children.forEach((entry) => {
      children.appendChild(
        buildTimelineItem(entry, {
          isAssociated: true,
          dateDisplay: getTimelineDateDisplay(entry, dateDisplayContext, { isAssociated: true })
        })
      );
    });
    wrapper.appendChild(children);
  }

  return wrapper;
}

function getTimelineDateDisplay(entry, context, options = {}) {
  const isAssociated = !!options.isAssociated;
  const nextDayLabel = String(entry && entry.dateInfo && entry.dateInfo.dayLabel || "");
  const nextTimeLabel = String(entry && entry.dateInfo && entry.dateInfo.timeLabel || "");
  const resetForBoundary = !isAssociated && !!(context && context.lastWasAssociated);
  const display = {
    dayLabel: nextDayLabel && (resetForBoundary || nextDayLabel !== context.dayLabel) ? nextDayLabel : "",
    timeLabel: nextTimeLabel && (resetForBoundary || nextTimeLabel !== context.timeLabel) ? nextTimeLabel : ""
  };

  context.dayLabel = nextDayLabel;
  context.timeLabel = nextTimeLabel;
  context.lastWasAssociated = isAssociated;
  return display;
}

function toggleEncounterChildren(encounterKey) {
  if (state.collapsedEncounterKeys.has(encounterKey)) {
    state.collapsedEncounterKeys.delete(encounterKey);
  } else {
    state.collapsedEncounterKeys.add(encounterKey);
  }

  renderTimeline();
}

function buildTimelineItem(entry, options = {}) {
  const associatedCount = Number(options.associatedCount || 0);
  const encounterCollapsed = !!options.encounterCollapsed;
  const isAssociated = !!options.isAssociated;
  const dateDisplay = options.dateDisplay || entry.dateInfo;
  const wrapper = document.createElement("article");
  wrapper.className = `timeline-item${isAssociated ? " is-associated" : ""}`;
  wrapper.dataset.entryKey = entry.key;
  wrapper.style.setProperty("--type-bg", entry.typeTone.bg);
  wrapper.style.setProperty("--type-border", entry.typeTone.border);
  wrapper.style.setProperty("--type-text", entry.typeTone.text);
  wrapper.style.setProperty("--type-solid", entry.typeTone.solid);

  if (dateDisplay.dayLabel || dateDisplay.timeLabel) {
    const dateNode = document.createElement("div");
    dateNode.className = "timeline-date";
    const dateText = document.createElement("div");
    dateText.className = "timeline-date-text";
    if (dateDisplay.dayLabel) {
      dateText.appendChild(document.createTextNode(dateDisplay.dayLabel));
    }
    if (dateDisplay.timeLabel) {
      if (dateDisplay.dayLabel) {
        dateText.appendChild(document.createTextNode(" "));
      }
      dateText.appendChild(document.createTextNode(dateDisplay.timeLabel));
    }
    dateNode.appendChild(dateText);
    wrapper.appendChild(dateNode);
  }

  const card = document.createElement("div");
  card.className = "timeline-card";

  const header = document.createElement("div");
  header.className = "timeline-card-header";

  const title = document.createElement("h3");
  title.className = "timeline-card-title";
  title.textContent = entry.title;

  const typeNode = document.createElement("div");
  typeNode.className = "timeline-type";
  typeNode.textContent = entry.resourceType;

  header.append(title, typeNode);
  card.appendChild(header);

  if (entry.subtitle) {
    const subtitle = document.createElement("p");
    subtitle.className = "timeline-card-subtitle";
    subtitle.textContent = entry.subtitle;
    card.appendChild(subtitle);
  }

  if (entry.facts.length) {
    const factGrid = document.createElement("div");
    factGrid.className = "fact-grid";

    for (const fact of entry.facts) {
      const factNode = document.createElement("div");
      factNode.className = "fact";

      const label = document.createElement("span");
      label.className = "fact-label";
      label.textContent = fact.label;

      const value = document.createElement("span");
      value.className = "fact-value";
      value.textContent = fact.value;

      factNode.append(label, value);
      factGrid.appendChild(factNode);
    }

    card.appendChild(factGrid);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";

  if (associatedCount) {
    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "open-button encounter-toggle-button";
    toggleButton.textContent = `${encounterCollapsed ? "Show" : "Hide"} associated resources (${shortNumber(associatedCount)})`;
    toggleButton.addEventListener("click", () => options.onToggleEncounterChildren && options.onToggleEncounterChildren());
    actions.appendChild(toggleButton);
  }

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "open-button";
  openButton.textContent = "Open resource";
  openButton.addEventListener("click", () => openModalWithEntry(entry.key));

  actions.appendChild(openButton);
  card.appendChild(actions);

  wrapper.appendChild(card);
  return wrapper;
}

function handleHeatmapPointerDown(event) {
  if (event.button !== 0 || event.pointerType === "touch") {
    return;
  }

  const cell = getHeatmapCellFromPoint(event.clientX, event.clientY);
  if (!cell) {
    return;
  }

  heatmapDrag.pointerId = event.pointerId;
  heatmapDrag.anchorStart = String(cell.dataset.startDate || "");
  heatmapDrag.anchorEnd = String(cell.dataset.endDate || "");
  heatmapDrag.currentStart = String(cell.dataset.startDate || "");
  heatmapDrag.currentEnd = String(cell.dataset.endDate || "");
  heatmapDrag.active = true;
  document.body.classList.add("is-heatmap-dragging");
  applyHeatmapDragPreview();
  event.preventDefault();
}

function handleHeatmapPointerMove(event) {
  if (heatmapDrag.pointerId !== event.pointerId || !heatmapDrag.active) {
    return;
  }

  const cell = getHeatmapCellFromPoint(event.clientX, event.clientY);
  if (cell) {
    heatmapDrag.currentStart = String(cell.dataset.startDate || "");
    heatmapDrag.currentEnd = String(cell.dataset.endDate || "");
    applyHeatmapDragPreview();
  }

  event.preventDefault();
}

function handleHeatmapPointerUp(event) {
  if (heatmapDrag.pointerId !== event.pointerId) {
    return;
  }

  if (!heatmapDrag.active) {
    resetHeatmapDragState();
    return;
  }

  const cell = getHeatmapCellFromPoint(event.clientX, event.clientY);
  if (cell) {
    heatmapDrag.currentStart = String(cell.dataset.startDate || "");
    heatmapDrag.currentEnd = String(cell.dataset.endDate || "");
  }

  const range = getHeatmapDragRange();
  resetHeatmapDragState();
  if (!range) {
    renderDateFilter();
    return;
  }

  state.dateStart = range.start;
  state.dateEnd = range.end;
  renderFilterResults();
}

function cancelHeatmapPointerDrag(event) {
  if (heatmapDrag.pointerId !== event.pointerId) {
    return;
  }

  resetHeatmapDragState();
  renderDateFilter();
}

function resetHeatmapDragState() {
  heatmapDrag.pointerId = null;
  heatmapDrag.anchorStart = "";
  heatmapDrag.anchorEnd = "";
  heatmapDrag.currentStart = "";
  heatmapDrag.currentEnd = "";
  heatmapDrag.active = false;
  document.body.classList.remove("is-heatmap-dragging");
}

function applyHeatmapDragPreview() {
  const range = getHeatmapDragRange();
  const cells = dom.dateHeatmap.querySelectorAll(".heatmap-cell");

  cells.forEach((cell) => {
    const cellStart = String(cell.dataset.startDate || "");
    const cellEnd = String(cell.dataset.endDate || "");
    const isActive = !!range && !!cellStart && !!cellEnd && cellEnd >= range.start && cellStart <= range.end;
    cell.classList.toggle("is-active", isActive);
    cell.classList.toggle("is-outside", !!range && !isActive);
  });

  if (range) {
    dom.startDateInput.value = range.start;
    dom.endDateInput.value = range.end;
  }
}

function getHeatmapDragRange() {
  if (
    !heatmapDrag.active ||
    !heatmapDrag.anchorStart ||
    !heatmapDrag.anchorEnd ||
    !heatmapDrag.currentStart ||
    !heatmapDrag.currentEnd
  ) {
    return null;
  }

  return {
    start: heatmapDrag.anchorStart <= heatmapDrag.currentStart ? heatmapDrag.anchorStart : heatmapDrag.currentStart,
    end: heatmapDrag.anchorEnd >= heatmapDrag.currentEnd ? heatmapDrag.anchorEnd : heatmapDrag.currentEnd
  };
}

function getHeatmapCellFromPoint(clientX, clientY) {
  const target = document.elementFromPoint(clientX, clientY);
  if (!(target instanceof Element)) {
    return null;
  }

  const cell = target.closest(".heatmap-cell");
  if (!cell || !dom.dateHeatmap.contains(cell)) {
    return null;
  }

  return cell;
}

function buildEmptyState(title, message) {
  const wrapper = document.createElement("div");
  wrapper.className = "empty-state";
  const body = document.createElement("p");
  body.textContent = message ? `${title} ${message}` : title;
  wrapper.appendChild(body);
  return wrapper;
}

function getFilteredEntries(options = {}) {
  const ignoreDate = !!options.ignoreDate;
  const startTimestamp = ignoreDate ? null : parseDateInputTimestamp(state.dateStart, false);
  const endTimestamp = ignoreDate ? null : parseDateInputTimestamp(state.dateEnd, true);

  return state.entries.filter((entry) => {
    if (!state.selectedTypes.has(entry.filterKey)) {
      return false;
    }
    if (state.ibdOnly && !entry.isIbdRelated) {
      return false;
    }
    if (state.textFilter && !entry.searchBlob.includes(state.textFilter)) {
      return false;
    }
    if (!ignoreDate) {
      if (!Number.isFinite(entry.dateInfo.timestamp)) {
        return startTimestamp === null && endTimestamp === null;
      }
      if (startTimestamp !== null && entry.dateInfo.timestamp < startTimestamp) {
        return false;
      }
      if (endTimestamp !== null && entry.dateInfo.timestamp > endTimestamp) {
        return false;
      }
    }
    return true;
  });
}

function sortEntries(entries, order) {
  return [...entries].sort((left, right) => {
    const leftTimestamp = left.dateInfo.timestamp;
    const rightTimestamp = right.dateInfo.timestamp;

    if (leftTimestamp === null && rightTimestamp !== null) {
      return 1;
    }
    if (leftTimestamp !== null && rightTimestamp === null) {
      return -1;
    }
    if (leftTimestamp !== null && rightTimestamp !== null && leftTimestamp !== rightTimestamp) {
      return order === "desc" ? rightTimestamp - leftTimestamp : leftTimestamp - rightTimestamp;
    }

    return TYPE_COLLATOR.compare(left.title, right.title);
  });
}

function openModalWithEntry(entryKey) {
  if (!state.entriesByKey.has(entryKey)) {
    return;
  }

  const currentKey = state.modalStack[state.modalStack.length - 1];
  if (currentKey === entryKey) {
    showModal();
    return;
  }

  state.modalStack = [...state.modalStack, entryKey];
  const entry = state.entriesByKey.get(entryKey);
  state.activeTab = entry.attachments.length ? "attachment" : "tree";
  renderModal();
}

function modalBack() {
  if (state.modalStack.length <= 1) {
    return;
  }
  state.modalStack = state.modalStack.slice(0, -1);
  renderModal();
}

function closeModal() {
  state.modalStack = [];
  renderModal();
}

function isModalOpen() {
  return state.modalStack.length > 0;
}

function showModal() {
  dom.modalRoot.classList.remove("hidden");
  dom.modalRoot.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function hideModal() {
  dom.modalRoot.classList.add("hidden");
  dom.modalRoot.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function renderModal() {
  const entryKey = state.modalStack[state.modalStack.length - 1];
  const entry = entryKey ? state.entriesByKey.get(entryKey) : null;

  if (!entry) {
    hideModal();
    return;
  }

  showModal();

  dom.modalBackButton.hidden = state.modalStack.length <= 1;
  dom.modalTitle.textContent = entry.title;
  dom.modalResourceId.textContent = cleanText(entry.resource.id) || entry.key;

  const subtitleParts = [entry.resourceType, entry.dateInfo.fullLabel];
  if (entry.subtitle) {
    subtitleParts.push(entry.subtitle);
  }
  dom.modalSubtitle.textContent = subtitleParts.filter(Boolean).join(" · ");

  renderModalTabs(entry);
  renderTreePanel(entry);
  renderAttachmentPanel(entry);
  renderJsonPanel(entry);
  updateModalPanels();
}

function renderModalTabs(entry) {
  const tabs = [
    { id: "tree", label: "Structured" },
    { id: "json", label: "Raw JSON" }
  ];

  if (entry.attachments.length) {
    tabs.splice(1, 0, { id: "attachment", label: "Attachment" });
  }

  if (!tabs.some((tab) => tab.id === state.activeTab)) {
    state.activeTab = tabs[0].id;
  }

  dom.modalTabs.innerHTML = "";
  for (const tab of tabs) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `record-modal-tab${state.activeTab === tab.id ? " active" : ""}`;
    button.textContent = tab.label;
    button.addEventListener("click", () => {
      state.activeTab = tab.id;
      updateModalPanels();
    });
    dom.modalTabs.appendChild(button);
  }
}

function updateModalPanels() {
  dom.modalTreePanel.classList.toggle("hidden", state.activeTab !== "tree");
  dom.modalAttachmentPanel.classList.toggle("hidden", state.activeTab !== "attachment");
  dom.modalJsonPanel.classList.toggle("hidden", state.activeTab !== "json");
}

function renderTreePanel(entry) {
  dom.modalTreePanel.innerHTML = "";

  const treeSection = document.createElement("section");
  treeSection.className = "record-tree";
  const nodes = [...entry.treeRoot.children.values()].sort(compareTreeNodes);

  if (!nodes.length) {
    treeSection.appendChild(buildEmptyState("No structured elements."));
  } else {
    nodes.forEach((node) => treeSection.appendChild(renderTreeNode(node, 0)));
  }

  dom.modalTreePanel.appendChild(treeSection);
}

function renderAttachmentPanel(entry) {
  dom.modalAttachmentPanel.innerHTML = "";

  if (!entry.attachments.length) {
    dom.modalAttachmentPanel.appendChild(buildEmptyState("No attachment text", "This resource does not expose note or attachment content."));
    return;
  }

  const wrapper = document.createElement("div");
  wrapper.className = "note-document";

  entry.attachments.forEach((attachment, index) => {
    const card = document.createElement("article");
    card.className = "note-attachment";

    const header = document.createElement("div");
    header.className = "note-attachment-header";

    const title = document.createElement("h3");
    title.className = "note-attachment-title";
    title.textContent = attachment.title;

    const meta = document.createElement("span");
    meta.className = "note-attachment-meta";
    meta.textContent = `${attachment.contentType} · ${shortNumber(attachment.text.length)} chars`;

    header.append(title, meta);
    card.appendChild(header);

    const content = document.createElement("div");
    content.className = "note-blocks";
    renderFormattedAttachmentText(content, attachment.text, index);

    card.appendChild(content);
    wrapper.appendChild(card);
  });

  dom.modalAttachmentPanel.appendChild(wrapper);
}

function renderJsonPanel(entry) {
  dom.modalJsonPanel.innerHTML = "";
  const pre = document.createElement("pre");
  pre.className = "record-modal-json";
  pre.textContent = entry.jsonText;
  dom.modalJsonPanel.appendChild(pre);
}

function renderTreeNode(node, depth) {
  const children = [...node.children.values()].sort(compareTreeNodes);
  if (!children.length) {
    const wrapper = document.createElement("div");
    renderTreeLeafRows(wrapper, node.label, node.values);
    return wrapper;
  }

  const details = document.createElement("details");
  details.open = depth < 1;

  const summary = document.createElement("summary");
  summary.textContent = displayTreeLabel(node.label);
  details.appendChild(summary);

  if (node.values.length) {
    renderTreeLeafRows(details, "value", node.values);
  }

  children.forEach((child) => {
    details.appendChild(renderTreeNode(child, depth + 1));
  });

  return details;
}

function renderTreeLeafRows(parent, label, values) {
  uniqueStrings(values || []).forEach((value) => {
    const text = String(value || "");
    const row = document.createElement("div");
    row.className = "tree-leaf";

    const keyNode = document.createElement("span");
    keyNode.className = "tree-key";
    keyNode.textContent = `${displayTreeLabel(label)}:`;

    const refKey = isReferenceLike(text) ? resolveReferenceKey(text, state.referenceIndex) : "";
    if (refKey) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tree-ref";
      button.textContent = text;
      button.addEventListener("click", () => openModalWithEntry(refKey));
      row.append(keyNode, button);
    } else {
      const valueNode = document.createElement("span");
      valueNode.className = "tree-value";
      valueNode.textContent = text;
      row.append(keyNode, valueNode);
    }

    parent.appendChild(row);
  });
}

function renderFormattedAttachmentText(container, text) {
  const blocks = normalizeAttachmentText(text)
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (!blocks.length) {
    const paragraph = document.createElement("p");
    paragraph.textContent = "No attachment text extracted.";
    container.appendChild(paragraph);
    return;
  }

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      continue;
    }

    const heading = parseHeading(lines[0]);
    if (heading) {
      const headingNode = document.createElement(heading.level === 1 ? "h3" : "h4");
      headingNode.textContent = heading.text;
      container.appendChild(headingNode);

      const remaining = lines.slice(1);
      if (remaining.length) {
        appendParagraphOrList(container, remaining);
      }
      continue;
    }

    appendParagraphOrList(container, lines);
  }
}

function appendParagraphOrList(container, lines) {
  const isList = lines.every((line) => /^[-*]\s+/.test(line));
  if (isList) {
    const list = document.createElement("ul");
    lines.forEach((line) => {
      const item = document.createElement("li");
      item.textContent = line.replace(/^[-*]\s+/, "");
      list.appendChild(item);
    });
    container.appendChild(list);
    return;
  }

  const paragraph = document.createElement("p");
  lines.forEach((line, index) => {
    if (index > 0) {
      paragraph.appendChild(document.createElement("br"));
    }
    paragraph.appendChild(document.createTextNode(line));
  });
  container.appendChild(paragraph);
}

function parseHeading(line) {
  const match = String(line || "").match(/^(#{1,4})\s+(.+)$/);
  if (!match) {
    return null;
  }
  return {
    level: match[1].length,
    text: match[2].trim()
  };
}

function resolveReferenceKey(reference, referenceIndex) {
  const text = cleanText(reference);
  if (!text || text.startsWith("#")) {
    return "";
  }

  if (referenceIndex.has(text)) {
    return referenceIndex.get(text);
  }

  const withoutHistory = text.replace(/\/_history\/[^/]+$/, "");
  if (referenceIndex.has(withoutHistory)) {
    return referenceIndex.get(withoutHistory);
  }

  if (text.startsWith("urn:uuid:")) {
    const id = text.slice("urn:uuid:".length);
    if (referenceIndex.has(id)) {
      return referenceIndex.get(id);
    }
  }

  const parsed = parseReferenceParts(text);
  if (parsed.type && parsed.id) {
    const key = `${parsed.type}/${parsed.id}`;
    if (referenceIndex.has(key)) {
      return referenceIndex.get(key);
    }
  }

  return "";
}

function isReferenceLike(value) {
  const text = cleanText(value);
  if (!text) {
    return false;
  }
  return /^urn:uuid:/i.test(text) || /^[A-Za-z][A-Za-z0-9]+\//.test(text) || /\?identifier=/.test(text);
}

function parseReferenceParts(reference) {
  const text = cleanText(reference).split("?")[0].split("#")[0];
  const match = text.match(/^([A-Za-z][A-Za-z0-9]+)\/([^/]+)$/);
  if (!match) {
    return { type: "", id: "" };
  }
  return {
    type: match[1],
    id: match[2]
  };
}

function resolveReferenceResource(reference, resourceMap, referenceIndex) {
  const entryKey = resolveReferenceKey(reference, referenceIndex);
  return entryKey ? resourceMap.get(entryKey) || null : null;
}

function getCodeableConceptText(value) {
  if (Array.isArray(value)) {
    return joinValues(value.map((item) => getCodeableConceptText(item)));
  }
  if (!value || typeof value !== "object") {
    return cleanText(value);
  }
  return (
    cleanText(value.text) ||
    joinValues(toArray(value.coding).map((coding) => getCodingText(coding)))
  );
}

function getCodingText(coding) {
  if (!coding || typeof coding !== "object") {
    return cleanText(coding);
  }
  return cleanText(coding.display || coding.code || coding.system);
}

function getHumanNameText(value) {
  const names = toArray(value);
  if (!names.length) {
    return "";
  }

  const name = names[0];
  const given = toArray(name.given).map(cleanText).filter(Boolean).join(" ");
  const family = cleanText(name.family);
  return cleanText([given, family].filter(Boolean).join(" ")) || cleanText(name.text);
}

function getAddressText(address) {
  if (!address || typeof address !== "object") {
    return "";
  }
  return joinValues([
    joinValues(toArray(address.line)),
    cleanText(address.city),
    cleanText(address.state),
    cleanText(address.postalCode),
    cleanText(address.country)
  ]);
}

function getTelecomText(telecom) {
  return joinValues(
    toArray(telecom).map((item) => {
      const system = cleanText(item && item.system);
      const value = cleanText(item && item.value);
      return cleanText([system, value].filter(Boolean).join(": "));
    })
  );
}

function getReferenceText(value, resourceMap, referenceIndex) {
  if (Array.isArray(value)) {
    return joinValues(value.map((item) => getReferenceText(item, resourceMap, referenceIndex)));
  }

  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    const resolved = resolveReferenceResource(value, resourceMap, referenceIndex);
    return resolved ? buildResourceTitle(resolved, resourceMap, referenceIndex) : value;
  }

  if (typeof value === "object") {
    const display = cleanText(value.display);
    if (display) {
      return display;
    }
    if (value.reference) {
      return getReferenceText(value.reference, resourceMap, referenceIndex);
    }
  }

  return "";
}

function getMedicationText(resource, resourceMap, referenceIndex) {
  return (
    getCodeableConceptText(resource.medicationCodeableConcept) ||
    getReferenceText(resource.medicationReference, resourceMap, referenceIndex)
  );
}

function getObservationValueText(resource) {
  return (
    getQuantityText(resource.valueQuantity) ||
    getCodeableConceptText(resource.valueCodeableConcept) ||
    cleanText(resource.valueString) ||
    cleanText(resource.valueInteger) ||
    cleanText(resource.valueBoolean) ||
    cleanText(resource.valueDateTime) ||
    cleanText(resource.valueDate) ||
    getRatioText(resource.valueRatio)
  );
}

function getObservationComponentSummary(resource) {
  const components = toArray(resource.component)
    .map((component) => {
      const label = getCodeableConceptText(component.code);
      const value =
        getQuantityText(component.valueQuantity) ||
        getCodeableConceptText(component.valueCodeableConcept) ||
        cleanText(component.valueString);
      return joinValues([label, value], ": ");
    })
    .filter(Boolean);
  return joinValues(components.slice(0, 3), " | ");
}

function getDosageText(resource) {
  const first = toArray(resource.dosageInstruction)[0];
  if (!first) {
    return "";
  }

  return joinValues([
    cleanText(first.text),
    getQuantityText(first.doseAndRate && toArray(first.doseAndRate)[0] && toArray(first.doseAndRate)[0].doseQuantity),
    getCodeableConceptText(first.route),
    cleanText(first.timing && first.timing.code && first.timing.code.text)
  ]);
}

function getQuantityText(quantity) {
  if (!quantity || typeof quantity !== "object") {
    return "";
  }
  const value = quantity.value === 0 ? "0" : cleanText(quantity.value);
  const unit = cleanText(quantity.unit || quantity.code);
  return cleanText([value, unit].filter(Boolean).join(" "));
}

function getRatioText(ratio) {
  if (!ratio || typeof ratio !== "object") {
    return "";
  }
  const numerator = getQuantityText(ratio.numerator);
  const denominator = getQuantityText(ratio.denominator);
  if (!numerator && !denominator) {
    return "";
  }
  if (numerator && denominator) {
    return `${numerator} / ${denominator}`;
  }
  return numerator || denominator;
}

function getMoneyText(money) {
  if (!money || typeof money !== "object") {
    return "";
  }
  const value = money.value === 0 ? "0" : cleanText(money.value);
  const currency = cleanText(money.currency);
  if (!value) {
    return "";
  }
  return currency ? `${currency} ${value}` : value;
}

function getIdentifierValue(identifiers, preferredCode) {
  const list = toArray(identifiers);
  if (!list.length) {
    return "";
  }

  const preferred = preferredCode
    ? list.find((identifier) =>
        toArray(identifier && identifier.type && identifier.type.coding).some(
          (coding) => cleanText(coding && coding.code) === preferredCode
        )
      )
    : null;

  const selected = preferred || list[0];
  return cleanText(selected && selected.value);
}

function getQualificationSummary(resource) {
  return joinValues(
    toArray(resource.qualification).map((qualification) => getCodeableConceptText(qualification && qualification.code))
  );
}

function getAllergyReactionSummary(resource) {
  return joinValues(
    toArray(resource.reaction).map((reaction) =>
      joinValues([
        getCodeableConceptText(reaction.manifestation),
        getCodeableConceptText(reaction.severity)
      ])
    )
  );
}

function getCarePlanActivitySummary(resource) {
  return joinValues(
    toArray(resource.activity)
      .map((activity) =>
        getCodeableConceptText(activity && activity.detail && activity.detail.code) ||
        cleanText(activity && activity.detail && activity.detail.description)
      )
      .slice(0, 3)
  );
}

function getGoalTargetSummary(resource) {
  return joinValues(
    toArray(resource.target).map((target) =>
      joinValues([
        getCodeableConceptText(target.measure),
        getQuantityText(target.detailQuantity),
        cleanText(target.detailString),
        formatMaybeDate(target.dueDate)
      ])
    )
  );
}

function buildTreeLeafEntries(resource) {
  const out = [];
  walkTreeValue(resource, [], out);
  return out;
}

function walkTreeValue(value, segments, out) {
  if (Array.isArray(value)) {
    if (!value.length && !shouldSkipTreePath(segments)) {
      out.push({
        path: joinTreePath(segments),
        segments: [...segments],
        value: "[]"
      });
      return;
    }

    value.forEach((item, index) => {
      walkTreeValue(item, [...segments, `[${index}]`], out);
    });
    return;
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([key]) => !shouldSkipTreePath([...segments, key]));
    if (!entries.length && segments.length && !shouldSkipTreePath(segments)) {
      out.push({
        path: joinTreePath(segments),
        segments: [...segments],
        value: "{}"
      });
      return;
    }

    entries.forEach(([key, child]) => {
      walkTreeValue(child, [...segments, key], out);
    });
    return;
  }

  if (!segments.length || shouldSkipTreePath(segments)) {
    return;
  }

  out.push({
    path: joinTreePath(segments),
    segments: [...segments],
    value: formatTreeValue(value)
  });
}

function shouldSkipTreePath(segments) {
  const path = joinTreePath(segments);
  if (!path) {
    return false;
  }
  return (
    path === "resourceType" ||
    path === "id" ||
    path.endsWith(".data") ||
    path === "text.div" ||
    path.endsWith(".text.div")
  );
}

function formatTreeValue(value) {
  if (value === null) {
    return "null";
  }
  if (value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return safeStringify(value);
}

function parseBracketLabel(value) {
  const text = String(value || "").trim();
  const match = text.match(/^\[(.+)\]$/);
  if (!match) {
    return null;
  }

  const label = String(match[1] || "").trim();
  if (!label) {
    return null;
  }

  return {
    label,
    isNumeric: /^\d+$/.test(label)
  };
}

function displayTreeLabel(label) {
  const raw = String(label || "");
  const parsed = parseBracketLabel(raw);
  if (!parsed || parsed.isNumeric) {
    return raw;
  }
  return parsed.label;
}

function normalizeTreeLabel(value) {
  if (value === null || value === undefined || typeof value === "object") {
    return "";
  }

  const text = String(value).replace(/\s+/g, " ").trim();
  if (!text) {
    return "";
  }

  return text.length <= 56 ? text : `${text.slice(0, 53)}...`;
}

function joinTreePath(segments) {
  return (segments || []).reduce((path, segment) => appendTreePath(path, segment), "");
}

function appendTreePath(prefix, segment) {
  const part = String(segment || "");
  if (!prefix) {
    return part;
  }
  if (part.startsWith("[")) {
    return `${prefix}${part}`;
  }
  return `${prefix}.${part}`;
}

function buildPathTree(entries) {
  const root = {
    label: "",
    path: "",
    children: new Map(),
    values: []
  };

  (entries || []).forEach((entry) => {
    let current = root;
    (entry.segments || []).forEach((segment) => {
      const key = String(segment || "");
      if (!key) {
        return;
      }

      if (!current.children.has(key)) {
        current.children.set(key, {
          label: key,
          path: current.path ? appendTreePath(current.path, key) : key,
          children: new Map(),
          values: []
        });
      }

      current = current.children.get(key);
    });

    current.values.push(entry.value);
  });

  return root;
}

function joinLabels(parent, child) {
  const left = String(parent || "");
  const right = String(child || "");
  if (!left) {
    return right;
  }
  if (!right) {
    return left;
  }
  if (right.startsWith("[")) {
    return `${left}${right}`;
  }

  const bracketParent = parseBracketLabel(left);
  if (bracketParent) {
    return `${right} (${bracketParent.label})`;
  }

  return `${left}.${right}`;
}

function promoteLabelFromChildValue(node) {
  const label = String(node && node.label ? node.label : "");
  if (!label || label.startsWith("[")) {
    return;
  }

  for (const key of ["text", "display"]) {
    const child = node.children.get(key);
    if (!child || child.children.size > 0 || child.values.length !== 1) {
      continue;
    }

    const value = normalizeTreeLabel(child.values[0]);
    if (!value) {
      continue;
    }

    if (!label.toLowerCase().includes(`(${value.toLowerCase()})`)) {
      node.label = `${label} (${value})`;
    }

    if (node.children.size <= 1) {
      node.children.delete(key);
    }
    return;
  }
}

function compressNode(node) {
  node.children = new Map(
    [...(node.children || new Map()).entries()].map(([key, child]) => [key, compressNode(child)])
  );

  while (node.values.length === 0 && node.children.size === 1) {
    const onlyChild = [...node.children.values()][0];
    node.label = joinLabels(node.label, onlyChild.label);
    node.path = onlyChild.path;
    node.values = onlyChild.values;
    node.children = onlyChild.children;
  }

  promoteLabelFromChildValue(node);
  return node;
}

function compressTree(root) {
  root.children = new Map(
    [...root.children.entries()].map(([key, child]) => [key, compressNode(child)])
  );
  return root;
}

function compareTreeNodes(left, right) {
  return TREE_LABEL_COLLATOR.compare(
    displayTreeLabel(left && left.label ? left.label : ""),
    displayTreeLabel(right && right.label ? right.label : "")
  );
}

function normalizeAttachmentText(value) {
  const source = String(value || "")
    .replace(/\r\n?/g, "\n")
    .trim();

  if (!source) {
    return "";
  }

  let text = source
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n");

  const newlineCount = (text.match(/\n/g) || []).length;
  const hasVeryLongLine = text.split("\n").some((line) => line.length > 220);
  if (newlineCount < 2 || hasVeryLongLine) {
    text = text
      .replace(/\s+\|\s+/g, "\n")
      .replace(/([.!?])\s+(?=[A-Z0-9(])/g, "$1\n")
      .replace(/;\s+(?=[A-Z0-9(])/g, ";\n")
      .replace(/:\s+(?=[A-Z][a-z]+\s+[A-Z]|[A-Z][a-z]+:)/g, ":\n");
  }

  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function decodeBase64Utf8(data) {
  try {
    const binary = window.atob(String(data || ""));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch (_error) {
    return "";
  }
}

function safeStringify(value) {
  try {
    return JSON.stringify(value);
  } catch (_error) {
    return "";
  }
}

function collectSearchableStrings(value, path = "", out = []) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectSearchableStrings(item, `${path}[${index}]`, out));
    return out;
  }

  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, child]) => {
      if (key === "data") {
        return;
      }
      if (key === "div") {
        const narrative = stripHtml(child);
        if (narrative) {
          out.push(narrative);
        }
        return;
      }
      collectSearchableStrings(child, key, out);
    });
    return out;
  }

  const text = cleanText(value);
  if (text) {
    out.push(text);
  }
  return out;
}

function stripHtml(value) {
  const html = String(value || "");
  if (!html) {
    return "";
  }
  const node = document.createElement("div");
  node.innerHTML = html;
  return cleanText(node.textContent || node.innerText || "");
}

function addFact(facts, label, value) {
  const text = cleanText(value);
  if (!text) {
    return;
  }
  facts.push({ label, value: text });
}

function dedupeFacts(facts) {
  const out = [];
  const seen = new Set();
  for (const fact of facts) {
    const key = `${fact.label}::${fact.value}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(fact);
  }
  return out;
}

function firstValidDate(values) {
  for (const value of values) {
    const text = cleanText(value);
    if (!text) {
      continue;
    }
    const date = parseDateValue(text);
    if (date && Number.isFinite(date.getTime())) {
      return text;
    }
  }
  return "";
}

function firstReferenceValue(values) {
  for (const value of values) {
    if (!value) {
      continue;
    }
    if (typeof value === "string") {
      return value;
    }
    if (typeof value === "object" && value.reference) {
      return value.reference;
    }
  }
  return "";
}

function formatMaybeDate(value) {
  const text = cleanText(value);
  if (!text) {
    return "";
  }
  const date = parseDateValue(text);
  if (!date || !Number.isFinite(date.getTime())) {
    return text;
  }
  return hasExplicitTime(text) ? DATE_TIME_FORMATTER.format(date) : DATE_FORMATTER.format(date);
}

function parseDateValue(value) {
  const text = cleanText(value);
  if (!text) {
    return null;
  }

  const dateOnlyMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    return new Date(
      Number(dateOnlyMatch[1]),
      Number(dateOnlyMatch[2]) - 1,
      Number(dateOnlyMatch[3]),
      12,
      0,
      0,
      0
    );
  }

  const parsed = new Date(text);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function hasExplicitTime(value) {
  return /T\d{2}:\d{2}/.test(String(value || ""));
}

function firstMeaningfulLine(text, options = {}) {
  const skipStandaloneDate = !!options.skipStandaloneDate;

  return String(text || "")
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find((line) => {
      if (!line) {
        return false;
      }
      if (skipStandaloneDate && isStandaloneDateText(line)) {
        return false;
      }
      return true;
    }) || "";
}

function isStandaloneDateText(value) {
  const text = cleanText(value);
  if (!text) {
    return false;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return true;
  }

  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(text)) {
    return true;
  }

  if (/^[A-Z][a-z]{2,8}\s+\d{1,2},\s+\d{4}$/.test(text)) {
    return true;
  }

  return false;
}

function truncateText(value, maxLength) {
  const text = cleanText(value);
  if (!text || text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 3)).trim()}...`;
}

function setStatus(message) {
  dom.timelineSummary.textContent = message;
}

function prettifySlug(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function cleanText(value) {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).replace(/\s+/g, " ").trim();
}

function joinValues(values, separator = ", ") {
  return toArray(values)
    .map((value) => cleanText(value))
    .filter(Boolean)
    .filter((value, index, list) => list.indexOf(value) === index)
    .join(separator);
}

function pushUnique(list, value) {
  const text = cleanText(value);
  if (!text || list.includes(text)) {
    return;
  }
  list.push(text);
}

function toArray(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function uniqueStrings(values) {
  return [...new Set((values || []).map((value) => String(value || "")).filter(Boolean))];
}

function getResourceTypeTone(resourceType) {
  const palette = [
    { solid: "#2563eb", bg: "#eff6ff", border: "#bfdbfe", text: "#1d4ed8" },
    { solid: "#059669", bg: "#ecfdf5", border: "#a7f3d0", text: "#047857" },
    { solid: "#dc2626", bg: "#fef2f2", border: "#fecaca", text: "#b91c1c" },
    { solid: "#7c3aed", bg: "#f5f3ff", border: "#ddd6fe", text: "#6d28d9" },
    { solid: "#ea580c", bg: "#fff7ed", border: "#fed7aa", text: "#c2410c" },
    { solid: "#0891b2", bg: "#ecfeff", border: "#a5f3fc", text: "#0e7490" },
    { solid: "#4f46e5", bg: "#eef2ff", border: "#c7d2fe", text: "#4338ca" },
    { solid: "#16a34a", bg: "#f0fdf4", border: "#bbf7d0", text: "#15803d" },
    { solid: "#ca8a04", bg: "#fefce8", border: "#fde68a", text: "#a16207" },
    { solid: "#db2777", bg: "#fdf2f8", border: "#fbcfe8", text: "#be185d" }
  ];

  const index = Math.abs(hashString(resourceType)) % palette.length;
  return palette[index];
}

function hashString(value) {
  let hash = 0;
  for (const character of String(value || "")) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return hash;
}

function shortNumber(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}
