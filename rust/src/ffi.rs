//! C-ABI exported entrypoints (`#[no_mangle] pub extern "C"`) matching `include/openhrt_pk.h`.
//!
//! All structs and parameters use strictly fixed-width C primitives (`u8`, `i8`, `i32`, `u32`,
//! `u64`, `usize`, `f64`). Every entrypoint is wrapped in `std::panic::catch_unwind` to guarantee
//! zero undefined behavior across the FFI boundary.

use std::panic::{catch_unwind, AssertUnwindSafe};

use crate::adjuncts::{evaluate_bicalutamide_ng_ml, evaluate_cpa_oral_ng_ml, BicalutamideEnantiomers};
use crate::calibration::calibrate_personal_pk;
use crate::math::{halton_sequence, inverse_standard_normal_cdf, unit_hypoexponential_kernel};
use crate::shbg::{solve_competitive_steroid_binding, MultiLigandBindingResult};
use crate::uncertainty::{
    compute_prediction_intervals, lognormal_band_from_moments, LogNormalQuantileBand,
};
use crate::{
    simulate_multi_drug_pk, AdministrationRoute, AssayPlatform, CalibrationResult, CompoundId,
    DepotVehicle, DoseEvent, EstradiolQuantilePoint, HepaticImpairment, InjectionSite,
    LabObservation, MucosalLiningType, PatientProfile, PredictionIntervalOptions,
    RectalPlacementDepth, SalivaFlow, SimulationOptions, SkinApplicationSite, SuppositoryBase,
    TimePointState, TopicalCoApplication, TransdermalVehicleBase, UncertaintyEngineMethod,
};

pub const OPENHRT_OK: i32 = 0;
pub const OPENHRT_ERR_INVALID_INPUT: i32 = -1;
pub const OPENHRT_ERR_PANIC: i32 = -2;
pub const OPENHRT_ROUTE_BUCKET_COUNT: usize = 8;

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtPatientProfileC {
    pub body_weight_kg: f64,
    pub age_years: f64,
    pub albumin_g_l: f64,
    pub baseline_shbg_nmol_l: f64,
    pub endogenous_e2_pg_ml: f64,
    pub endogenous_t_ng_dl: f64,
    pub hepatic_impairment: u8,
}

