//! Adapter for `HRT-Recorder` (`PKSharedCatalog`) decrypted JSON exports,
//! performing exact active-equivalent mg -> raw ester mg reverse conversion via `MOLECULAR_WEIGHTS`.

use crate::adapters::common::{
    active_equivalent_to_raw_ester_mg, normalize_estradiol_to_pg_ml, parse_assay, parse_route,
    parse_vehicle, EcosystemFormat, ImportedDataset, PartialPatientProfile,
};
use crate::adapters::json::parse_json;
use crate::{CompoundId, DoseEvent, LabObservation};

pub fn import_hrt_recorder_json(json_str: &str) -> Result<ImportedDataset, String> {
    let root = parse_json(json_str)?;
    let mut warnings = Vec::new();
    let profile = root
        .get("profile")
        .and_then(|p| p.get_f64("bodyWeightKg"))
        .or_else(|| root.get_f64("bodyWeightKg"))
        .map(|w| PartialPatientProfile {
            body_weight_kg: Some(w),
            ..Default::default()
        });

    let mut events = Vec::new();
    let entries = root
        .get("doses")
        .or_else(|| root.get("events"))
        .and_then(|v| v.as_array());
    if let Some(arr) = entries {
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("hrtr_ev_{i}"));
            let time_hours = item
                .get_f64("timeHours")
                .or_else(|| item.get_f64("timeH"))
                .unwrap_or(0.0);
            let compound_str = item
                .get_str("compound")
                .or_else(|| item.get_str("ester"))
                .unwrap_or("E2");
            let compound = match CompoundId::parse_str(compound_str) {
                Some(c) => c,
                None => {
                    warnings.push(format!(
                        "Unknown HRT-Recorder compound '{compound_str}' skipped"
                    ));
                    continue;
                }
            };
            let route = item
                .get_str("route")
                .map(parse_route)
                .unwrap_or(crate::AdministrationRoute::InjectionIm);

            let dose_mg = if let Some(active_mg) = item.get_f64("activeEquivalentMg") {
                active_equivalent_to_raw_ester_mg(active_mg, compound)
            } else if item.get_str("doseKind") == Some("active_equivalent_mg") {
                let active_mg = item.get_f64("doseMg").unwrap_or(0.0);
                active_equivalent_to_raw_ester_mg(active_mg, compound)
            } else {
                item.get_f64("doseMg").unwrap_or(0.0)
            };

            let mut ev = DoseEvent::new(id, time_hours, compound, route, dose_mg);
            ev.vehicle = item.get_str("vehicle").and_then(parse_vehicle);
            ev.patch_release_ug_per_day = item.get_f64("patchReleaseUgPerDay");
            events.push(ev);
        }
    }

    let mut labs = Vec::new();
    if let Some(arr) = root.get("labs").and_then(|v| v.as_array()) {
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("hrtr_lab_{i}"));
            let time_hours = item
                .get_f64("timeHours")
                .or_else(|| item.get_f64("timeH"))
                .unwrap_or(0.0);
            let val = item
                .get_f64("value")
                .or_else(|| item.get_f64("measuredValue"))
                .unwrap_or(0.0);
            let unit = item.get_str("unit").unwrap_or("pg/mL");
            let assay = item
                .get_str("assay")
                .map(parse_assay)
                .unwrap_or(crate::AssayPlatform::UnknownImmunoassay);
            labs.push(LabObservation {
                id,
                time_hours,
                measured_value: normalize_estradiol_to_pg_ml(val, unit),
                assay,
                draw_time_uncertainty_hours: item.get_f64("drawTimeUncertaintyHours"),
                biotin_within_48h: item.get_bool("biotinWithin48h"),
            });
        }
    }

    Ok(ImportedDataset {
        source_format: EcosystemFormat::HrtRecorder,
        events,
        labs,
        profile,
        warnings,
    })
}
