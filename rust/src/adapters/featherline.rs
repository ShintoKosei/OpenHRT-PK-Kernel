//! Adapter for `Featherline` decrypted `HRTBKP1` inner JSON payloads.

use crate::adapters::common::{
    apply_hints_to_event, normalize_estradiol_to_pg_ml, normalize_fraction_or_percent, parse_assay,
    parse_co_application, parse_compounded_hints_from_text, parse_injection_site,
    parse_mucosal_lining, parse_rectal_depth, parse_route, parse_skin_site, parse_suppository_base,
    parse_transdermal_base, parse_vehicle, EcosystemFormat, ImportedDataset, PartialPatientProfile,
};
use crate::adapters::json::parse_json;
use crate::{CompoundId, DoseEvent, LabObservation};

pub fn import_featherline_json(json_str: &str) -> Result<ImportedDataset, String> {
    let root = parse_json(json_str)?;
    let mut warnings = Vec::new();
    let profile = root.get("profile").map(|p| PartialPatientProfile {
        body_weight_kg: p.get_f64("bodyWeightKg"),
        age_years: p.get_f64("ageYears"),
        albumin_g_l: p.get_f64("albuminGL"),
        baseline_shbg_nmol_l: p.get_f64("baselineShbgNmolL"),
        endogenous_e2_pg_ml: p.get_f64("endogenousE2PgMl"),
        endogenous_t_ng_dl: p.get_f64("endogenousTNgDl"),
    });

    let dose_arr = root
        .get("doseRecords")
        .or_else(|| root.get("events"))
        .and_then(|v| v.as_array());

    let mut events = Vec::new();
    if let Some(arr) = dose_arr {
        let min_ts_ms = arr
            .iter()
            .filter_map(|it| it.get_f64("timestampMs"))
            .fold(f64::INFINITY, f64::min);
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("fl_ev_{i}"));
            let time_hours = item.get_f64("timeHours").unwrap_or_else(|| {
                let ts = item.get_f64("timestampMs").unwrap_or(0.0);
                if min_ts_ms.is_finite() {
                    (ts - min_ts_ms) / 3_600_000.0
                } else {
                    0.0
                }
            });
            let compound_str = item.get_str("compound").unwrap_or("E2");
            let compound = match CompoundId::parse_str(compound_str) {
                Some(c) => c,
                None => {
                    warnings.push(format!("Unknown Featherline compound '{compound_str}' skipped"));
                    continue;
                }
            };
            let route = item
                .get_str("route")
                .map(parse_route)
                .unwrap_or(crate::AdministrationRoute::Oral);
            let dose_mg = item.get_f64("doseMg").unwrap_or(0.0);

            let mut ev = DoseEvent::new(id, time_hours, compound, route, dose_mg);
            ev.vehicle = item.get_str("vehicle").and_then(parse_vehicle);
            ev.injection_site = item.get_str("injectionSite").and_then(parse_injection_site);
            ev.concentration_mg_ml = item.get_f64("concentrationMgMl");
            ev.crystal_particle_um = item.get_f64("crystalParticleUm");
            ev.benzyl_alcohol_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylAlcoholFraction"));
            ev.benzyl_benzoate_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylBenzoateFraction"));
            ev.skin_site = item.get_str("skinSite").and_then(parse_skin_site);
            ev.area_cm2 = item.get_f64("areaCm2");
            ev.wash_after_hours = item.get_f64("washAfterHours");
            ev.co_application = item.get_str("coApplication").and_then(parse_co_application);
            ev.transdermal_base = item
                .get_str("transdermalBase")
                .and_then(parse_transdermal_base);
            ev.gel_concentration_pct = item.get_f64("gelConcentrationPct");
            ev.patch_release_ug_per_day = item.get_f64("patchReleaseUgPerDay");
            ev.patch_id = item.get_str("patchId").map(ToOwned::to_owned);
            ev.suppository_base = item
                .get_str("suppositoryBase")
                .and_then(parse_suppository_base);
            ev.rectal_depth = item.get_str("rectalDepth").and_then(parse_rectal_depth);
            ev.retention_hours = item.get_f64("retentionHours");
            ev.mucosal_lining = item.get_str("mucosalLining").and_then(parse_mucosal_lining);
            ev.with_food = item.get_bool("withFood");

            let note = item
                .get_str("note")
                .or_else(|| item.get_str("memo"))
                .unwrap_or("");
            if !note.is_empty() {
                let hints = parse_compounded_hints_from_text(note, ev.route);
                apply_hints_to_event(&mut ev, &hints);
            }
            events.push(ev);
        }
    }

    let lab_arr = root
        .get("labRecords")
        .or_else(|| root.get("labs"))
        .and_then(|v| v.as_array());
    let mut labs = Vec::new();
    if let Some(arr) = lab_arr {
        let min_ts_ms = arr
            .iter()
            .filter_map(|it| it.get_f64("timestampMs"))
            .fold(f64::INFINITY, f64::min);
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("fl_lab_{i}"));
            let time_hours = item.get_f64("timeHours").unwrap_or_else(|| {
                let ts = item.get_f64("timestampMs").unwrap_or(0.0);
                if min_ts_ms.is_finite() {
                    (ts - min_ts_ms) / 3_600_000.0
                } else {
                    0.0
                }
            });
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
        source_format: EcosystemFormat::Featherline,
        events,
        labs,
        profile,
        warnings,
    })
}
