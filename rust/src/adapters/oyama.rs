//! Adapter for `Oyama-s-HRT-Tracker` decrypted JSON exports.

use crate::adapters::common::{
    apply_hints_to_event, normalize_estradiol_to_pg_ml, normalize_fraction_or_percent,
    parse_compounded_hints_from_text, parse_mucosal_lining, parse_rectal_depth, parse_route,
    parse_suppository_base, parse_transdermal_base, parse_vehicle, EcosystemFormat,
    ImportedDataset, PartialPatientProfile,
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

            let mut ev = DoseEvent::new(id.clone(), time_hours, compound, route, dose_mg);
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

            if let Some(extras) = item.get("extras") {
                ev.patch_release_ug_per_day = extras.get_f64("releaseRateUGPerDay");
                ev.area_cm2 = extras.get_f64("areaCm2");
                if let Some(tier) = extras.get_f64("sublingualTier") {
                    ev.sublingual_hold_minutes = Some((tier * 5.0).clamp(2.0, 20.0));
                }
            }

            let note = item
                .get_str("note")
                .or_else(|| item.get_str("memo"))
                .unwrap_or("");
            if !note.is_empty() {
                let hints = parse_compounded_hints_from_text(note, ev.route);
                let had_explicit_vehicle = ev.vehicle.is_some();
                apply_hints_to_event(&mut ev, &hints);
                if hints.ambiguous_bare_aqueous && !had_explicit_vehicle {
                    warnings.push(format!(
                        "Oyama event {id}: bare '水剂'/'aqueous' note defaulted to aqueous_microcrystal; verify whether it is microcrystalline suspension, HPbetaCD cyclodextrin, or Tween-80 micellar dispersion."
                    ));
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
