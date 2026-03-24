# Example Patients

This directory contains a checked-in sample cohort derived from Synthea output:

- `bundles/`: one FHIR `Bundle` JSON file per patient
- `ndjson/`: the same patient data rendered as one FHIR resource per line
- `manifest.tsv`: phenotype, surgery status, note count, source bundle name, and output filenames

Regenerate the example set with:

```bash
./scripts/build_examples /path/to/synthea
```

The script reads `/path/to/synthea/output/fhir/*.json` and writes a balanced
12-patient sample cohort here. By default it removes the synthetic helper note
resources and duplicate note `DiagnosticReport` resources before writing the
checked-in examples; pass `--skip-postprocess` to keep raw bundle exports.
