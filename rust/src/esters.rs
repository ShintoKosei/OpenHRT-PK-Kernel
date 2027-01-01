//! Injectable estradiol & testosterone esters, transdermal gel/patch physics,
//! sublingual/buccal mucosal dissolution, and FIFO/ID patch pairing.

use std::collections::HashMap;

use crate::math::{smooth_weight_floor_kg, unit_hypoexponential_kernel};
use crate::{
    AdministrationRoute, CalibrationRouteBucket, CompoundId, DepotVehicle, DoseEvent,
    InjectionSite, PatientProfile, SalivaFlow, SkinApplicationSite, TopicalCoApplication,
};

#[derive(Clone, Copy, Debug)]
struct InjectableEsterSpec {
    bioavailability: f64,
    fast_fraction: f64,
    k_depot_fast: f64,
    k_depot_slow: f64,
    k_lymphatic: f64,
    k_hydrolysis: f64,
    default_vehicle: DepotVehicle,
}

fn e2_injectable_spec(compound: CompoundId) -> Option<InjectableEsterSpec> {
    match compound {
        CompoundId::EB | CompoundId::E2 => Some(InjectableEsterSpec {
            bioavailability: 0.84,
            fast_fraction: 0.88,
            k_depot_fast: 0.140,
            k_depot_slow: 0.095,
            k_lymphatic: 0.044,
            k_hydrolysis: 0.110,
            default_vehicle: DepotVehicle::SesameOil,
        }),
        CompoundId::EV => Some(InjectableEsterSpec {
            bioavailability: 0.76,
            fast_fraction: 0.34,
            k_depot_fast: 0.0195,
            k_depot_slow: 0.0096,
            k_lymphatic: 0.041,
            k_hydrolysis: 0.068,
            default_vehicle: DepotVehicle::SesameOil,
        }),
        CompoundId::EC => Some(InjectableEsterSpec {
            bioavailability: 0.80,
            fast_fraction: 0.23,
            k_depot_fast: 0.0051,
            k_depot_slow: 0.0045,
            k_lymphatic: 0.041,
            k_hydrolysis: 0.045,
            default_vehicle: DepotVehicle::CottonseedOil,
        }),
        CompoundId::EEn => Some(InjectableEsterSpec {
            bioavailability: 0.80,
            fast_fraction: 0.95,
            k_depot_fast: 0.0050,
            k_depot_slow: 0.0010,
            k_lymphatic: 0.041,
            k_hydrolysis: 0.015,
            default_vehicle: DepotVehicle::SesameOil,
        }),
        CompoundId::EU => Some(InjectableEsterSpec {
            bioavailability: 0.72,
            fast_fraction: 0.12,
            k_depot_fast: 0.0038,
            k_depot_slow: 0.00135,
            k_lymphatic: 0.038,
            k_hydrolysis: 0.012,
            default_vehicle: DepotVehicle::CastorOil,
        }),
        _ => None,
    }
}

fn t_injectable_spec(compound: CompoundId) -> Option<InjectableEsterSpec> {
    match compound {
        CompoundId::TC => Some(InjectableEsterSpec {
            bioavailability: 0.82,
            fast_fraction: 0.35,
            k_depot_fast: 0.024,
            k_depot_slow: 0.0052,
            k_lymphatic: 0.036,
            k_hydrolysis: 0.18,
            default_vehicle: DepotVehicle::CottonseedOil,
        }),
        CompoundId::TE => Some(InjectableEsterSpec {
            bioavailability: 0.82,
            fast_fraction: 0.40,
            k_depot_fast: 0.032,
            k_depot_slow: 0.0078,
            k_lymphatic: 0.036,
            k_hydrolysis: 0.20,
            default_vehicle: DepotVehicle::SesameOil,
        }),
        CompoundId::TU => Some(InjectableEsterSpec {
            bioavailability: 0.78,
            fast_fraction: 0.10,
            k_depot_fast: 0.0042,
            k_depot_slow: 0.00062,
            k_lymphatic: 0.035,
            k_hydrolysis: 0.038,
            default_vehicle: DepotVehicle::CastorOil,
        }),
        _ => None,
    }
}

