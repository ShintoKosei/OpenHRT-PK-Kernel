//! Adapter for `Kira-HRT-Tracker` decrypted JSON exports
//! (preserving `gelModel` area/site & aqueous `EC` vehicle fields).

use crate::adapters::common::{
    normalize_estradiol_to_pg_ml, parse_assay, parse_co_application, parse_injection_site,
    parse_route, parse_skin_site, parse_vehicle, EcosystemFormat, ImportedDataset,
    PartialPatientProfile,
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
            ev.vehicle = item.get_str("vehicle").and_then(parse_vehicle);
            if item.get_bool("isAqueous").unwrap_or(false) {
                ev.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
            }
            ev.injection_site = item.get_str("injectionSite").and_then(parse_injection_site);
            ev.with_food = item.get_bool("withFood");
            ev.wash_after_hours = item.get_f64("washAfterHours");
            ev.co_application = item.get_str("coApplication").and_then(parse_co_application);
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
            }
            if let Some(extras) = item.get("extras") {
                if ev.patch_release_ug_per_day.is_none() {
                    ev.patch_release_ug_per_day = extras.get_f64("releaseRateUGPerDay");
                }
                if ev.area_cm2.is_none() {
                    ev.area_cm2 = extras.get_f64("areaCm2");
                }
                if ev.vehicle.is_none() && extras.get_bool("isAqueous").unwrap_or(false) {
                    ev.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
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
