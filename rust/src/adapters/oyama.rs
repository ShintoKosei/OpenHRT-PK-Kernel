//! Adapter for `Oyama-s-HRT-Tracker` decrypted JSON exports.

use crate::adapters::common::{
    normalize_estradiol_to_pg_ml, parse_route, EcosystemFormat, ImportedDataset,
    PartialPatientProfile,
};
use crate::adapters::json::parse_json;
use crate::{AssayPlatform, CompoundId, DoseEvent, LabObservation};

pub fn import_oyama_json(json_str: &str) -> Result<ImportedDataset, String> {
    let root = parse_json(json_str)?;
    let mut warnings = Vec::new();
    let profile = root.get_f64("weight").map(|w| PartialPatientProfile {
        body_weight_kg: Some(w),
        ..Default::default()
    });

    let mut events = Vec::new();
    if let Some(arr) = root.get("events").and_then(|v| v.as_array()) {
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("oyama_ev_{i}"));
            let time_hours = item
                .get_f64("timeH")
                .or_else(|| item.get_f64("timeHours"))
                .unwrap_or(0.0);
            let route = item
                .get_str("route")
                .map(parse_route)
                .unwrap_or(crate::AdministrationRoute::Oral);
            let compound_str = item
                .get_str("ester")
                .or_else(|| item.get_str("compound"))
                .unwrap_or("E2");
            let compound = match CompoundId::parse_str(compound_str) {
                Some(c) => c,
                None => {
                    warnings.push(format!("Unknown Oyama compound '{compound_str}' skipped"));
                    continue;
                }
            };
            let dose_mg = item
                .get_f64("doseMG")
                .or_else(|| item.get_f64("doseMg"))
                .unwrap_or(0.0);

            let mut ev = DoseEvent::new(id, time_hours, compound, route, dose_mg);
            if let Some(extras) = item.get("extras") {
                ev.patch_release_ug_per_day = extras.get_f64("releaseRateUGPerDay");
                ev.area_cm2 = extras.get_f64("areaCm2");
                if let Some(tier) = extras.get_f64("sublingualTier") {
                    ev.sublingual_hold_minutes = Some((tier * 5.0).clamp(2.0, 20.0));
                }
            }
            events.push(ev);
        }
    }

    let mut labs = Vec::new();
    if let Some(arr) = root.get("labResults").and_then(|v| v.as_array()) {
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("oyama_lab_{i}"));
            let time_hours = item
                .get_f64("timeH")
                .or_else(|| item.get_f64("timeHours"))
                .unwrap_or(0.0);
            let raw_val = item
                .get_f64("concValue")
                .or_else(|| item.get_f64("value"))
                .unwrap_or(0.0);
            let unit = item.get_str("unit").unwrap_or("pg/mL");
            labs.push(LabObservation {
                id,
                time_hours,
                measured_value: normalize_estradiol_to_pg_ml(raw_val, unit),
                assay: AssayPlatform::UnknownImmunoassay,
                draw_time_uncertainty_hours: None,
                biotin_within_48h: Some(false),
            });
        }
    }

    Ok(ImportedDataset {
        source_format: EcosystemFormat::Oyama,
        events,
        labs,
        profile,
        warnings,
    })
}