fn site_perfusion_factor(site: Option<InjectionSite>, route: AdministrationRoute) -> f64 {
    let effective = site.unwrap_or(if route == AdministrationRoute::InjectionSc {
        InjectionSite::AbdominalSc
    } else {
        InjectionSite::Gluteal
    });
    match effective {
        InjectionSite::Deltoid => 1.22,
        InjectionSite::VastusLateralis => 1.08,
        InjectionSite::Gluteal => 1.00,
        InjectionSite::AbdominalSc => 0.86,
    }
}

fn depot_volume_factor(volume_ml: Option<f64>, ref_volume_ml: f64) -> f64 {
    match volume_ml {
        Some(v) if v > 0.0 => (v / ref_volume_ml).powf(-0.22).clamp(0.70, 1.35),
        _ => 1.0,
    }
}

pub fn transdermal_gel_bioavailability(
    base_bioavailability: f64,
    active_dose_mg: number_f64,
    event: &DoseEvent,
) -> (f64, f64) {
    let site = event.skin_site.unwrap_or(SkinApplicationSite::Forearm);
    let site_mult = match site {
        SkinApplicationSite::Forearm => 1.00,
        SkinApplicationSite::Abdomen => 0.94,
        SkinApplicationSite::Thigh => 0.96,
        SkinApplicationSite::Axilla => 1.75,
        SkinApplicationSite::ScrotalGenital => 4.80,
    };

    let mut area_factor = 1.0;
    if let Some(area) = event.area_cm2 {
        if area > 0.0 && active_dose_mg > 0.0 {
            let density = active_dose_mg / area;
            let opt_density = 0.005;
            if density > opt_density {
                area_factor = 1.0 / (1.0 + 0.45 * ((density - opt_density) / opt_density).ln_1p());
            } else {
                let spread_ratio = opt_density / density.max(1e-5);
                area_factor = spread_ratio.powf(-0.42).max(0.50);
            }
        }
    }

    let mut wash_factor = 1.0;
    if let Some(wash_h) = event.wash_after_hours {
        if wash_h >= 0.0 {
            wash_factor = 1.0 - (-2.52 * wash_h).exp();
        }
    }

    let co_app_factor = match event.co_application {
        Some(TopicalCoApplication::ChemicalSunscreen) => 1.25,
        Some(TopicalCoApplication::OcclusiveMoisturizer) => 1.30,
        _ => 1.0,
    };

    let effective_f = (base_bioavailability * site_mult * area_factor * wash_factor * co_app_factor)
        .min(0.75);
    let k_abs = if site == SkinApplicationSite::ScrotalGenital {
        0.062
    } else {
        0.040
    };
    (effective_f, k_abs)
}

#[allow(non_camel_case_types)]
type number_f64 = f64;

pub fn sublingual_mucosal_fraction(
    hold_minutes: f64,
    saliva_flow: SalivaFlow,
    is_buccal: bool,
) -> f64 {
    let clamped_min = hold_minutes.clamp(0.5, 45.0);
    let flow_mult = match saliva_flow {
        SalivaFlow::High => 1.45,
        SalivaFlow::Low => 0.75,
        SalivaFlow::Normal => 1.0,
    };
    let max_theta = if is_buccal { 0.145 } else { 0.125 };
    let half_sat = (if is_buccal { 14.0 } else { 9.2 }) * flow_mult;
    max_theta * (1.0 - (-core::f64::consts::LN_2 * (clamped_min / half_sat)).exp())
}

#[derive(Clone, Debug)]
pub struct PatchWindow {
    pub remove_time_hours: f64,
}