impl OpenHrtPatientProfileC {
    pub(crate) fn to_rust(self) -> PatientProfile {
        PatientProfile {
            body_weight_kg: self.body_weight_kg,
            age_years: if self.age_years > 0.0 {
                Some(self.age_years)
            } else {
                None
            },
            albumin_g_l: if self.albumin_g_l > 0.0 {
                Some(self.albumin_g_l)
            } else {
                None
            },
            baseline_shbg_nmol_l: if self.baseline_shbg_nmol_l > 0.0 {
                Some(self.baseline_shbg_nmol_l)
            } else {
                None
            },
            endogenous_e2_pg_ml: Some(self.endogenous_e2_pg_ml.max(0.0)),
            endogenous_t_ng_dl: Some(self.endogenous_t_ng_dl.max(0.0)),
            hepatic_impairment: match self.hepatic_impairment {
                1 => HepaticImpairment::MildModerate,
                2 => HepaticImpairment::Severe,
                _ => HepaticImpairment::None,
            },
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtDoseEventC {
    pub id_num: u64,
    pub time_hours: f64,
    pub compound: u8,
    pub route: u8,
    pub dose_mg: f64,
    pub vehicle: u8,
    pub injection_site: u8,
    pub injection_volume_ml: f64,
    pub benzyl_alcohol_fraction: f64,
    pub benzyl_benzoate_fraction: f64,
    pub with_food: i8, // -1 = unset, 0 = false, 1 = true
    pub sublingual_hold_minutes: f64,
    pub saliva_flow: u8,
    pub skin_site: u8,
    pub area_cm2: f64,
    pub wash_after_hours: f64,
    pub co_application: u8,
    pub patch_release_ug_per_day: f64,
    pub patch_id_num: u64,
    // v1.1.0 compounded formulation extensions (0 = unset/default)
    pub concentration_mg_ml: f64,
    pub crystal_particle_um: f64,
    pub gel_concentration_pct: f64,
    pub retention_hours: f64,
    pub transdermal_base: u8,
    pub suppository_base: u8,
    pub rectal_depth: u8,
    pub mucosal_lining: u8,
}

impl OpenHrtDoseEventC {
    pub(crate) fn to_rust(self) -> DoseEvent {
        let compound = match self.compound {
            0 => CompoundId::E2,
            1 => CompoundId::EB,
            2 => CompoundId::EV,
            3 => CompoundId::EC,
            4 => CompoundId::EEn,
            5 => CompoundId::EU,
            6 => CompoundId::T,
            7 => CompoundId::TC,
            8 => CompoundId::TE,
            9 => CompoundId::TU,
            10 => CompoundId::CPA,
            11 => CompoundId::BICA,
            12 => CompoundId::SPIRO,
            13 => CompoundId::P4,
            14 => CompoundId::FIN,
            15 => CompoundId::DUT,
            16 => CompoundId::LEUP,
            17 => CompoundId::TRIP,
            _ => CompoundId::E2,
        };
        let route = match self.route {
            0 => AdministrationRoute::InjectionIm,
            1 => AdministrationRoute::InjectionSc,
            2 => AdministrationRoute::Oral,
            3 => AdministrationRoute::Sublingual,
            4 => AdministrationRoute::Buccal,
            5 => AdministrationRoute::TransdermalGel,
            6 => AdministrationRoute::TransdermalPatch,
            7 => AdministrationRoute::PatchRemove,
            8 => AdministrationRoute::SubcutaneousPellet,
            9 => AdministrationRoute::Rectal,
            10 => AdministrationRoute::Vaginal,
            11 => AdministrationRoute::Nasal,
            _ => AdministrationRoute::Oral,
        };
        let vehicle = match self.vehicle {
            1 => Some(DepotVehicle::CottonseedOil),
            2 => Some(DepotVehicle::CastorOil),
            3 => Some(DepotVehicle::PeanutSunflowerOil),
            4 => Some(DepotVehicle::MctOil),
            5 => Some(DepotVehicle::AqueousMicrocrystal),
            6 => Some(DepotVehicle::SesameOil),
            7 => Some(DepotVehicle::GrapeseedOil),
            8 => Some(DepotVehicle::OliveOil),
            9 => Some(DepotVehicle::EthylOleate),
            10 => Some(DepotVehicle::AqueousCyclodextrin),
            11 => Some(DepotVehicle::AqueousMicellarEmulsion),
            _ => None,
        };
        let injection_site = match self.injection_site {
            1 => Some(InjectionSite::Gluteal),
            2 => Some(InjectionSite::VastusLateralis),
            3 => Some(InjectionSite::Deltoid),
            4 => Some(InjectionSite::AbdominalSc),
            _ => None,
        };
        let skin_site = match self.skin_site {
            1 => Some(SkinApplicationSite::Forearm),
            2 => Some(SkinApplicationSite::Abdomen),
            3 => Some(SkinApplicationSite::Thigh),
            4 => Some(SkinApplicationSite::Axilla),
            5 => Some(SkinApplicationSite::ScrotalGenital),
            _ => None,
        };
        let co_application = match self.co_application {
            1 => Some(TopicalCoApplication::ChemicalSunscreen),
            2 => Some(TopicalCoApplication::OcclusiveMoisturizer),
            _ => None,
        };
        let saliva_flow = match self.saliva_flow {
            1 => Some(SalivaFlow::Low),
            2 => Some(SalivaFlow::High),
            _ => Some(SalivaFlow::Normal),
        };
        DoseEvent {
            id: format!("ev_{}", self.id_num),
            time_hours: self.time_hours,
            compound,
            route,
            dose_mg: self.dose_mg,
            vehicle,
            injection_site,
            injection_volume_ml: if self.injection_volume_ml > 0.0 {
                Some(self.injection_volume_ml)
            } else {
                None
            },
            benzyl_alcohol_fraction: if self.benzyl_alcohol_fraction >= 0.0 {
                Some(self.benzyl_alcohol_fraction)
            } else {
                None
            },
            benzyl_benzoate_fraction: if self.benzyl_benzoate_fraction >= 0.0 {
                Some(self.benzyl_benzoate_fraction)
            } else {
                None
            },
            concentration_mg_ml: if self.concentration_mg_ml > 0.0 {
                Some(self.concentration_mg_ml)
            } else {
                None
            },
            crystal_particle_um: if self.crystal_particle_um > 0.0 {
                Some(self.crystal_particle_um)
            } else {
                None
            },
            with_food: match self.with_food {
                0 => Some(false),
                1 => Some(true),
                _ => None,
            },
            sublingual_hold_minutes: if self.sublingual_hold_minutes > 0.0 {
                Some(self.sublingual_hold_minutes)
            } else {
                None
            },
            saliva_flow,
            skin_site,
            area_cm2: if self.area_cm2 > 0.0 {
                Some(self.area_cm2)
            } else {
                None
            },
            wash_after_hours: if self.wash_after_hours >= 0.0 {
                Some(self.wash_after_hours)
            } else {
                None
            },
            co_application,
            transdermal_base: match self.transdermal_base {
                1 => Some(TransdermalVehicleBase::HydroalcoholicCarbomer),
                2 => Some(TransdermalVehicleBase::PropyleneGlycolGel),
                3 => Some(TransdermalVehicleBase::IpmEnhancedGel),
                4 => Some(TransdermalVehicleBase::TerpeneOleicGel),
                5 => Some(TransdermalVehicleBase::TranscutolGel),
                6 => Some(TransdermalVehicleBase::CreamEmulsion),
                7 => Some(TransdermalVehicleBase::OctisalateSpray),
                _ => None,
            },
            gel_concentration_pct: if self.gel_concentration_pct > 0.0 {
                Some(self.gel_concentration_pct)
            } else {
                None
            },
            patch_release_ug_per_day: if self.patch_release_ug_per_day > 0.0 {
                Some(self.patch_release_ug_per_day)
            } else {
                None
            },
            patch_id: if self.patch_id_num > 0 {
                Some(format!("p_{}", self.patch_id_num))
            } else {
                None
            },
            suppository_base: match self.suppository_base {
                1 => Some(SuppositoryBase::HardFatWitepsol),
                2 => Some(SuppositoryBase::CocoaButter),
                3 => Some(SuppositoryBase::EmulsifyingFat),
                4 => Some(SuppositoryBase::OilSoftgelCapsule),
                5 => Some(SuppositoryBase::PegMacrogol),
                _ => None,
            },
            rectal_depth: match self.rectal_depth {
                1 => Some(RectalPlacementDepth::LowerMiddle),
                2 => Some(RectalPlacementDepth::UpperPortal),
                _ => None,
            },
            retention_hours: if self.retention_hours > 0.0 {
                Some(self.retention_hours)
            } else {
                None
            },
            mucosal_lining: match self.mucosal_lining {
                1 => Some(MucosalLiningType::NativeMucosa),
                2 => Some(MucosalLiningType::KeratinizedLining),
                3 => Some(MucosalLiningType::ColonicLining),
                _ => None,
            },
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtLabObservationC {
    pub id_num: u64,
    pub time_hours: f64,
    pub measured_value: f64,
    pub assay: u8,
    pub draw_time_uncertainty_hours: f64,
    pub biotin_within_48h: u8,
}

impl OpenHrtLabObservationC {
    pub(crate) fn to_rust(self) -> LabObservation {
        LabObservation {
            id: format!("lab_{}", self.id_num),
            time_hours: self.time_hours,
            measured_value: self.measured_value,
            assay: match self.assay {
                0 => AssayPlatform::LcMsMs,
                1 => AssayPlatform::RocheElecsysIii,
                2 => AssayPlatform::BeckmanAccessSensitive,
                3 => AssayPlatform::BeckmanAccessLegacy,
                _ => AssayPlatform::UnknownImmunoassay,
            },
            draw_time_uncertainty_hours: if self.draw_time_uncertainty_hours > 0.0 {
                Some(self.draw_time_uncertainty_hours)
            } else {
                None
            },
            biotin_within_48h: Some(self.biotin_within_48h != 0),
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtTimePointStateC {
    pub time_hours: f64,
    pub estradiol_pg_ml: f64,
    pub free_estradiol_pg_ml: f64,
    pub free_estradiol_pct: f64,
    pub estrone_pg_ml: f64,
    pub testosterone_ng_dl: f64,
    pub free_testosterone_ng_dl: f64,
    pub dht_suppression_pct: f64,
    pub shbg_nmol_l: f64,
    pub cpa_ng_ml: f64,
    pub bicalutamide_active_r_ng_ml: f64,
    pub bicalutamide_inactive_s_ng_ml: f64,
    pub spiro_parent_ng_ml: f64,
    pub spiro_7alpha_tms_ng_ml: f64,
    pub spiro_canrenone_ng_ml: f64,
    pub spiro_active_eq_ng_ml: f64,
    pub progesterone_ng_ml: f64,
    pub allopregnanolone_index: f64,
    pub finasteride_ng_ml: f64,
    pub dutasteride_ng_ml: f64,
    pub gnrh_peptide_ng_ml: f64,
    pub gnrh_hpg_factor: f64,
}

impl From<&TimePointState> for OpenHrtTimePointStateC {
    fn from(s: &TimePointState) -> Self {
        Self {
            time_hours: s.time_hours,
            estradiol_pg_ml: s.estradiol_pg_ml,
            free_estradiol_pg_ml: s.free_estradiol_pg_ml,
            free_estradiol_pct: s.free_estradiol_pct,
            estrone_pg_ml: s.estrone_pg_ml,
            testosterone_ng_dl: s.testosterone_ng_dl,
            free_testosterone_ng_dl: s.free_testosterone_ng_dl,
            dht_suppression_pct: s.dht_suppression_pct,
            shbg_nmol_l: s.shbg_nmol_l,
            cpa_ng_ml: s.cpa_ng_ml,
            bicalutamide_active_r_ng_ml: s.bicalutamide_active_r_ng_ml,
            bicalutamide_inactive_s_ng_ml: s.bicalutamide_inactive_s_ng_ml,
            spiro_parent_ng_ml: s.spiro_parent_ng_ml,
            spiro_7alpha_tms_ng_ml: s.spiro_7alpha_tms_ng_ml,
            spiro_canrenone_ng_ml: s.spiro_canrenone_ng_ml,
            spiro_active_eq_ng_ml: s.spiro_active_eq_ng_ml,
            progesterone_ng_ml: s.progesterone_ng_ml,
            allopregnanolone_index: s.allopregnanolone_index,
            finasteride_ng_ml: s.finasteride_ng_ml,
            dutasteride_ng_ml: s.dutasteride_ng_ml,
            gnrh_peptide_ng_ml: s.gnrh_peptide_ng_ml,
            gnrh_hpg_factor: s.gnrh_hpg_factor,
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtRouteCalibrationC {
    pub bucket: u8,
    pub amplitude_scale: f64,
    pub absorption_rate_scale: f64,
    pub log_amplitude_sd: f64,
    pub phase_identifiable: u8,
    pub effective_lab_count: u32,
    pub peak_mult_lo: f64,
    pub peak_mult_hi: f64,
}

impl OpenHrtRouteCalibrationC {
    const fn zeroed() -> Self {
        Self {
            bucket: 0,
            amplitude_scale: 1.0,
            absorption_rate_scale: 1.0,
            log_amplitude_sd: 0.35,
            phase_identifiable: 0,
            effective_lab_count: 0,
            peak_mult_lo: 1.0,
            peak_mult_hi: 1.0,
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtCalibrationResultC {
    pub status: i32,
    pub warning_count: u32,
    pub log_marginal_penalty: f64,
    pub estimates: [OpenHrtRouteCalibrationC; OPENHRT_ROUTE_BUCKET_COUNT],
}

impl OpenHrtCalibrationResultC {
    const fn err(status: i32) -> Self {
        Self {
            status,
            warning_count: 0,
            log_marginal_penalty: 0.0,
            estimates: [OpenHrtRouteCalibrationC::zeroed(); OPENHRT_ROUTE_BUCKET_COUNT],
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct OpenHrtQuantilePointC {
    pub time_hours: f64,
    pub p05_pg_ml: f64,
    pub p25_pg_ml: f64,
    pub p50_pg_ml: f64,
    pub p75_pg_ml: f64,
    pub p95_pg_ml: f64,
    pub mean_pg_ml: f64,
    pub geometric_cv_pct: f64,
    pub prob_in_target_window: f64,
    pub prob_supraphysiologic: f64,
}

impl From<&EstradiolQuantilePoint> for OpenHrtQuantilePointC {
    fn from(p: &EstradiolQuantilePoint) -> Self {
        Self {
            time_hours: p.time_hours,
            p05_pg_ml: p.p05_pg_ml,
            p25_pg_ml: p.p25_pg_ml,
            p50_pg_ml: p.p50_pg_ml,
            p75_pg_ml: p.p75_pg_ml,
            p95_pg_ml: p.p95_pg_ml,
            mean_pg_ml: p.mean_pg_ml,
            geometric_cv_pct: p.geometric_cv_pct,
            prob_in_target_window: p.prob_in_target_window,
            prob_supraphysiologic: p.prob_supraphysiologic,
        }
    }
}

#[repr(C)]
pub struct OpenHrtSimBufferC {
    pub status: i32,
    pub cpa_risk_tier: u8,
    pub ptr: *mut OpenHrtTimePointStateC,
    pub len: usize,
    pub cap: usize,
    pub cumulative_cpa_grams: f64,
}

impl OpenHrtSimBufferC {
    const fn err(status: i32) -> Self {
        Self {
            status,
            cpa_risk_tier: 0,
            ptr: core::ptr::null_mut(),
            len: 0,
            cap: 0,
            cumulative_cpa_grams: 0.0,
        }
    }
}

#[repr(C)]
pub struct OpenHrtQuantileBufferC {
    pub status: i32,
    pub is_posterior_calibrated: u8,
    pub sample_count: u32,
    pub ptr: *mut OpenHrtQuantilePointC,
    pub len: usize,
    pub cap: usize,
}

impl OpenHrtQuantileBufferC {
    const fn err(status: i32) -> Self {
        Self {
            status,
            is_posterior_calibrated: 0,
            sample_count: 0,
            ptr: core::ptr::null_mut(),
            len: 0,
            cap: 0,
        }
    }
}

#[no_mangle]
pub extern "C" fn openhrt_solve_steroid_binding(
    total_e2_pg_ml: f64,
    total_t_ng_dl: f64,
    shbg_nmol_l: f64,
    albumin_g_l: f64,
    dht_suppression_pct: f64,
) -> MultiLigandBindingResult {
    catch_unwind(|| {
        solve_competitive_steroid_binding(
            total_e2_pg_ml,
            total_t_ng_dl,
            shbg_nmol_l,
            albumin_g_l,
            dht_suppression_pct,
        )
    })
    .unwrap_or(MultiLigandBindingResult {
        free_e2_pg_ml: 0.0,
        free_e2_pct: 0.0,
        non_shbg_e2_fraction: 0.0,
        free_t_ng_dl: 0.0,
        free_t_pct: 0.0,
    })
}

#[no_mangle]
pub extern "C" fn openhrt_eval_cpa_oral_ng_ml(
    dose_mg: f64,
    tau_hours: f64,
    body_weight_kg: f64,
) -> f64 {
    catch_unwind(|| evaluate_cpa_oral_ng_ml(dose_mg, tau_hours, body_weight_kg)).unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_eval_bicalutamide_ng_ml(
    racemic_dose_mg: f64,
    tau_hours: f64,
    body_weight_kg: f64,
    severe_hepatic_impairment: u8,
) -> BicalutamideEnantiomers {
    catch_unwind(|| {
        let hep = if severe_hepatic_impairment != 0 {
            HepaticImpairment::Severe
        } else {
            HepaticImpairment::None
        };
        evaluate_bicalutamide_ng_ml(racemic_dose_mg, tau_hours, body_weight_kg, hep)
    })
    .unwrap_or(BicalutamideEnantiomers {
        active_r_ng_ml: 0.0,
        inactive_s_ng_ml: 0.0,
    })
}

#[no_mangle]
pub extern "C" fn openhrt_hypoexp4_conc(
    active_dose_mg: f64,
    bioavailability: f64,
    clearance_l_per_h: f64,
    k1: f64,
    k2: f64,
    k3: f64,
    k4: f64,
    tau_hours: f64,
    unit_scale: f64,
) -> f64 {
    catch_unwind(|| {
        if active_dose_mg <= 0.0 || clearance_l_per_h <= 0.0 || tau_hours <= 0.0 {
            return 0.0;
        }
        let f_clamped = bioavailability.clamp(0.0, 1.0);
        let g = unit_hypoexponential_kernel(&[k1, k2, k3, k4], tau_hours);
        ((active_dose_mg * f_clamped * unit_scale) / clearance_l_per_h) * g
    })
    .unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_halton_sequence(index_one_based: u32, base: u32) -> f64 {
    catch_unwind(|| halton_sequence(index_one_based, base)).unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_inv_standard_normal_cdf(p_input: f64) -> f64 {
    catch_unwind(|| inverse_standard_normal_cdf(p_input)).unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_lognormal_band_from_moments(
    mu_log: f64,
    var_log: f64,
) -> LogNormalQuantileBand {
    catch_unwind(|| lognormal_band_from_moments(mu_log, var_log)).unwrap_or(
        LogNormalQuantileBand {
            p05: 0.0,
            p25: 0.0,
            p50: 0.0,
            p75: 0.0,
            p95: 0.0,
            mean: 0.0,
            geometric_cv_pct: 0.0,
        },
    )
}

/// # Safety
/// `events_ptr` must point to `events_len` valid `OpenHrtDoseEventC` structs when `events_len > 0`.
#[no_mangle]
pub unsafe extern "C" fn openhrt_simulate_multi_drug_pk(
    events_ptr: *const OpenHrtDoseEventC,
    events_len: usize,
    profile: OpenHrtPatientProfileC,
    start_time_hours: f64,
    end_time_hours: f64,
    max_grid_steps: u32,
) -> OpenHrtSimBufferC {
    if events_len > 0 && events_ptr.is_null() {
        return OpenHrtSimBufferC::err(OPENHRT_ERR_INVALID_INPUT);
    }
    catch_unwind(AssertUnwindSafe(|| {
        let events: Vec<DoseEvent> = if events_len == 0 {
            Vec::new()
        } else {
            let slice = core::slice::from_raw_parts(events_ptr, events_len);
            slice.iter().map(|e| e.to_rust()).collect()
        };
        let summary = simulate_multi_drug_pk(
            &events,
            &profile.to_rust(),
            &SimulationOptions {
                start_time_hours: Some(start_time_hours),
                end_time_hours: Some(end_time_hours),
                max_grid_steps: if max_grid_steps > 0 {
                    Some(max_grid_steps as usize)
                } else {
                    None
                },
                calibration: None,
            },
        );
        let mut out: Vec<OpenHrtTimePointStateC> = summary
            .timeline
            .iter()
            .map(OpenHrtTimePointStateC::from)
            .collect();
        let ptr = out.as_mut_ptr();
        let len = out.len();
        let cap = out.capacity();
        core::mem::forget(out);
        OpenHrtSimBufferC {
            status: OPENHRT_OK,
            cpa_risk_tier: summary.cpa_meningioma_risk_tier as u8,
            ptr,
            len,
            cap,
            cumulative_cpa_grams: summary.cumulative_cpa_grams,
        }
    }))
    .unwrap_or(OpenHrtSimBufferC::err(OPENHRT_ERR_PANIC))
}

/// # Safety
/// `buf` must have been returned by `openhrt_simulate_multi_drug_pk` and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn openhrt_free_sim_buffer(buf: OpenHrtSimBufferC) {
    let _ = catch_unwind(AssertUnwindSafe(|| {
        if !buf.ptr.is_null() && buf.cap > 0 && buf.len <= buf.cap {
            drop(Vec::from_raw_parts(buf.ptr, buf.len, buf.cap));
        }
    }));
}

/// # Safety
/// `events_ptr` and `labs_ptr` must be valid for their respective lengths when non-zero.
#[no_mangle]
pub unsafe extern "C" fn openhrt_calibrate_personal_pk(
    events_ptr: *const OpenHrtDoseEventC,
    events_len: usize,
    labs_ptr: *const OpenHrtLabObservationC,
    labs_len: usize,
    profile: OpenHrtPatientProfileC,
) -> OpenHrtCalibrationResultC {
    if (events_len > 0 && events_ptr.is_null()) || (labs_len > 0 && labs_ptr.is_null()) {
        return OpenHrtCalibrationResultC::err(OPENHRT_ERR_INVALID_INPUT);
    }
    catch_unwind(AssertUnwindSafe(|| {
        let events: Vec<DoseEvent> = if events_len == 0 {
            Vec::new()
        } else {
            core::slice::from_raw_parts(events_ptr, events_len)
                .iter()
                .map(|e| e.to_rust())
                .collect()
        };
        let labs: Vec<LabObservation> = if labs_len == 0 {
            Vec::new()
        } else {
            core::slice::from_raw_parts(labs_ptr, labs_len)
                .iter()
                .map(|l| l.to_rust())
                .collect()
        };
        let res: CalibrationResult = calibrate_personal_pk(&events, &labs, &profile.to_rust());
        let mut estimates = [OpenHrtRouteCalibrationC::zeroed(); OPENHRT_ROUTE_BUCKET_COUNT];
        for (i, est) in res.estimates.iter().enumerate() {
            estimates[i] = OpenHrtRouteCalibrationC {
                bucket: est.bucket as u8,
                amplitude_scale: est.amplitude_scale,
                absorption_rate_scale: est.absorption_rate_scale,
                log_amplitude_sd: est.log_amplitude_sd,
                phase_identifiable: u8::from(est.phase_identifiable),
                effective_lab_count: est.effective_lab_count as u32,
                peak_mult_lo: est.unidentifiable_peak_multiplier_bounds[0],
                peak_mult_hi: est.unidentifiable_peak_multiplier_bounds[1],
            };
        }
        OpenHrtCalibrationResultC {
            status: OPENHRT_OK,
            warning_count: res.warnings.len() as u32,
            log_marginal_penalty: res.log_marginal_penalty,
            estimates,
        }
    }))
    .unwrap_or(OpenHrtCalibrationResultC::err(OPENHRT_ERR_PANIC))
}

/// # Safety
/// `events_ptr` must point to `events_len` valid `OpenHrtDoseEventC` structs when `events_len > 0`.
#[no_mangle]
pub unsafe extern "C" fn openhrt_compute_prediction_intervals(
    events_ptr: *const OpenHrtDoseEventC,
    events_len: usize,
    profile: OpenHrtPatientProfileC,
    start_time_hours: f64,
    end_time_hours: f64,
    method: u8,
    qmc_sample_count: u32,
) -> OpenHrtQuantileBufferC {
    if events_len > 0 && events_ptr.is_null() {
        return OpenHrtQuantileBufferC::err(OPENHRT_ERR_INVALID_INPUT);
    }
    catch_unwind(AssertUnwindSafe(|| {
        let events: Vec<DoseEvent> = if events_len == 0 {
            Vec::new()
        } else {
            core::slice::from_raw_parts(events_ptr, events_len)
                .iter()
                .map(|e| e.to_rust())
                .collect()
        };
        let opts = PredictionIntervalOptions {
            start_time_hours: Some(start_time_hours),
            end_time_hours: Some(end_time_hours),
            max_grid_steps: Some(600),
            method: if method == 0 {
                UncertaintyEngineMethod::UnscentedUt
            } else {
                UncertaintyEngineMethod::QuasiMonteCarlo
            },
            qmc_sample_count: if qmc_sample_count > 0 {
                Some(qmc_sample_count as usize)
            } else {
                None
            },
            calibration: None,
            target_window_pg_ml: [100.0, 200.0],
            supraphysiologic_threshold_pg_ml: 300.0,
        };
        let summary = compute_prediction_intervals(&events, &profile.to_rust(), &opts);
        let mut out: Vec<OpenHrtQuantilePointC> = summary
            .points
            .iter()
            .map(OpenHrtQuantilePointC::from)
            .collect();
        let ptr = out.as_mut_ptr();
        let len = out.len();
        let cap = out.capacity();
        core::mem::forget(out);
        OpenHrtQuantileBufferC {
            status: OPENHRT_OK,
            is_posterior_calibrated: u8::from(summary.is_posterior_calibrated),
            sample_count: summary.sample_count as u32,
            ptr,
            len,
            cap,
        }
    }))
    .unwrap_or(OpenHrtQuantileBufferC::err(OPENHRT_ERR_PANIC))
}

/// # Safety
/// `buf` must have been returned by `openhrt_compute_prediction_intervals` and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn openhrt_free_quantile_buffer(buf: OpenHrtQuantileBufferC) {
    let _ = catch_unwind(AssertUnwindSafe(|| {
        if !buf.ptr.is_null() && buf.cap > 0 && buf.len <= buf.cap {
            drop(Vec::from_raw_parts(buf.ptr, buf.len, buf.cap));
        }
    }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::{align_of, offset_of, size_of};

    #[test]
    fn ffi_repr_c_layout_invariants() {
        assert_eq!(align_of::<MultiLigandBindingResult>(), 8);
        assert_eq!(size_of::<MultiLigandBindingResult>(), 40);
        assert_eq!(offset_of!(MultiLigandBindingResult, free_t_pct), 32);

        assert_eq!(align_of::<BicalutamideEnantiomers>(), 8);
        assert_eq!(size_of::<BicalutamideEnantiomers>(), 16);

        assert_eq!(align_of::<LogNormalQuantileBand>(), 8);
        assert_eq!(size_of::<LogNormalQuantileBand>(), 56);

        assert_eq!(align_of::<OpenHrtPatientProfileC>(), 8);
        assert_eq!(offset_of!(OpenHrtPatientProfileC, hepatic_impairment), 48);
        assert_eq!(size_of::<OpenHrtPatientProfileC>(), 56);

        assert_eq!(align_of::<OpenHrtDoseEventC>(), 8);
        assert_eq!(offset_of!(OpenHrtDoseEventC, time_hours), 8);
        assert_eq!(offset_of!(OpenHrtDoseEventC, compound), 16);
        assert_eq!(offset_of!(OpenHrtDoseEventC, route), 17);
        assert_eq!(offset_of!(OpenHrtDoseEventC, dose_mg), 24);
        assert_eq!(offset_of!(OpenHrtDoseEventC, patch_id_num), 120);
        assert_eq!(offset_of!(OpenHrtDoseEventC, concentration_mg_ml), 128);
        assert_eq!(offset_of!(OpenHrtDoseEventC, transdermal_base), 160);
        assert_eq!(size_of::<OpenHrtDoseEventC>(), 168);

        assert_eq!(align_of::<OpenHrtLabObservationC>(), 8);
        assert_eq!(size_of::<OpenHrtLabObservationC>(), 48);

        assert_eq!(align_of::<OpenHrtTimePointStateC>(), 8);
        assert_eq!(size_of::<OpenHrtTimePointStateC>(), 22 * 8);

        assert_eq!(align_of::<OpenHrtRouteCalibrationC>(), 8);
        assert_eq!(offset_of!(OpenHrtRouteCalibrationC, peak_mult_lo), 40);
        assert_eq!(size_of::<OpenHrtRouteCalibrationC>(), 56);

        assert_eq!(align_of::<OpenHrtCalibrationResultC>(), 8);
        assert_eq!(offset_of!(OpenHrtCalibrationResultC, warning_count), 4);
        assert_eq!(offset_of!(OpenHrtCalibrationResultC, log_marginal_penalty), 8);
        assert_eq!(offset_of!(OpenHrtCalibrationResultC, estimates), 16);
        assert_eq!(size_of::<OpenHrtCalibrationResultC>(), 16 + 8 * 56);

        assert_eq!(align_of::<OpenHrtQuantilePointC>(), 8);
        assert_eq!(size_of::<OpenHrtQuantilePointC>(), 10 * 8);

        assert_eq!(offset_of!(OpenHrtSimBufferC, status), 0);
        assert_eq!(offset_of!(OpenHrtSimBufferC, cpa_risk_tier), 4);
        assert_eq!(offset_of!(OpenHrtQuantileBufferC, status), 0);
        assert_eq!(offset_of!(OpenHrtQuantileBufferC, is_posterior_calibrated), 4);
    }

    #[test]
    fn ffi_null_pointer_and_round_trip_safety() {
        let profile = OpenHrtPatientProfileC {
            body_weight_kg: 70.0,
            age_years: 26.0,
            albumin_g_l: 43.0,
            baseline_shbg_nmol_l: 45.0,
            endogenous_e2_pg_ml: 0.0,
            endogenous_t_ng_dl: 0.0,
            hepatic_impairment: 0,
        };
        unsafe {
            let bad_sim =
                openhrt_simulate_multi_drug_pk(core::ptr::null(), 1, profile, 0.0, 24.0, 100);
            assert_eq!(bad_sim.status, OPENHRT_ERR_INVALID_INPUT);
            assert!(bad_sim.ptr.is_null());

            let bad_cal = openhrt_calibrate_personal_pk(
                core::ptr::null(),
                1,
                core::ptr::null(),
                0,
                profile,
            );
            assert_eq!(bad_cal.status, OPENHRT_ERR_INVALID_INPUT);

            let bad_pi = openhrt_compute_prediction_intervals(
                core::ptr::null(),
                1,
                profile,
                0.0,
                24.0,
                0,
                64,
            );
            assert_eq!(bad_pi.status, OPENHRT_ERR_INVALID_INPUT);

            let ev = OpenHrtDoseEventC {
                id_num: 1,
                time_hours: 0.0,
                compound: 2, // EV
                route: 0,    // IM
                dose_mg: 5.0,
                vehicle: 6, // sesame_oil
                injection_site: 0,
                injection_volume_ml: 0.0,
                benzyl_alcohol_fraction: -1.0,
                benzyl_benzoate_fraction: -1.0,
                with_food: -1,
                sublingual_hold_minutes: 0.0,
                saliva_flow: 0,
                skin_site: 0,
                area_cm2: 0.0,
                wash_after_hours: -1.0,
                co_application: 0,
                patch_release_ug_per_day: 0.0,
                patch_id_num: 0,
                concentration_mg_ml: 0.0,
                crystal_particle_um: 0.0,
                gel_concentration_pct: 0.0,
                retention_hours: 0.0,
                transdermal_base: 0,
                suppository_base: 0,
                rectal_depth: 0,
                mucosal_lining: 0,
            };
            let sim = openhrt_simulate_multi_drug_pk(&ev, 1, profile, 0.0, 168.0, 300);
            assert_eq!(sim.status, OPENHRT_OK);
            assert!(sim.len > 0 && !sim.ptr.is_null());
            openhrt_free_sim_buffer(sim);

            let pi = openhrt_compute_prediction_intervals(&ev, 1, profile, 0.0, 168.0, 0, 64);
            assert_eq!(pi.status, OPENHRT_OK);
            assert!(pi.len > 0 && !pi.ptr.is_null());
            openhrt_free_quantile_buffer(pi);
        }

        let bica = openhrt_eval_bicalutamide_ng_ml(50.0, 24.0, 70.0, 0);
        assert!(bica.active_r_ng_ml > 0.0);
    }
}
