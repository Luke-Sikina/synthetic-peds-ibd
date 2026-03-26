# Pediatric IBD Data Generator Module for Synthea

This repository packages a pediatric inflammatory bowel disease module
for Synthea, along with the Synthea patch assets and example output
needed to get started quickly.

> **Work in progress.** The module produces structurally valid FHIR
> output but does not yet generate clinically realistic patients.
> Disease trajectories, medication timing, lab progressions, and note
> content are all areas that need further refinement. Review of the
> module — particularly the [flow briefing](docs/pediatric_ibd_flow_briefing.md)
> and the [example patients](examples/) — and suggestions on how to
> improve realism are very welcome. As you identify areas for
> improvement, please open a GitHub issue or submit a pull request.

## Start Here

- [Flow briefing](docs/pediatric_ibd_flow_briefing.md): the full walkthrough of the modeled disease course, branching logic, medications, procedures, and note behavior.
- [Examples](examples/): a checked-in 12-patient sample cohort in both FHIR bundle JSON and per-resource NDJSON form.
- [Example manifest](examples/manifest.tsv): phenotype, surgery status, note count, and source file mapping for the checked-in cohort.

## Repository Contents

- [`modules/pediatric_ibd_complex.json`](modules/pediatric_ibd_complex.json): top-level module.
- [`modules/pediatric_ibd/`](modules/pediatric_ibd/): helper submodules and note-context bundles.
- [`synthea_patch/`](synthea_patch/): reusable Synthea patch assets copied into a Synthea checkout by `./scripts/patch_synthea`.
- [`scripts/`](scripts/): helper automation for patching Synthea, post-processing bundle output, and building checked-in examples.
- [`scripts/patch_synthea`](scripts/patch_synthea): installs the patched note template, the Flexporter note-type mapping, and the launcher into a Synthea checkout.
- [`scripts/postprocess_fhir_exports`](scripts/postprocess_fhir_exports): removes synthetic helper note resources and duplicate note `DiagnosticReport` resources from per-patient FHIR bundle exports.
- [`scripts/build_examples`](scripts/build_examples): converts Synthea FHIR bundle output into the checked-in 12-patient example set.

`./scripts/patch_synthea /path/to/synthea` installs the pediatric IBD note template,
the note-type mapping, and the patched `run_synthea` launcher from
`synthea_patch/`.

## Checked-In Examples

The sample cohort under [examples/](examples/) includes:

- [examples/bundles/](examples/bundles/): one patient `Bundle` JSON file per patient.
- [examples/ndjson/](examples/ndjson/): the same patients rendered as one FHIR resource per line.
- [examples/README.md](examples/README.md): the regeneration workflow.

`./scripts/build_examples` post-processes bundles by default and aims for a
balanced example set:

- 2 Crohn patients without surgery
- 2 Crohn patients with surgery
- 2 UC patients without surgery
- 2 UC patients with surgery
- 2 IBD-U patients without surgery
- 2 IBD-U patients with surgery

If a category is undersupplied, the script fills the remaining slots from the
richest available pediatric IBD bundles by note count.

## Timeline Viewer

A static single-page NDJSON viewer is available at
[viewer/index.html](viewer/index.html). It loads one patient at a
time, renders a clinician-focused vertical timeline, supports text and
resource-type filtering, and opens each resource in a popup.

To use the built-in sample picker, serve the repo over HTTP from the repository
root so the viewer can fetch [examples/manifest.tsv](examples/manifest.tsv) and
[examples/ndjson/](examples/ndjson/):

```bash
cd /path/to/synthetic-peds-ibd
python3 -m http.server
```

Then open `http://127.0.0.1:8000/viewer/`.

## Prerequisites

- **Java JDK 11+** — required by Synthea's Gradle build.
- **`jq`** — required by `./scripts/postprocess_fhir_exports` and `./scripts/build_examples`.

## Running The Module

Clone Synthea and set your paths:

```bash
git clone https://github.com/synthetichealth/synthea.git
export MODULE_REPO=/path/to/synthetic-peds-ibd
export SYNTHEA_REPO=/path/to/synthea
```

Patch the checkout:

```bash
cd "$MODULE_REPO"
./scripts/patch_synthea "$SYNTHEA_REPO"
```

Generate pediatric IBD patients (the first run compiles Synthea
automatically and takes a little longer):

```bash
cd "$SYNTHEA_REPO"
./run_synthea \
  -d "$MODULE_REPO/modules" \
  -m "pediatric_ibd_complex*" \
  -a 12-17 \
  -p 50 \
  --generate.thread_pool_size=1 \
  --exporter.fhir.export=true \
  --exporter.clinical_note.export=true
```

The `-d` flag adds the pediatric IBD module directory to Synthea's
module pool alongside its built-in disease models — it does not replace
them. The `-m` flag then filters which modules from that combined pool
are active. The example above uses `-m "pediatric_ibd_complex*"` to run
only the IBD module (plus core modules like Lifecycle that always load).

To run additional built-in Synthea modules alongside IBD, separate the
wildcard patterns with `:` (`;` on Windows):

```bash
# IBD + metabolic syndrome (includes diabetes progression)
./run_synthea \
  -d "$MODULE_REPO/modules" \
  -m "pediatric_ibd_complex*:metabolic_syndrome*" \
  -a 12-17 \
  -p 50 \
  --generate.thread_pool_size=1 \
  --exporter.fhir.export=true \
  --exporter.clinical_note.export=true
```

To run every built-in disease model plus pediatric IBD, omit `-m`
entirely.

> **Sandbox / offline environments:** If Gradle's socket-based daemon
> locking is unavailable at runtime, pre-compile with
> `cd "$SYNTHEA_REPO" && ./gradlew classes` so `run_synthea` can launch
> via the classpath without invoking Gradle. Avoid `./gradlew build` —
> its shadow JAR is incompatible with the Flexporter's Truffle runtime.

Optionally post-process the per-patient FHIR bundles to remove the synthetic
helper `DiagnosticReport` and `Observation` resources used to support note
rendering, along with duplicate note `DiagnosticReport` resources that mirror
the same narrative as `DocumentReference`, while keeping the
`DocumentReference` notes and the rest of the structured chart:

```bash
cd "$MODULE_REPO"
./scripts/postprocess_fhir_exports "$SYNTHEA_REPO/output"
```

That writes filtered bundle copies to `"$SYNTHEA_REPO/output/fhir_ehr_like"` by
default. You can also pass `"$SYNTHEA_REPO/output/fhir"` directly, or provide an
explicit second argument for a custom output directory.

Build a checked-in sample set from the generated bundle output:

```bash
cd "$MODULE_REPO"
./scripts/build_examples "$SYNTHEA_REPO"
```

To keep the raw exported bundles unchanged in `examples/`, pass
`--skip-postprocess`.

- The module intentionally preserves partial note-derived signal across charts,
  so not every patient has every phenotype, timeline, or response detail in
  every note.
- Local scratch data, build caches, archived reference material, and the
  embedded Synthea checkout live under `_workspace/`, which is git-ignored.