pub fn pair_patch_windows(events: &[DoseEvent]) -> HashMap<String, PatchWindow> {
    let mut sorted: Vec<&DoseEvent> = events.iter().collect();
    sorted.sort_by(|a, b| a.time_hours.total_cmp(&b.time_hours));

    let mut apply_queue: Vec<&DoseEvent> = Vec::new();
    let mut by_explicit_id: HashMap<&str, &DoseEvent> = HashMap::new();
    let mut remove_map: HashMap<&str, f64> = HashMap::new();

    for &ev in &sorted {
        if ev.route == AdministrationRoute::TransdermalPatch {
            apply_queue.push(ev);
            if let Some(pid) = ev.patch_id.as_deref() {
                if !pid.is_empty() {
                    by_explicit_id.insert(pid, ev);
                }
            }
        } else if ev.route == AdministrationRoute::PatchRemove {
            if let Some(pid) = ev.patch_id.as_deref() {
                if let Some(&target) = by_explicit_id.get(pid) {
                    if !remove_map.contains_key(target.id.as_str())
                        && ev.time_hours > target.time_hours
                    {
                        remove_map.insert(target.id.as_str(), ev.time_hours);
                        by_explicit_id.remove(pid);
                        if let Some(idx) = apply_queue.iter().position(|x| x.id == target.id) {
                            apply_queue.remove(idx);
                        }
                        continue;
                    }
                }
            }
            let want_t = is_testosterone(ev.compound);
            if let Some(idx) = apply_queue
                .iter()
                .position(|cand| is_testosterone(cand.compound) == want_t && ev.time_hours > cand.time_hours)
            {
                let matched = apply_queue.remove(idx);
                remove_map.insert(matched.id.as_str(), ev.time_hours);
            }
        }
    }

    let mut out = HashMap::new();
    for &ev in &sorted {
        if ev.route == AdministrationRoute::TransdermalPatch {
            let rem = remove_map
                .get(ev.id.as_str())
                .copied()
                .unwrap_or(ev.time_hours + 192.0);
            out.insert(
                ev.id.clone(),
                PatchWindow {
                    remove_time_hours: rem.max(ev.time_hours + 0.5),
                },
            );
        }
    }
    out
}

#[inline]
pub fn is_estradiol_family(compound: CompoundId) -> bool {
    matches!(
        compound,
        CompoundId::E2
            | CompoundId::EB
            | CompoundId::EV
            | CompoundId::EC
            | CompoundId::EEn
            | CompoundId::EU
    )
}

#[inline]
pub fn is_testosterone(compound: CompoundId) -> bool {
    matches!(
        compound,
        CompoundId::T | CompoundId::TC | CompoundId::TE | CompoundId::TU
    )
}

