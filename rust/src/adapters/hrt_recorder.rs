//! Adapter for `HRT-Recorder` (`PKSharedCatalog`) decrypted JSON exports,
//! performing exact active-equivalent mg -> raw ester mg reverse conversion via `MOLECULAR_WEIGHTS`,
//! plus `presetId` and `customName` compounded formulation hint extraction.

use crate::adapters::common::{
    active_equivalent_to_raw_ester_mg, apply_hints_to_event, normalize_estradiol_to_pg_ml,
    normalize_fraction_or_percent, parse_assay, parse_compounded_hints_from_text,
    parse_mucosal_lining, parse_rectal_depth, parse_route, parse_suppository_base,
    parse_transdermal_base, parse_vehicle, EcosystemFormat, ImportedDataset, PartialPatientProfile,
};
use crate::adapters::json::parse_json;
use crate::{CompoundId, DoseEvent, LabObservation, TransdermalVehicleBase};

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
            ev.concentration_mg_ml = item.get_f64("concentrationMgMl");
            ev.crystal_particle_um = item.get_f64("crystalParticleUm");
            ev.benzyl_alcohol_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylAlcoholFraction"));
            ev.benzyl_benzoate_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylBenzoateFraction"));
            ev.transdermal_base = item
                .get_str("transdermalBase")
                .and_then(parse_transdermal_base);
            ev.gel_concentration_pct = item.get_f64("gelConcentrationPct");
            ev.suppository_base = item
                .get_str("suppositoryBase")
                .and_then(parse_suppository_base);
            ev.rectal_depth = item.get_str("rectalDepth").and_then(parse_rectal_depth);
            ev.retention_hours = item.get_f64("retentionHours");
            ev.mucosal_lining = item.get_str("mucosalLining").and_then(parse_mucosal_lining);
            ev.patch_release_ug_per_day = item.get_f64("patchReleaseUgPerDay");

            if let Some(preset_id) = item.get_str("presetId") {
                if preset_id == "spray_octisalate_lenzetto" && ev.transdermal_base.is_none() {
                    ev.transdermal_base = Some(TransdermalVehicleBase::OctisalateSpray);
                }
            }

            let note = item
                .get_str("customName")
                .or_else(|| item.get_str("note"))
                .unwrap_or("");
            if !note.is_empty() {
                let hints = parse_compounded_hints_from_text(note, ev.route);
                apply_hints_to_event(&mut ev, &hints);
            }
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
