//! Adapter for `Kira-HRT-Tracker` decrypted JSON exports
//! (preserving `gelModel`, aqueous `EC`/cyclodextrin upgrades, and compounded note hints).

use crate::adapters::common::{
    apply_hints_to_event, normalize_estradiol_to_pg_ml, normalize_fraction_or_percent, parse_assay,
    parse_co_application, parse_compounded_hints_from_text, parse_injection_site,
    parse_mucosal_lining, parse_rectal_depth, parse_route, parse_skin_site, parse_suppository_base,
    parse_transdermal_base, parse_vehicle, EcosystemFormat, ImportedDataset, PartialPatientProfile,
};
use crate::adapters::json::parse_json;
use crate::{CompoundId, DepotVehicle, DoseEvent, LabObservation};

pub fn import_kira_json(json_str: &str) -> Result<ImportedDataset, String> {
    let root = parse_json(json_str)?;
    let mut warnings = Vec::new();
    let profile = root
        .get_f64("weight")
        .or_else(|| root.get("profile").and_then(|p| p.get_f64("bodyWeightKg")))
        .map(|w| PartialPatientProfile {
            body_weight_kg: Some(w),
            ..Default::default()
        });

    let mut events = Vec::new();
    if let Some(arr) = root.get("events").and_then(|v| v.as_array()) {
        for (i, item) in arr.iter().enumerate() {
            let id = item
                .get_str("id")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("kira_ev_{i}"));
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
                    warnings.push(format!("Unknown Kira compound '{compound_str}' skipped"));
                    continue;
                }
            };
            let dose_mg = item
                .get_f64("doseMG")
                .or_else(|| item.get_f64("doseMg"))
                .unwrap_or(0.0);

            let mut ev = DoseEvent::new(id, time_hours, compound, route, dose_mg);
            let explicit_vehicle = item.get_str("vehicle").and_then(parse_vehicle);
            ev.vehicle = explicit_vehicle;
            ev.injection_site = item.get_str("injectionSite").and_then(parse_injection_site);
            ev.concentration_mg_ml = item.get_f64("concentrationMgMl");
            ev.crystal_particle_um = item.get_f64("crystalParticleUm");
            ev.benzyl_alcohol_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylAlcoholFraction"));
            ev.benzyl_benzoate_fraction =
                normalize_fraction_or_percent(item.get_f64("benzylBenzoateFraction"));
            ev.with_food = item.get_bool("withFood");
            ev.wash_after_hours = item.get_f64("washAfterHours");
            ev.co_application = item.get_str("coApplication").and_then(parse_co_application);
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
            ev.patch_release_ug_per_day = item.get_f64("releaseRateUGPerDay");

            if let Some(gm) = item.get("gelModel") {
                if let Some(area) = gm.get_f64("areaCm2") {
                    ev.area_cm2 = Some(area);
                }
                if let Some(site) = gm.get_str("skinSite").or_else(|| gm.get_str("gelSite")) {
                    ev.skin_site = parse_skin_site(site);
                }
                if let Some(wash) = gm.get_f64("washAfterHours") {
                    ev.wash_after_hours = Some(wash);
                }
                if ev.transdermal_base.is_none() {
                    ev.transdermal_base = gm
                        .get_str("transdermalBase")
                        .and_then(parse_transdermal_base);
                }
                if ev.gel_concentration_pct.is_none() {
                    ev.gel_concentration_pct = gm.get_f64("gelConcentrationPct");
                }
            }

            let is_aq_flag = item.get_bool("isAqueous").unwrap_or(false)
                || item
                    .get("extras")
                    .and_then(|e| e.get_bool("isAqueous"))
                    .unwrap_or(false);
            if let Some(extras) = item.get("extras") {
                if ev.patch_release_ug_per_day.is_none() {
                    ev.patch_release_ug_per_day = extras.get_f64("releaseRateUGPerDay");
                }
                if ev.area_cm2.is_none() {
                    ev.area_cm2 = extras.get_f64("areaCm2");
                }
            }

            let note = item
                .get_str("note")
                .or_else(|| item.get_str("memo"))
                .unwrap_or("");
            if !note.is_empty() {
                let hints = parse_compounded_hints_from_text(note, ev.route);
                apply_hints_to_event(&mut ev, &hints);
            }
            if is_aq_flag && ev.vehicle.is_none() {
                ev.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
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
                .unwrap_or_else(|| format!("kira_lab_{i}"));
            let time_hours = item
                .get_f64("timeH")
                .or_else(|| item.get_f64("timeHours"))
                .unwrap_or(0.0);
            let raw_val = item
                .get_f64("concValue")
                .or_else(|| item.get_f64("value"))
                .unwrap_or(0.0);
            let unit = item.get_str("unit").unwrap_or("pg/mL");
            let assay = item
                .get_str("assay")
                .map(parse_assay)
                .unwrap_or(crate::AssayPlatform::UnknownImmunoassay);
            labs.push(LabObservation {
                id,
                time_hours,
                measured_value: normalize_estradiol_to_pg_ml(raw_val, unit),
                assay,
                draw_time_uncertainty_hours: item.get_f64("drawTimeUncertaintyHours"),
                biotin_within_48h: item.get_bool("biotinWithin48h"),
            });
        }
    }

    Ok(ImportedDataset {
        source_format: EcosystemFormat::Kira,
        events,
        labs,
        profile,
        warnings,
    })
}