pub fn classify_e2_route_bucket(ev: &DoseEvent) -> Option<CalibrationRouteBucket> {
    if !is_estradiol_family(ev.compound) || ev.route == AdministrationRoute::PatchRemove {
        return None;
    }
    match ev.route {
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc => {
            if ev.vehicle == Some(DepotVehicle::AqueousMicrocrystal) {
                Some(CalibrationRouteBucket::E2InjectionAqueous)
            } else {
                Some(CalibrationRouteBucket::E2InjectionOil)
            }
        }
        AdministrationRoute::SubcutaneousPellet => Some(CalibrationRouteBucket::E2Pellet),
        AdministrationRoute::TransdermalPatch => Some(CalibrationRouteBucket::E2Patch),
        AdministrationRoute::TransdermalGel => Some(CalibrationRouteBucket::E2Gel),
        AdministrationRoute::Oral => Some(CalibrationRouteBucket::E2Oral),
        AdministrationRoute::Sublingual | AdministrationRoute::Buccal => {
            Some(CalibrationRouteBucket::E2Sublingual)
        }
        _ => None,
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct E2EventContribution {
    pub estradiol_pg_ml: f64,
    pub estrone_pg_ml: f64,
    pub hepatic_first_pass_pg_ml: f64,
}

pub fn evaluate_estrogen_event_at(
    ev: &DoseEvent,
    t_hours: f64,
    profile: &PatientProfile,
    patch_windows: &HashMap<String, PatchWindow>,
    amp_scale: f64,
    k1_scale: f64,
) -> E2EventContribution {
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 || ev.dose_mg <= 0.0 || ev.route == AdministrationRoute::PatchRemove {
        return E2EventContribution::default();
    }

    let eff_bw = smooth_weight_floor_kg(profile.body_weight_kg);
    let cl_e2_lh = 64.0 * (eff_bw / 70.0).powf(0.25);
    let k_sys = 4.50;
    let active_dose_mg = ev.dose_mg * ev.compound.active_mass_factor();
    let unit_scale_pg_ml_h = ((active_dose_mg * 1e6) / cl_e2_lh) * amp_scale;

    match ev.route {
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc => {
            if ev.compound == CompoundId::EC && ev.vehicle == Some(DepotVehicle::AqueousMicrocrystal)
            {
                let f_aq = 0.80;
                let k_fast = 0.068 * k1_scale;
                let k_slow = 0.0058 * k1_scale;
                let g = 0.22 * unit_hypoexponential_kernel(&[k_fast, 0.045, 0.055, k_sys], tau)
                    + 0.78 * unit_hypoexponential_kernel(&[k_slow, 0.045, 0.055, k_sys], tau);
                let e2 = unit_scale_pg_ml_h * f_aq * g;
                return E2EventContribution {
                    estradiol_pg_ml: e2,
                    estrone_pg_ml: e2 * 0.42,
                    hepatic_first_pass_pg_ml: 0.0,
                };
            }

            let Some(spec) = e2_injectable_spec(ev.compound) else {
                return E2EventContribution::default();
            };
            let veh = ev.vehicle.unwrap_or(spec.default_vehicle);
            let mod_factor = veh.rate_factor_relative_to(spec.default_vehicle)
                * site_perfusion_factor(ev.injection_site, ev.route)
                * depot_volume_factor(ev.injection_volume_ml, 0.5)
                * k1_scale;

            let ba = ev.benzyl_alcohol_fraction.unwrap_or(0.02).clamp(0.0, 0.20);
            let bb = ev.benzyl_benzoate_fraction.unwrap_or(0.10).clamp(0.0, 0.45);
            let cosolvent_boost = 1.0 + 1.8 * (ba - 0.02).max(0.0) + 0.55 * (bb - 0.10).max(0.0);
            let fast_frac = (spec.fast_fraction * cosolvent_boost.min(1.35)).min(0.96);

            let k1_fast = spec.k_depot_fast * mod_factor * cosolvent_boost;
            let k1_slow = spec.k_depot_slow * mod_factor;

            let g_fast = unit_hypoexponential_kernel(
                &[k1_fast, spec.k_lymphatic, spec.k_hydrolysis, k_sys],
                tau,
            );
            let g_slow = unit_hypoexponential_kernel(
                &[k1_slow, spec.k_lymphatic, spec.k_hydrolysis, k_sys],
                tau,
            );
            let e2 = unit_scale_pg_ml_h
                * spec.bioavailability
                * (fast_frac * g_fast + (1.0 - fast_frac) * g_slow);
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e2 * 0.40,
                hepatic_first_pass_pg_ml: 0.0,
            }
        }
        AdministrationRoute::Oral => {
            let f_oral = if ev.with_food.unwrap_or(false) {
                0.044
            } else {
                0.038
            };
            let k_gut = if ev.compound == CompoundId::EV {
                0.65
            } else {
                0.85
            };
            let k_e1s = (core::f64::consts::LN_2 / 15.4) * k1_scale;
            let g = unit_hypoexponential_kernel(&[k_gut, k_e1s, k_sys], tau);
            let e2 = unit_scale_pg_ml_h * f_oral * g;
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e2 * 5.2,
                hepatic_first_pass_pg_ml: e2,
            }
        }
        AdministrationRoute::Sublingual | AdministrationRoute::Buccal => {
            let theta = sublingual_mucosal_fraction(
                ev.sublingual_hold_minutes.unwrap_or(10.0),
                ev.saliva_flow.unwrap_or(SalivaFlow::Normal),
                ev.route == AdministrationRoute::Buccal,
            );
            let k_mucosal_abs = 1.85 * k1_scale;
            let k_mucosal_dist = 1.15;
            let g_mucosal =
                unit_hypoexponential_kernel(&[k_mucosal_abs, k_mucosal_dist, k_sys], tau);

            let f_swallowed = 0.038;
            let g_swallowed = unit_hypoexponential_kernel(&[0.75, 0.045, k_sys], tau);

            let e2_mucosal = unit_scale_pg_ml_h * theta * g_mucosal;
            let e2_swallowed = unit_scale_pg_ml_h * (1.0 - theta) * f_swallowed * g_swallowed;
            E2EventContribution {
                estradiol_pg_ml: e2_mucosal + e2_swallowed,
                estrone_pg_ml: e2_mucosal * 0.45 + e2_swallowed * 5.2,
                hepatic_first_pass_pg_ml: e2_swallowed,
            }
        }
        AdministrationRoute::TransdermalGel => {
            let (effective_f, k_abs) =
                transdermal_gel_bioavailability(0.062, active_dose_mg, ev);
            let g = unit_hypoexponential_kernel(&[k_abs * k1_scale, 0.38, k_sys], tau);
            let e2 = unit_scale_pg_ml_h * effective_f * g;
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e2 * 0.55,
                hepatic_first_pass_pg_ml: 0.0,
            }
        }
        AdministrationRoute::TransdermalPatch => {
            let wear_hours = patch_windows
                .get(&ev.id)
                .map(|w| w.remove_time_hours - ev.time_hours)
                .unwrap_or(168.0);
            let k_post_remove = 0.41;
            let site_mult = if ev.skin_site == Some(SkinApplicationSite::ScrotalGenital) {
                4.6
            } else {
                1.0
            };

            if let Some(release_ug_day) = ev.patch_release_ug_per_day {
                if release_ug_day > 0.0 {
                    let rate_mg_h = (release_ug_day / 24_000.0) * site_mult * amp_scale;
                    let steady_pg_ml = (rate_mg_h * 1e6) / cl_e2_lh;
                    let e2 = if tau <= wear_hours {
                        steady_pg_ml * (1.0 - (-k_post_remove * tau).exp())
                    } else {
                        let at_removal =
                            steady_pg_ml * (1.0 - (-k_post_remove * wear_hours).exp());
                        at_removal * (-k_post_remove * (tau - wear_hours)).exp()
                    };
                    return E2EventContribution {
                        estradiol_pg_ml: e2,
                        estrone_pg_ml: e2 * 0.50,
                        hepatic_first_pass_pg_ml: 0.0,
                    };
                }
            }
            let g = unit_hypoexponential_kernel(
                &[0.0042 * k1_scale, k_post_remove, k_sys],
                tau.min(wear_hours),
            );
            let tail = if tau > wear_hours {
                (-k_post_remove * (tau - wear_hours)).exp()
            } else {
                1.0
            };
            let e2 = unit_scale_pg_ml_h * 0.14 * site_mult * g * tail;
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e2 * 0.50,
                hepatic_first_pass_pg_ml: 0.0,
            }
        }
        AdministrationRoute::SubcutaneousPellet => {
            let g = unit_hypoexponential_kernel(&[0.00024 * k1_scale, 0.08, k_sys], tau);
            let e2 = unit_scale_pg_ml_h * 0.88 * g;
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e2 * 0.45,
                hepatic_first_pass_pg_ml: 0.0,
            }
        }
        _ => E2EventContribution::default(),
    }
}

