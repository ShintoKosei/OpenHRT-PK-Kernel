//! Injectable estradiol & testosterone esters, transdermal gel/patch physics,
//! sublingual/buccal mucosal dissolution, and FIFO/ID patch pairing.

use std::collections::HashMap;

use crate::math::{smooth_weight_floor_kg, unit_hypoexponential_kernel};
use crate::{
    AdministrationRoute, CalibrationRouteBucket, CompoundId, DepotVehicle, DoseEvent,
    InjectionSite, MucosalLiningType, PatientProfile, RectalPlacementDepth, SalivaFlow,
    SkinApplicationSite, SuppositoryBase, TopicalCoApplication, TransdermalVehicleBase,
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

#[derive(Clone, Copy, Debug)]
struct AqueousCrystalSpec {
    bioavailability: f64,
    fast_fraction: f64,
    k_diss_fast: f64,
    k_diss_slow: f64,
    k_hydrolysis: f64,
}

fn e2_aqueous_crystal_spec(compound: CompoundId) -> Option<AqueousCrystalSpec> {
    match compound {
        CompoundId::E2 => Some(AqueousCrystalSpec {
            bioavailability: 0.84,
            fast_fraction: 0.38,
            k_diss_fast: 0.085,
            k_diss_slow: 0.0240,
            k_hydrolysis: 4.50,
        }),
        CompoundId::EB => Some(AqueousCrystalSpec {
            bioavailability: 0.82,
            fast_fraction: 0.16,
            k_diss_fast: 0.032,
            k_diss_slow: 0.0056,
            k_hydrolysis: 0.11,
        }),
        CompoundId::EV => Some(AqueousCrystalSpec {
            bioavailability: 0.80,
            fast_fraction: 0.24,
            k_diss_fast: 0.055,
            k_diss_slow: 0.0095,
            k_hydrolysis: 0.07,
        }),
        CompoundId::EC => Some(AqueousCrystalSpec {
            bioavailability: 0.80,
            fast_fraction: 0.22,
            k_diss_fast: 0.068,
            k_diss_slow: 0.0058,
            k_hydrolysis: 0.055,
        }),
        CompoundId::EEn => Some(AqueousCrystalSpec {
            bioavailability: 0.78,
            fast_fraction: 0.30,
            k_diss_fast: 0.048,
            k_diss_slow: 0.0078,
            k_hydrolysis: 0.022,
        }),
        CompoundId::EU => Some(AqueousCrystalSpec {
            bioavailability: 0.70,
            fast_fraction: 0.35,
            k_diss_fast: 0.035,
            k_diss_slow: 0.0045,
            k_hydrolysis: 0.015,
        }),
        _ => None,
    }
}

pub fn transdermal_gel_bioavailability(
    base_bioavailability: f64,
    active_dose_mg: number_f64,
    event: &DoseEvent,
) -> (f64, f64) {
    let site = event.skin_site.unwrap_or(SkinApplicationSite::Forearm);
    let base_type = event
        .transdermal_base
        .unwrap_or(TransdermalVehicleBase::HydroalcoholicCarbomer);

    let site_mult = match site {
        SkinApplicationSite::Forearm => 1.00,
        SkinApplicationSite::Abdomen => 0.90,
        SkinApplicationSite::Thigh => 0.96,
        SkinApplicationSite::Axilla => 1.75,
        SkinApplicationSite::ScrotalGenital => 4.80,
    };

    let base_enhancer_mult = match base_type {
        TransdermalVehicleBase::HydroalcoholicCarbomer => 1.00,
        TransdermalVehicleBase::PropyleneGlycolGel => 1.18,
        TransdermalVehicleBase::IpmEnhancedGel => 1.55,
        TransdermalVehicleBase::TerpeneOleicGel => 1.85,
        TransdermalVehicleBase::TranscutolGel => 1.12,
        TransdermalVehicleBase::CreamEmulsion => 0.68,
        TransdermalVehicleBase::OctisalateSpray => 0.36,
    };

    let base_ka = match base_type {
        TransdermalVehicleBase::HydroalcoholicCarbomer => 0.040,
        TransdermalVehicleBase::PropyleneGlycolGel => 0.046,
        TransdermalVehicleBase::IpmEnhancedGel => 0.052,
        TransdermalVehicleBase::TerpeneOleicGel => 0.060,
        TransdermalVehicleBase::TranscutolGel => 0.032,
        TransdermalVehicleBase::CreamEmulsion => 0.021,
        TransdermalVehicleBase::OctisalateSpray => 0.026,
    };

    let mut crystal_penalty = 1.0;
    if let Some(conc) = event.gel_concentration_pct {
        if conc > 0.15 {
            let excess_ratio = conc / 0.15;
            crystal_penalty = match base_type {
                TransdermalVehicleBase::HydroalcoholicCarbomer => {
                    excess_ratio.powf(-0.45).max(0.42)
                }
                TransdermalVehicleBase::PropyleneGlycolGel => excess_ratio.powf(-0.22).max(0.62),
                TransdermalVehicleBase::IpmEnhancedGel
                | TransdermalVehicleBase::TerpeneOleicGel
                | TransdermalVehicleBase::TranscutolGel => excess_ratio.powf(-0.10).max(0.80),
                _ => 1.0,
            };
        }
    }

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
        Some(TopicalCoApplication::ChemicalSunscreen) => {
            if base_type == TransdermalVehicleBase::OctisalateSpray {
                0.90
            } else {
                1.25
            }
        }
        Some(TopicalCoApplication::OcclusiveMoisturizer) => 1.30,
        _ => 1.0,
    };

    let effective_f = (base_bioavailability
        * base_enhancer_mult
        * crystal_penalty
        * site_mult
        * area_factor
        * wash_factor
        * co_app_factor)
        .min(0.78);
    let k_abs = base_ka
        * if site == SkinApplicationSite::ScrotalGenital {
            1.45
        } else {
            1.0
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
            if matches!(
                ev.vehicle,
                Some(
                    DepotVehicle::AqueousMicrocrystal
                        | DepotVehicle::AqueousCyclodextrin
                        | DepotVehicle::AqueousMicellarEmulsion
                )
            ) {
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
        AdministrationRoute::Rectal | AdministrationRoute::Vaginal => {
            Some(CalibrationRouteBucket::E2Suppository)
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
            if ev.vehicle == Some(DepotVehicle::AqueousCyclodextrin) {
                let k_hyd_blood = if ev.compound == CompoundId::E2 {
                    4.50
                } else {
                    0.68
                };
                let g = unit_hypoexponential_kernel(&[1.65 * k1_scale, k_hyd_blood, 0.72, k_sys], tau);
                let e2 = unit_scale_pg_ml_h * 0.90 * g;
                return E2EventContribution {
                    estradiol_pg_ml: e2,
                    estrone_pg_ml: e2 * 0.35,
                    hepatic_first_pass_pg_ml: 0.0,
                };
            }

            if ev.vehicle == Some(DepotVehicle::AqueousMicellarEmulsion) {
                let Some(c_spec) = e2_aqueous_crystal_spec(ev.compound)
                    .or_else(|| e2_aqueous_crystal_spec(CompoundId::EEn))
                else {
                    return E2EventContribution::default();
                };
                let g_burst =
                    unit_hypoexponential_kernel(&[0.32 * k1_scale, c_spec.k_hydrolysis, k_sys], tau);
                let g_tail = unit_hypoexponential_kernel(
                    &[
                        c_spec.k_diss_slow * 1.35 * k1_scale,
                        0.045,
                        c_spec.k_hydrolysis,
                        k_sys,
                    ],
                    tau,
                );
                let e2 = unit_scale_pg_ml_h * 0.78 * (0.55 * g_burst + 0.45 * g_tail);
                return E2EventContribution {
                    estradiol_pg_ml: e2,
                    estrone_pg_ml: e2 * 0.42,
                    hepatic_first_pass_pg_ml: 0.0,
                };
            }

            if ev.vehicle == Some(DepotVehicle::AqueousMicrocrystal) {
                let Some(c_spec) = e2_aqueous_crystal_spec(ev.compound) else {
                    return E2EventContribution::default();
                };
                let d50_um = ev.crystal_particle_um.unwrap_or(25.0).clamp(5.0, 200.0);
                let size_factor = (25.0 / d50_um).powf(0.82) * k1_scale;
                let g = c_spec.fast_fraction
                    * unit_hypoexponential_kernel(
                        &[
                            c_spec.k_diss_fast * size_factor,
                            0.045,
                            c_spec.k_hydrolysis,
                            k_sys,
                        ],
                        tau,
                    )
                    + (1.0 - c_spec.fast_fraction)
                        * unit_hypoexponential_kernel(
                            &[
                                c_spec.k_diss_slow * size_factor,
                                0.045,
                                c_spec.k_hydrolysis,
                                k_sys,
                            ],
                            tau,
                        );
                let e2 = unit_scale_pg_ml_h * c_spec.bioavailability * g;
                return E2EventContribution {
                    estradiol_pg_ml: e2,
                    estrone_pg_ml: e2 * 0.42,
                    hepatic_first_pass_pg_ml: 0.0,
                };
            }

            if ev.compound == CompoundId::E2 {
                let g = unit_hypoexponential_kernel(&[0.16 * k1_scale, 0.08, k_sys], tau);
                let e2 = unit_scale_pg_ml_h * 0.85 * g;
                return E2EventContribution {
                    estradiol_pg_ml: e2,
                    estrone_pg_ml: e2 * 0.40,
                    hepatic_first_pass_pg_ml: 0.0,
                };
            }

            let Some(spec) = e2_injectable_spec(ev.compound) else {
                return E2EventContribution::default();
            };
            let veh = ev.vehicle.unwrap_or(spec.default_vehicle);
            let derived_vol_ml = ev.injection_volume_ml.or_else(|| {
                ev.concentration_mg_ml
                    .filter(|&c| c > 0.0)
                    .map(|c| ev.dose_mg / c)
            });
            let mod_factor = veh.rate_factor_relative_to(spec.default_vehicle)
                * site_perfusion_factor(ev.injection_site, ev.route)
                * depot_volume_factor(derived_vol_ml, 0.5)
                * k1_scale;

            let ba = ev.benzyl_alcohol_fraction.unwrap_or(0.02).clamp(0.0, 0.20);
            let bb = ev.benzyl_benzoate_fraction.unwrap_or(0.10).clamp(0.0, 0.50);
            let cosolvent_boost = 1.0 + 1.8 * (ba - 0.02).max(0.0) + 0.55 * (bb - 0.10).max(0.0);
            let fast_frac = (spec.fast_fraction * cosolvent_boost.min(1.35)).min(0.96);

            let conc_mg_ml = ev
                .concentration_mg_ml
                .or_else(|| {
                    derived_vol_ml
                        .filter(|&v| v > 0.0)
                        .map(|v| ev.dose_mg / v)
                })
                .unwrap_or(10.0);
            let post_washout_slowing = if conc_mg_ml >= 35.0 && bb >= 0.25 {
                0.84
            } else {
                1.0
            };

            let k1_fast = spec.k_depot_fast * mod_factor * cosolvent_boost;
            let k1_slow = spec.k_depot_slow * mod_factor * post_washout_slowing;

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
        AdministrationRoute::Rectal | AdministrationRoute::Vaginal => {
            let s_base = ev
                .suppository_base
                .unwrap_or(SuppositoryBase::HardFatWitepsol);
            let (ka, ke, fa) = match s_base {
                SuppositoryBase::PegMacrogol => (1.05, core::f64::consts::LN_2 / 3.4, 0.58),
                SuppositoryBase::HardFatWitepsol => (0.68, core::f64::consts::LN_2 / 3.9, 0.55),
                SuppositoryBase::CocoaButter => (0.48, core::f64::consts::LN_2 / 5.2, 0.50),
                SuppositoryBase::OilSoftgelCapsule => (0.44, core::f64::consts::LN_2 / 5.0, 0.48),
                SuppositoryBase::EmulsifyingFat => (0.32, core::f64::consts::LN_2 / 7.5, 0.40),
            };
            let lining = ev.mucosal_lining.unwrap_or(MucosalLiningType::NativeMucosa);
            let sat_exp = if ev.route == AdministrationRoute::Vaginal {
                -0.42
            } else {
                -0.22
            };
            let dose_sat = if active_dose_mg <= 0.5 {
                1.0
            } else {
                (active_dose_mg / 0.5).powf(sat_exp)
            };
            let f_hepatic = 0.04;
            let f_sys = if ev.route == AdministrationRoute::Rectal {
                if ev.rectal_depth == Some(RectalPlacementDepth::UpperPortal) {
                    0.26
                } else {
                    0.74
                }
            } else if lining == MucosalLiningType::ColonicLining {
                0.45
            } else {
                0.92
            };

            let ka_eff = if lining == MucosalLiningType::KeratinizedLining {
                0.14
            } else {
                ka
            } * k1_scale;
            let ke_eff = if lining == MucosalLiningType::KeratinizedLining {
                core::f64::consts::LN_2 / 11.0
            } else {
                ke
            };
            let fa_eff = if lining == MucosalLiningType::KeratinizedLining {
                0.28
            } else {
                fa
            } * dose_sat;

            let systemic_share = fa_eff * f_sys;
            let portal_share = fa_eff * (1.0 - f_sys) * f_hepatic;
            let total_f = (systemic_share + portal_share).min(0.85);

            let g = match ev.retention_hours {
                Some(ret) if ret > 0.0 && tau > ret => {
                    let g_at_ret = unit_hypoexponential_kernel(&[ka_eff, ke_eff, k_sys], ret);
                    g_at_ret * (-ke_eff * (tau - ret)).exp()
                }
                _ => unit_hypoexponential_kernel(&[ka_eff, ke_eff, k_sys], tau),
            };

            let e2 = unit_scale_pg_ml_h * total_f * g;
            let hep_e2 = unit_scale_pg_ml_h * portal_share * g;
            let e1 = (e2 - hep_e2) * 0.14 + hep_e2 * 5.2;
            E2EventContribution {
                estradiol_pg_ml: e2,
                estrone_pg_ml: e1,
                hepatic_first_pass_pg_ml: hep_e2,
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
            if ev.vehicle == Some(DepotVehicle::AqueousCyclodextrin) {
                let k_hyd_t = if ev.compound == CompoundId::T {
                    4.50
                } else {
                    0.72
                };
                return unit_scale_ng_dl_h
                    * 0.90
                    * unit_hypoexponential_kernel(&[1.65, k_hyd_t, 0.75, k_sys], tau);
            }
            if matches!(
                ev.vehicle,
                Some(DepotVehicle::AqueousMicrocrystal | DepotVehicle::AqueousMicellarEmulsion)
            ) || ev.compound == CompoundId::T
            {
                let d50_um = ev.crystal_particle_um.unwrap_or(35.0).clamp(5.0, 200.0);
                let size_mod = (35.0 / d50_um).powf(0.82);
                let is_micellar = ev.vehicle == Some(DepotVehicle::AqueousMicellarEmulsion);
                let fast_f = if is_micellar { 0.55 } else { 0.28 };
                let k_fast = if is_micellar { 0.30 } else { 0.055 } * size_mod;
                let k_slow = if ev.compound == CompoundId::T {
                    0.016
                } else {
                    0.0085
                } * size_mod;
                let g = fast_f
                    * unit_hypoexponential_kernel(&[k_fast, 0.05, 0.35, k_sys], tau)
                    + (1.0 - fast_f)
                        * unit_hypoexponential_kernel(&[k_slow, 0.05, 0.35, k_sys], tau);
                return unit_scale_ng_dl_h * 0.82 * g;
            }
            let Some(spec) = t_injectable_spec(ev.compound) else {
                return 0.0;
            };
            let veh = ev.vehicle.unwrap_or(spec.default_vehicle);
            let derived_vol_ml = ev.injection_volume_ml.or_else(|| {
                ev.concentration_mg_ml
                    .filter(|&c| c > 0.0)
                    .map(|c| ev.dose_mg / c)
            });
            let sc_factor = if ev.route == AdministrationRoute::InjectionSc {
                0.62
            } else {
                1.0
            };
            let ba = ev.benzyl_alcohol_fraction.unwrap_or(0.02).clamp(0.0, 0.20);
            let bb = ev.benzyl_benzoate_fraction.unwrap_or(0.15).clamp(0.0, 0.50);
            let cosolvent_boost = 1.0 + 1.5 * (ba - 0.02).max(0.0) + 0.45 * (bb - 0.15).max(0.0);
            let mod_factor = veh.rate_factor_relative_to(spec.default_vehicle)
                * site_perfusion_factor(ev.injection_site, ev.route)
                * depot_volume_factor(derived_vol_ml, 1.0)
                * sc_factor;
            let fast_f = (spec.fast_fraction * cosolvent_boost.min(1.30)).min(0.95);
            let g = fast_f
                * unit_hypoexponential_kernel(
                    &[
                        spec.k_depot_fast * mod_factor * cosolvent_boost,
                        spec.k_lymphatic,
                        spec.k_hydrolysis,
                        k_sys,
                    ],
                    tau,
                )
                + (1.0 - fast_f)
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
