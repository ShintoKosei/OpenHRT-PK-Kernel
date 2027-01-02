//! C-ABI exported entrypoints (`#[no_mangle] pub extern "C"`) matching `include/openhrt_pk.h`.
//!
//! All structs and parameters use strictly fixed-width C primitives (`u8`, `i8`, `i32`, `i64`,
//! `u32`, `u64`, `usize`, `f64`). Every entrypoint enforces fail-closed domain & enum validation
//! (`OPENHRT_ERR_INVALID_INPUT`) with zero silent enum fallback, and is wrapped in
//! `std::panic::catch_unwind` to guarantee zero undefined behavior across the FFI boundary.

use std::panic::{catch_unwind, AssertUnwindSafe};

use crate::adjuncts::{
    evaluate_bicalutamide_ng_ml, evaluate_cpa_oral_ng_ml, BicalutamideEnantiomers,
};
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

#[inline]
fn decode_optional_positive_f64(v: f64, max_bound: f64) -> Result<Option<f64>, i32> {
    if !v.is_finite() || v < 0.0 || v > max_bound {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if v > 0.0 {
        Ok(Some(v))
    } else {
        Ok(None)
    }
}

#[inline]
fn decode_optional_minus_one_fraction(v: f64) -> Result<Option<f64>, i32> {
    if !v.is_finite() {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if v == -1.0 {
        Ok(None)
    } else if (0.0..=1.0).contains(&v) {
        Ok(Some(v))
    } else {
        Err(OPENHRT_ERR_INVALID_INPUT)
    }
}

#[inline]
fn decode_optional_minus_one_nonneg(v: f64, max_bound: f64) -> Result<Option<f64>, i32> {
    if !v.is_finite() {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if v == -1.0 {
        Ok(None)
    } else if v >= 0.0 && v <= max_bound {
        Ok(Some(v))
    } else {
        Err(OPENHRT_ERR_INVALID_INPUT)
    }
}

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
    pub(crate) fn try_to_rust(self) -> Result<PatientProfile, i32> {
        if !self.body_weight_kg.is_finite()
            || self.body_weight_kg <= 0.0
            || self.body_weight_kg > 500.0
        {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        let age_years = decode_optional_positive_f64(self.age_years, 130.0)?;
        let albumin_g_l = decode_optional_positive_f64(self.albumin_g_l, 120.0)?;
        let baseline_shbg_nmol_l = decode_optional_positive_f64(self.baseline_shbg_nmol_l, 1000.0)?;

        if !self.endogenous_e2_pg_ml.is_finite()
            || self.endogenous_e2_pg_ml < 0.0
            || self.endogenous_e2_pg_ml > 10_000.0
        {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        if !self.endogenous_t_ng_dl.is_finite()
            || self.endogenous_t_ng_dl < 0.0
            || self.endogenous_t_ng_dl > 10_000.0
        {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }

        let hepatic_impairment = match self.hepatic_impairment {
            0 => HepaticImpairment::None,
            1 => HepaticImpairment::MildModerate,
            2 => HepaticImpairment::Severe,
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        Ok(PatientProfile {
            body_weight_kg: self.body_weight_kg,
            age_years,
            albumin_g_l,
            baseline_shbg_nmol_l,
            endogenous_e2_pg_ml: Some(self.endogenous_e2_pg_ml),
            endogenous_t_ng_dl: Some(self.endogenous_t_ng_dl),
            hepatic_impairment,
        })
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
    // v1.1+ compounded formulation extensions (0 = unset/default)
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
    pub(crate) fn try_to_rust(self) -> Result<DoseEvent, i32> {
        if !self.time_hours.is_finite() {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        if !self.dose_mg.is_finite() || self.dose_mg < 0.0 || self.dose_mg > 100_000.0 {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }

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
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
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
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let vehicle = match self.vehicle {
            0 => None,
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
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let injection_site = match self.injection_site {
            0 => None,
            1 => Some(InjectionSite::Gluteal),
            2 => Some(InjectionSite::VastusLateralis),
            3 => Some(InjectionSite::Deltoid),
            4 => Some(InjectionSite::AbdominalSc),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let skin_site = match self.skin_site {
            0 => None,
            1 => Some(SkinApplicationSite::Forearm),
            2 => Some(SkinApplicationSite::Abdomen),
            3 => Some(SkinApplicationSite::Thigh),
            4 => Some(SkinApplicationSite::Axilla),
            5 => Some(SkinApplicationSite::ScrotalGenital),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let co_application = match self.co_application {
            0 => None,
            1 => Some(TopicalCoApplication::ChemicalSunscreen),
            2 => Some(TopicalCoApplication::OcclusiveMoisturizer),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let saliva_flow = match self.saliva_flow {
            0 => Some(SalivaFlow::Normal),
            1 => Some(SalivaFlow::Low),
            2 => Some(SalivaFlow::High),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let with_food = match self.with_food {
            -1 => None,
            0 => Some(false),
            1 => Some(true),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let transdermal_base = match self.transdermal_base {
            0 => None,
            1 => Some(TransdermalVehicleBase::HydroalcoholicCarbomer),
            2 => Some(TransdermalVehicleBase::PropyleneGlycolGel),
            3 => Some(TransdermalVehicleBase::IpmEnhancedGel),
            4 => Some(TransdermalVehicleBase::TerpeneOleicGel),
            5 => Some(TransdermalVehicleBase::TranscutolGel),
            6 => Some(TransdermalVehicleBase::CreamEmulsion),
            7 => Some(TransdermalVehicleBase::OctisalateSpray),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let suppository_base = match self.suppository_base {
            0 => None,
            1 => Some(SuppositoryBase::HardFatWitepsol),
            2 => Some(SuppositoryBase::CocoaButter),
            3 => Some(SuppositoryBase::EmulsifyingFat),
            4 => Some(SuppositoryBase::OilSoftgelCapsule),
            5 => Some(SuppositoryBase::PegMacrogol),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let rectal_depth = match self.rectal_depth {
            0 => None,
            1 => Some(RectalPlacementDepth::LowerMiddle),
            2 => Some(RectalPlacementDepth::UpperPortal),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let mucosal_lining = match self.mucosal_lining {
            0 => None,
            1 => Some(MucosalLiningType::NativeMucosa),
            2 => Some(MucosalLiningType::KeratinizedLining),
            3 => Some(MucosalLiningType::ColonicLining),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        let injection_volume_ml = decode_optional_positive_f64(self.injection_volume_ml, 50.0)?;
        let benzyl_alcohol_fraction =
            decode_optional_minus_one_fraction(self.benzyl_alcohol_fraction)?;
        let benzyl_benzoate_fraction =
            decode_optional_minus_one_fraction(self.benzyl_benzoate_fraction)?;
        if benzyl_alcohol_fraction.unwrap_or(0.0) + benzyl_benzoate_fraction.unwrap_or(0.0) > 1.0 {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }

        let concentration_mg_ml = decode_optional_positive_f64(self.concentration_mg_ml, 1000.0)?;
        let crystal_particle_um = decode_optional_positive_f64(self.crystal_particle_um, 2000.0)?;
        let sublingual_hold_minutes =
            decode_optional_positive_f64(self.sublingual_hold_minutes, 600.0)?;
        let area_cm2 = decode_optional_positive_f64(self.area_cm2, 20_000.0)?;
        let wash_after_hours =
            decode_optional_minus_one_nonneg(self.wash_after_hours, 10_000.0)?;
        let gel_concentration_pct =
            decode_optional_positive_f64(self.gel_concentration_pct, 100.0)?;
        let patch_release_ug_per_day =
            decode_optional_positive_f64(self.patch_release_ug_per_day, 50_000.0)?;
        let retention_hours = decode_optional_positive_f64(self.retention_hours, 10_000.0)?;

        Ok(DoseEvent {
            id: format!("ev_{}", self.id_num),
            time_hours: self.time_hours,
            compound,
            route,
            dose_mg: self.dose_mg,
            vehicle,
            injection_site,
            injection_volume_ml,
            benzyl_alcohol_fraction,
            benzyl_benzoate_fraction,
            concentration_mg_ml,
            crystal_particle_um,
            with_food,
            sublingual_hold_minutes,
            saliva_flow,
            skin_site,
            area_cm2,
            wash_after_hours,
            co_application,
            transdermal_base,
            gel_concentration_pct,
            patch_release_ug_per_day,
            patch_id: if self.patch_id_num > 0 {
                Some(format!("p_{}", self.patch_id_num))
            } else {
                None
            },
            suppository_base,
            rectal_depth,
            retention_hours,
            mucosal_lining,
        })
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
    pub(crate) fn try_to_rust(self) -> Result<LabObservation, i32> {
        if !self.time_hours.is_finite() {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        if !self.measured_value.is_finite()
            || self.measured_value < 0.0
            || self.measured_value > 1_000_000.0
        {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        let assay = match self.assay {
            0 => AssayPlatform::LcMsMs,
            1 => AssayPlatform::RocheElecsysIii,
            2 => AssayPlatform::BeckmanAccessSensitive,
            3 => AssayPlatform::BeckmanAccessLegacy,
            4 => AssayPlatform::UnknownImmunoassay,
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        let draw_time_uncertainty_hours =
            decode_optional_positive_f64(self.draw_time_uncertainty_hours, 168.0)?;
        let biotin = match self.biotin_within_48h {
            0 => false,
            1 => true,
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };

        Ok(LabObservation {
            id: format!("lab_{}", self.id_num),
            time_hours: self.time_hours,
            measured_value: self.measured_value,
            assay,
            draw_time_uncertainty_hours,
            biotin_within_48h: Some(biotin),
        })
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
        if !total_e2_pg_ml.is_finite()
            || !total_t_ng_dl.is_finite()
            || !shbg_nmol_l.is_finite()
            || !albumin_g_l.is_finite()
            || !dht_suppression_pct.is_finite()
            || total_e2_pg_ml < 0.0
            || total_t_ng_dl < 0.0
            || shbg_nmol_l <= 0.0
            || albumin_g_l <= 0.0
        {
            return MultiLigandBindingResult {
                free_e2_pg_ml: 0.0,
                free_e2_pct: 0.0,
                non_shbg_e2_fraction: 0.0,
                free_t_ng_dl: 0.0,
                free_t_pct: 0.0,
            };
        }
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
    catch_unwind(|| {
        if !dose_mg.is_finite()
            || !tau_hours.is_finite()
            || !body_weight_kg.is_finite()
            || dose_mg <= 0.0
            || tau_hours < 0.0
            || body_weight_kg <= 0.0
        {
            return 0.0;
        }
        evaluate_cpa_oral_ng_ml(dose_mg, tau_hours, body_weight_kg)
    })
    .unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_eval_bicalutamide_ng_ml(
    racemic_dose_mg: f64,
    tau_hours: f64,
    body_weight_kg: f64,
    severe_hepatic_impairment: u8,
) -> BicalutamideEnantiomers {
    catch_unwind(|| {
        if !racemic_dose_mg.is_finite()
            || !tau_hours.is_finite()
            || !body_weight_kg.is_finite()
            || racemic_dose_mg <= 0.0
            || tau_hours < 0.0
            || body_weight_kg <= 0.0
        {
            return BicalutamideEnantiomers {
                active_r_ng_ml: 0.0,
                inactive_s_ng_ml: 0.0,
            };
        }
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
        if !active_dose_mg.is_finite()
            || !bioavailability.is_finite()
            || !clearance_l_per_h.is_finite()
            || !k1.is_finite()
            || !k2.is_finite()
            || !k3.is_finite()
            || !k4.is_finite()
            || !tau_hours.is_finite()
            || !unit_scale.is_finite()
            || active_dose_mg <= 0.0
            || clearance_l_per_h <= 0.0
            || tau_hours <= 0.0
            || unit_scale <= 0.0
        {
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
    catch_unwind(|| {
        if !p_input.is_finite() {
            return 0.0;
        }
        inverse_standard_normal_cdf(p_input)
    })
    .unwrap_or(0.0)
}

#[no_mangle]
pub extern "C" fn openhrt_lognormal_band_from_moments(
    mu_log: f64,
    var_log: f64,
) -> LogNormalQuantileBand {
    catch_unwind(|| {
        if !mu_log.is_finite() || !var_log.is_finite() || var_log < 0.0 {
            return LogNormalQuantileBand {
                p05: 0.0,
                p25: 0.0,
                p50: 0.0,
                p75: 0.0,
                p95: 0.0,
                mean: 0.0,
                geometric_cv_pct: 0.0,
            };
        }
        lognormal_band_from_moments(mu_log, var_log)
    })
    .unwrap_or(LogNormalQuantileBand {
        p05: 0.0,
        p25: 0.0,
        p50: 0.0,
        p75: 0.0,
        p95: 0.0,
        mean: 0.0,
        geometric_cv_pct: 0.0,
    })
}

fn decode_events_slice(
    events_ptr: *const OpenHrtDoseEventC,
    events_len: usize,
) -> Result<Vec<DoseEvent>, i32> {
    if events_len == 0 {
        return Ok(Vec::new());
    }
    if events_ptr.is_null() {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    let slice = unsafe { core::slice::from_raw_parts(events_ptr, events_len) };
    let mut out = Vec::with_capacity(events_len);
    for ev in slice {
        out.push(ev.try_to_rust()?);
    }
    Ok(out)
}

fn decode_labs_slice(
    labs_ptr: *const OpenHrtLabObservationC,
    labs_len: usize,
) -> Result<Vec<LabObservation>, i32> {
    if labs_len == 0 {
        return Ok(Vec::new());
    }
    if labs_ptr.is_null() {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    let slice = unsafe { core::slice::from_raw_parts(labs_ptr, labs_len) };
    let mut out = Vec::with_capacity(labs_len);
    for lab in slice {
        out.push(lab.try_to_rust()?);
    }
    Ok(out)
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
    if (events_len > 0 && events_ptr.is_null())
        || !start_time_hours.is_finite()
        || !end_time_hours.is_finite()
        || end_time_hours < start_time_hours
    {
        return OpenHrtSimBufferC::err(OPENHRT_ERR_INVALID_INPUT);
    }
    catch_unwind(AssertUnwindSafe(|| {
        let rust_profile = match profile.try_to_rust() {
            Ok(p) => p,
            Err(code) => return OpenHrtSimBufferC::err(code),
        };
        let events = match decode_events_slice(events_ptr, events_len) {
            Ok(e) => e,
            Err(code) => return OpenHrtSimBufferC::err(code),
        };
        let summary = simulate_multi_drug_pk(
            &events,
            &rust_profile,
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
        let rust_profile = match profile.try_to_rust() {
            Ok(p) => p,
            Err(code) => return OpenHrtCalibrationResultC::err(code),
        };
        let events = match decode_events_slice(events_ptr, events_len) {
            Ok(e) => e,
            Err(code) => return OpenHrtCalibrationResultC::err(code),
        };
        let labs = match decode_labs_slice(labs_ptr, labs_len) {
            Ok(l) => l,
            Err(code) => return OpenHrtCalibrationResultC::err(code),
        };
        let res: CalibrationResult = calibrate_personal_pk(&events, &labs, &rust_profile);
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
    if (events_len > 0 && events_ptr.is_null())
        || !start_time_hours.is_finite()
        || !end_time_hours.is_finite()
        || end_time_hours < start_time_hours
    {
        return OpenHrtQuantileBufferC::err(OPENHRT_ERR_INVALID_INPUT);
    }
    let engine_method = match method {
        0 => UncertaintyEngineMethod::UnscentedUt,
        1 => UncertaintyEngineMethod::QuasiMonteCarlo,
        _ => return OpenHrtQuantileBufferC::err(OPENHRT_ERR_INVALID_INPUT),
    };
    catch_unwind(AssertUnwindSafe(|| {
        let rust_profile = match profile.try_to_rust() {
            Ok(p) => p,
            Err(code) => return OpenHrtQuantileBufferC::err(code),
        };
        let events = match decode_events_slice(events_ptr, events_len) {
            Ok(e) => e,
            Err(code) => return OpenHrtQuantileBufferC::err(code),
        };
        let opts = PredictionIntervalOptions {
            start_time_hours: Some(start_time_hours),
            end_time_hours: Some(end_time_hours),
            max_grid_steps: Some(600),
            method: engine_method,
            qmc_sample_count: if qmc_sample_count > 0 {
                Some(qmc_sample_count as usize)
            } else {
                None
            },
            calibration: None,
            target_window_pg_ml: [100.0, 200.0],
            supraphysiologic_threshold_pg_ml: 300.0,
            epistemic_variance_scale: None,
        };
        let summary = compute_prediction_intervals(&events, &rust_profile, &opts);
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

    fn valid_profile() -> OpenHrtPatientProfileC {
        OpenHrtPatientProfileC {
            body_weight_kg: 70.0,
            age_years: 26.0,
            albumin_g_l: 43.0,
            baseline_shbg_nmol_l: 45.0,
            endogenous_e2_pg_ml: 0.0,
            endogenous_t_ng_dl: 0.0,
            hepatic_impairment: 0,
        }
    }

    fn valid_event() -> OpenHrtDoseEventC {
        OpenHrtDoseEventC {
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
        }
    }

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
        let profile = valid_profile();
        let ev = valid_event();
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

    #[test]
    fn ffi_fail_closed_rejects_invalid_enums_and_domains() {
        let profile = valid_profile();
        let base_ev = valid_event();

        let bad_events: Vec<OpenHrtDoseEventC> = vec![
            OpenHrtDoseEventC { compound: 18, ..base_ev },
            OpenHrtDoseEventC { compound: 255, ..base_ev },
            OpenHrtDoseEventC { route: 12, ..base_ev },
            OpenHrtDoseEventC { route: 99, ..base_ev },
            OpenHrtDoseEventC { vehicle: 12, ..base_ev },
            OpenHrtDoseEventC { injection_site: 5, ..base_ev },
            OpenHrtDoseEventC { saliva_flow: 3, ..base_ev },
            OpenHrtDoseEventC { skin_site: 6, ..base_ev },
            OpenHrtDoseEventC { co_application: 3, ..base_ev },
            OpenHrtDoseEventC { with_food: 2, ..base_ev },
            OpenHrtDoseEventC { with_food: -2, ..base_ev },
            OpenHrtDoseEventC { transdermal_base: 8, ..base_ev },
            OpenHrtDoseEventC { suppository_base: 6, ..base_ev },
            OpenHrtDoseEventC { rectal_depth: 3, ..base_ev },
            OpenHrtDoseEventC { mucosal_lining: 4, ..base_ev },
            OpenHrtDoseEventC { dose_mg: -0.1, ..base_ev },
            OpenHrtDoseEventC { dose_mg: f64::NAN, ..base_ev },
            OpenHrtDoseEventC { time_hours: f64::INFINITY, ..base_ev },
            OpenHrtDoseEventC {
                benzyl_alcohol_fraction: 0.6,
                benzyl_benzoate_fraction: 0.6,
                ..base_ev
            },
            OpenHrtDoseEventC {
                benzyl_alcohol_fraction: -0.5,
                ..base_ev
            },
            OpenHrtDoseEventC {
                gel_concentration_pct: 120.0,
                ..base_ev
            },
        ];

        unsafe {
            for bad in &bad_events {
                let sim = openhrt_simulate_multi_drug_pk(bad, 1, profile, 0.0, 24.0, 100);
                assert_eq!(sim.status, OPENHRT_ERR_INVALID_INPUT);
                assert!(sim.ptr.is_null());

                let pi = openhrt_compute_prediction_intervals(bad, 1, profile, 0.0, 24.0, 0, 32);
                assert_eq!(pi.status, OPENHRT_ERR_INVALID_INPUT);
                assert!(pi.ptr.is_null());
            }

            // Invalid profile fields
            let bad_weight = OpenHrtPatientProfileC {
                body_weight_kg: 0.0,
                ..profile
            };
            assert_eq!(
                openhrt_simulate_multi_drug_pk(&base_ev, 1, bad_weight, 0.0, 24.0, 100).status,
                OPENHRT_ERR_INVALID_INPUT
            );

            let bad_hep = OpenHrtPatientProfileC {
                hepatic_impairment: 3,
                ..profile
            };
            assert_eq!(
                openhrt_simulate_multi_drug_pk(&base_ev, 1, bad_hep, 0.0, 24.0, 100).status,
                OPENHRT_ERR_INVALID_INPUT
            );

            // Inverted or NaN window & invalid method
            assert_eq!(
                openhrt_simulate_multi_drug_pk(&base_ev, 1, profile, 48.0, 24.0, 100).status,
                OPENHRT_ERR_INVALID_INPUT
            );
            assert_eq!(
                openhrt_simulate_multi_drug_pk(&base_ev, 1, profile, f64::NAN, 24.0, 100).status,
                OPENHRT_ERR_INVALID_INPUT
            );
            assert_eq!(
                openhrt_compute_prediction_intervals(&base_ev, 1, profile, 0.0, 24.0, 2, 32).status,
                OPENHRT_ERR_INVALID_INPUT
            );

            // Invalid lab observations
            let bad_assay = OpenHrtLabObservationC {
                id_num: 1,
                time_hours: 24.0,
                measured_value: 120.0,
                assay: 5,
                draw_time_uncertainty_hours: 0.0,
                biotin_within_48h: 0,
            };
            assert_eq!(
                openhrt_calibrate_personal_pk(&base_ev, 1, &bad_assay, 1, profile).status,
                OPENHRT_ERR_INVALID_INPUT
            );

            let bad_biotin = OpenHrtLabObservationC {
                biotin_within_48h: 2,
                assay: 0,
                ..bad_assay
            };
            assert_eq!(
                openhrt_calibrate_personal_pk(&base_ev, 1, &bad_biotin, 1, profile).status,
                OPENHRT_ERR_INVALID_INPUT
            );
        }
    }
}