pub fn evaluate_testosterone_event_at(
    ev: &DoseEvent,
    t_hours: f64,
    profile: &PatientProfile,
    patch_windows: &HashMap<String, PatchWindow>,
) -> f64 {
    let tau = t_hours - ev.time_hours;
    if !is_testosterone(ev.compound)
        || tau <= 0.0
        || ev.dose_mg <= 0.0
        || ev.route == AdministrationRoute::PatchRemove
    {
        return 0.0;
    }

    let eff_bw = smooth_weight_floor_kg(profile.body_weight_kg);
    let cl_t_lh = 34.0 * (eff_bw / 70.0).powf(0.75);
    let active_dose_mg = ev.dose_mg * ev.compound.active_mass_factor();
    let unit_scale_ng_dl_h = (active_dose_mg * 1e5) / cl_t_lh;
    let k_sys = 3.2;

    match ev.route {
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc => {
            let Some(spec) = t_injectable_spec(ev.compound) else {
                return 0.0;
            };
            let veh = ev.vehicle.unwrap_or(spec.default_vehicle);
            let sc_factor = if ev.route == AdministrationRoute::InjectionSc {
                0.62
            } else {
                1.0
            };
            let mod_factor = veh.rate_factor_relative_to(spec.default_vehicle)
                * site_perfusion_factor(ev.injection_site, ev.route)
                * depot_volume_factor(ev.injection_volume_ml, 1.0)
                * sc_factor;
            let g = spec.fast_fraction
                * unit_hypoexponential_kernel(
                    &[
                        spec.k_depot_fast * mod_factor,
                        spec.k_lymphatic,
                        spec.k_hydrolysis,
                        k_sys,
                    ],
                    tau,
                )
                + (1.0 - spec.fast_fraction)
                    * unit_hypoexponential_kernel(
                        &[
                            spec.k_depot_slow * mod_factor,
                            spec.k_lymphatic,
                            spec.k_hydrolysis,
                            k_sys,
                        ],
                        tau,
                    );
            unit_scale_ng_dl_h * spec.bioavailability * g
        }
        AdministrationRoute::Oral if ev.compound == CompoundId::TU => {
            let tau_lag = tau - 2.0;
            if tau_lag <= 0.0 {
                return 0.0;
            }
            let f_tu = if ev.with_food.unwrap_or(true) {
                0.068
            } else {
                0.018
            };
            let g = unit_hypoexponential_kernel(&[0.55, 0.55, 0.55, 0.44], tau_lag);
            unit_scale_ng_dl_h * f_tu * g
        }
        AdministrationRoute::TransdermalGel => {
            let (effective_f, k_abs) = transdermal_gel_bioavailability(0.10, active_dose_mg, ev);
            unit_scale_ng_dl_h
                * effective_f
                * unit_hypoexponential_kernel(&[k_abs, 0.45, k_sys], tau)
        }
        AdministrationRoute::TransdermalPatch => {
            let wear_hours = patch_windows
                .get(&ev.id)
                .map(|w| w.remove_time_hours - ev.time_hours)
                .unwrap_or(24.0);
            let k_post = 0.60;
            if let Some(release_ug_day) = ev.patch_release_ug_per_day {
                if release_ug_day > 0.0 {
                    let rate_mg_h = release_ug_day / 24_000.0;
                    let ss = (rate_mg_h * 1e5) / cl_t_lh;
                    return if tau <= wear_hours {
                        ss * (1.0 - (-k_post * tau).exp())
                    } else {
                        ss * (1.0 - (-k_post * wear_hours).exp())
                            * (-k_post * (tau - wear_hours)).exp()
                    };
                }
            }
            0.0
        }
        AdministrationRoute::Nasal if ev.compound == CompoundId::T => {
            unit_scale_ng_dl_h * 0.08 * unit_hypoexponential_kernel(&[2.1, 0.65], tau)
        }
        AdministrationRoute::SubcutaneousPellet => {
            unit_scale_ng_dl_h * 0.88 * unit_hypoexponential_kernel(&[0.00030, 0.12, k_sys], tau)
        }
        _ => 0.0,
    }
}
