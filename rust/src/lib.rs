//! OpenHRT-PK-Kernel v1.2.0 (Experimental / Research Pharmacokinetic Modeling Core — Rust / C-FFI / WASM)
//!
//! Provides mass-conserving hypoexponential PK/PD simulation, 3-ligand SHBG binding, 4-tier
//! parameter evidence provenance, and prior-regularized 8-route coordinate-MAP E2 calibration.
//!
//! 1:1 numerical mirror of `openhrt_pk_kernel.ts` designed for native Android (JNI / Featherline),
//! iOS/watchOS (Swift C-FFI / HRT-Recorder), Tauri 2 (Kira), and `wasm32-unknown-unknown`.

#![allow(clippy::excessive_precision)]
#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

use std::collections::BTreeSet;

pub mod adapters;
pub mod adjuncts;
pub mod calibration;
pub mod esters;
pub mod ffi;
pub mod math;
pub mod provenance;
pub mod rk4;
pub mod shbg;
pub mod uncertainty;
#[cfg(feature = "wasm")]
pub mod wasm;

pub use adjuncts::{
    evaluate_bicalutamide_event_ng_ml, evaluate_bicalutamide_ng_ml, evaluate_cpa_event_ng_ml,
    evaluate_cpa_oral_ng_ml, evaluate_gnrh_peptide_event_ng_ml, evaluate_progesterone_event,
    evaluate_spironolactone_event_ng_ml, BicalutamideEnantiomers, ProgesteroneResult,
    SpironolactoneResult,
};
pub use calibration::{assay_bias_and_floor, calibrate_personal_pk, ALL_BUCKETS, AssayBiasSpec};
pub use esters::{
    classify_e2_route_bucket, evaluate_estrogen_event_at, evaluate_testosterone_event_at,
    pair_patch_windows, sublingual_mucosal_fraction, transdermal_gel_bioavailability,
    E2EventContribution, PatchWindow,
};
pub use ffi::*;
pub use provenance::*;
pub use math::{
    exp_div_diff1, exp_div_diff2, exp_div_diff3, halton_sequence, inverse_standard_normal_cdf,
    linear_quantile_sorted, smooth_weight_floor_kg, standard_normal_cdf,
    unit_hypoexponential_kernel,
};
pub use rk4::{integrate_nonlinear_subsystems, NonlinearGridSeries};
pub use shbg::{solve_competitive_steroid_binding, MultiLigandBindingResult};
pub use uncertainty::{
    compute_prediction_intervals, lognormal_band_from_moments, LogNormalQuantileBand,
};

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum CompoundId {
    E2 = 0,
    EB = 1,
    EV = 2,
    EC = 3,
    EEn = 4,
    EU = 5,
    T = 6,
    TC = 7,
    TE = 8,
    TU = 9,
    CPA = 10,
    BICA = 11,
    SPIRO = 12,
    P4 = 13,
    FIN = 14,
    DUT = 15,
    LEUP = 16,
    TRIP = 17,
}

impl CompoundId {
    pub const fn molecular_weight(self) -> f64 {
        match self {
            Self::E2 => 272.38,
            Self::EB => 376.50,
            Self::EV => 356.50,
            Self::EC => 396.58,
            Self::EEn => 384.56,
            Self::EU => 440.66,
            Self::T => 288.42,
            Self::TC => 412.61,
            Self::TE => 400.59,
            Self::TU => 456.70,
            Self::CPA => 416.94,
            Self::BICA => 430.37,
            Self::SPIRO => 416.57,
            Self::P4 => 314.46,
            Self::FIN => 372.55,
            Self::DUT => 528.53,
            Self::LEUP => 1209.40,
            Self::TRIP => 1311.45,
        }
    }

    pub fn active_mass_factor(self) -> f64 {
        match self {
            Self::E2 | Self::EB | Self::EV | Self::EC | Self::EEn | Self::EU => {
                272.38 / self.molecular_weight()
            }
            Self::T | Self::TC | Self::TE | Self::TU => 288.42 / self.molecular_weight(),
            _ => 1.0,
        }
    }

    pub fn parse_str(s: &str) -> Option<Self> {
        match s.trim() {
            "E2" | "e2" | "estradiol" | "雌二醇" => Some(Self::E2),
            "EB" | "eb" | "estradiol_benzoate" | "苯甲酸雌二醇" => Some(Self::EB),
            "EV" | "ev" | "estradiol_valerate" | "戊酸雌二醇" => Some(Self::EV),
            "EC" | "ec" | "estradiol_cypionate" | "环戊丙酸雌二醇" => Some(Self::EC),
            "EEn" | "een" | "EEN" | "estradiol_enanthate" | "庚酸雌二醇" => Some(Self::EEn),
            "EU" | "eu" | "estradiol_undecylate" | "十一酸雌二醇" => Some(Self::EU),
            "T" | "t" | "testosterone" | "睾酮" => Some(Self::T),
            "TC" | "tc" => Some(Self::TC),
            "TE" | "te" => Some(Self::TE),
            "TU" | "tu" => Some(Self::TU),
            "CPA" | "cpa" | "色普龙" | "醋酸环丙孕酮" => Some(Self::CPA),
            "BICA" | "bica" | "bicalutamide" | "比卡鲁胺" => Some(Self::BICA),
            "SPIRO" | "spiro" | "spironolactone" | "螺内酯" => Some(Self::SPIRO),
            "P4" | "p4" | "progesterone" | "黄体酮" | "孕酮" => Some(Self::P4),
            "FIN" | "fin" | "finasteride" | "非那雄胺" => Some(Self::FIN),
            "DUT" | "dut" | "dutasteride" | "度他雄胺" => Some(Self::DUT),
            "LEUP" | "leup" | "leuprorelin" | "亮丙瑞林" => Some(Self::LEUP),
            "TRIP" | "trip" | "triptorelin" | "曲普瑞林" => Some(Self::TRIP),
            _ => None,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AdministrationRoute {
    InjectionIm = 0,
    InjectionSc = 1,
    Oral = 2,
    Sublingual = 3,
    Buccal = 4,
    TransdermalGel = 5,
    TransdermalPatch = 6,
    PatchRemove = 7,
    SubcutaneousPellet = 8,
    Rectal = 9,
    Vaginal = 10,
    Nasal = 11,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DepotVehicle {
    SesameOil = 0,
    CottonseedOil = 1,
    CastorOil = 2,
    PeanutSunflowerOil = 3,
    MctOil = 4,
    AqueousMicrocrystal = 5,
    GrapeseedOil = 6,
    OliveOil = 7,
    EthylOleate = 8,
    AqueousCyclodextrin = 9,
    AqueousMicellarEmulsion = 10,
}

impl DepotVehicle {
    pub fn rate_factor_relative_to(self, reference: Self) -> f64 {
        let val = |v: Self| -> f64 {
            match v {
                Self::CastorOil => 0.74,
                Self::OliveOil => 0.95,
                Self::CottonseedOil => 0.98,
                Self::SesameOil => 1.00,
                Self::GrapeseedOil => 1.10,
                Self::PeanutSunflowerOil => 1.16,
                Self::MctOil => 1.58,
                Self::EthylOleate => 1.88,
                Self::AqueousMicrocrystal
                | Self::AqueousCyclodextrin
                | Self::AqueousMicellarEmulsion => 1.00,
            }
        };
        val(self) / val(reference)
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TransdermalVehicleBase {
    HydroalcoholicCarbomer = 0,
    PropyleneGlycolGel = 1,
    IpmEnhancedGel = 2,
    TerpeneOleicGel = 3,
    TranscutolGel = 4,
    CreamEmulsion = 5,
    OctisalateSpray = 6,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SuppositoryBase {
    HardFatWitepsol = 0,
    CocoaButter = 1,
    EmulsifyingFat = 2,
    OilSoftgelCapsule = 3,
    PegMacrogol = 4,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RectalPlacementDepth {
    LowerMiddle = 0,
    UpperPortal = 1,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MucosalLiningType {
    NativeMucosa = 0,
    KeratinizedLining = 1,
    ColonicLining = 2,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InjectionSite {
    Gluteal = 0,
    VastusLateralis = 1,
    Deltoid = 2,
    AbdominalSc = 3,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SkinApplicationSite {
    Forearm = 0,
    Abdomen = 1,
    Thigh = 2,
    Axilla = 3,
    ScrotalGenital = 4,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TopicalCoApplication {
    None = 0,
    ChemicalSunscreen = 1,
    OcclusiveMoisturizer = 2,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AssayPlatform {
    LcMsMs = 0,
    RocheElecsysIii = 1,
    BeckmanAccessSensitive = 2,
    BeckmanAccessLegacy = 3,
    UnknownImmunoassay = 4,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum CalibrationRouteBucket {
    E2InjectionOil = 0,
    E2InjectionAqueous = 1,
    E2Pellet = 2,
    E2Patch = 3,
    E2Gel = 4,
    E2Oral = 5,
    E2Sublingual = 6,
    E2Suppository = 7,
}

impl CalibrationRouteBucket {
    pub const fn index(self) -> usize {
        self as usize
    }

    pub const fn as_str(self) -> &'static str {
        match self {
            Self::E2InjectionOil => "e2_injection_oil",
            Self::E2InjectionAqueous => "e2_injection_aqueous",
            Self::E2Pellet => "e2_pellet",
            Self::E2Patch => "e2_patch",
            Self::E2Gel => "e2_gel",
            Self::E2Oral => "e2_oral",
            Self::E2Sublingual => "e2_sublingual",
            Self::E2Suppository => "e2_suppository",
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum HepaticImpairment {
    #[default]
    None = 0,
    MildModerate = 1,
    Severe = 2,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum SalivaFlow {
    Low = 0,
    #[default]
    Normal = 1,
    High = 2,
}

#[derive(Clone, Debug)]
pub struct PatientProfile {
    pub body_weight_kg: f64,
    pub age_years: Option<f64>,
    pub albumin_g_l: Option<f64>,
    pub baseline_shbg_nmol_l: Option<f64>,
    pub endogenous_e2_pg_ml: Option<f64>,
    pub endogenous_t_ng_dl: Option<f64>,
    pub hepatic_impairment: HepaticImpairment,
}

impl PatientProfile {
    pub fn standard(body_weight_kg: f64) -> Self {
        Self {
            body_weight_kg,
            age_years: None,
            albumin_g_l: Some(43.0),
            baseline_shbg_nmol_l: Some(45.0),
            endogenous_e2_pg_ml: Some(0.0),
            endogenous_t_ng_dl: Some(0.0),
            hepatic_impairment: HepaticImpairment::None,
        }
    }
}

#[derive(Clone, Debug)]
pub struct DoseEvent {
    pub id: String,
    pub time_hours: f64,
    pub compound: CompoundId,
    pub route: AdministrationRoute,
    pub dose_mg: f64,
    pub vehicle: Option<DepotVehicle>,
    pub injection_site: Option<InjectionSite>,
    pub injection_volume_ml: Option<f64>,
    pub benzyl_alcohol_fraction: Option<f64>,
    pub benzyl_benzoate_fraction: Option<f64>,
    pub concentration_mg_ml: Option<f64>,
    pub crystal_particle_um: Option<f64>,
    pub with_food: Option<bool>,
    pub sublingual_hold_minutes: Option<f64>,
    pub saliva_flow: Option<SalivaFlow>,
    pub skin_site: Option<SkinApplicationSite>,
    pub area_cm2: Option<f64>,
    pub wash_after_hours: Option<f64>,
    pub co_application: Option<TopicalCoApplication>,
    pub transdermal_base: Option<TransdermalVehicleBase>,
    pub gel_concentration_pct: Option<f64>,
    pub patch_release_ug_per_day: Option<f64>,
    pub patch_id: Option<String>,
    pub suppository_base: Option<SuppositoryBase>,
    pub rectal_depth: Option<RectalPlacementDepth>,
    pub retention_hours: Option<f64>,
    pub mucosal_lining: Option<MucosalLiningType>,
}

impl DoseEvent {
    pub fn new(
        id: impl Into<String>,
        time_hours: f64,
        compound: CompoundId,
        route: AdministrationRoute,
        dose_mg: f64,
    ) -> Self {
        Self {
            id: id.into(),
            time_hours,
            compound,
            route,
            dose_mg,
            vehicle: None,
            injection_site: None,
            injection_volume_ml: None,
            benzyl_alcohol_fraction: None,
            benzyl_benzoate_fraction: None,
            concentration_mg_ml: None,
            crystal_particle_um: None,
            with_food: None,
            sublingual_hold_minutes: None,
            saliva_flow: None,
            skin_site: None,
            area_cm2: None,
            wash_after_hours: None,
            co_application: None,
            transdermal_base: None,
            gel_concentration_pct: None,
            patch_release_ug_per_day: None,
            patch_id: None,
            suppository_base: None,
            rectal_depth: None,
            retention_hours: None,
            mucosal_lining: None,
        }
    }
}

#[derive(Clone, Debug)]
pub struct LabObservation {
    pub id: String,
    pub time_hours: f64,
    pub measured_value: f64,
    pub assay: AssayPlatform,
    pub draw_time_uncertainty_hours: Option<f64>,
    pub biotin_within_48h: Option<bool>,
}

#[derive(Clone, Copy, Debug)]
pub struct RouteCalibrationEstimate {
    pub bucket: CalibrationRouteBucket,
    pub amplitude_scale: f64,
    pub absorption_rate_scale: f64,
    pub log_amplitude_sd: f64,
    pub phase_identifiable: bool,
    pub effective_lab_count: usize,
    pub unidentifiable_peak_multiplier_bounds: [f64; 2],
}

impl RouteCalibrationEstimate {
    pub const fn default_for(bucket: CalibrationRouteBucket) -> Self {
        Self {
            bucket,
            amplitude_scale: 1.0,
            absorption_rate_scale: 1.0,
            log_amplitude_sd: 0.35,
            phase_identifiable: false,
            effective_lab_count: 0,
            unidentifiable_peak_multiplier_bounds: [1.0, 1.0],
        }
    }
}

#[derive(Clone, Debug)]
pub struct CalibrationResult {
    pub estimates: [RouteCalibrationEstimate; 8],
    pub warnings: Vec<String>,
    pub log_marginal_penalty: f64,
}

impl CalibrationResult {
    pub fn get(&self, bucket: CalibrationRouteBucket) -> &RouteCalibrationEstimate {
        &self.estimates[bucket.index()]
    }
}

#[derive(Clone, Copy, Debug)]
pub struct TimePointState {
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

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CpaMeningiomaRiskTier {
    None = 0,
    Moderate3g = 1,
    Elevated10g = 2,
}

#[derive(Clone, Debug)]
pub struct SimulationSummary {
    pub timeline: Vec<TimePointState>,
    pub cumulative_cpa_grams: f64,
    pub cpa_meningioma_risk_tier: CpaMeningiomaRiskTier,
    pub warnings: Vec<String>,
    pub provenance: RegimenProvenanceReport,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct SimulationOptions<'a> {
    pub start_time_hours: Option<f64>,
    pub end_time_hours: Option<f64>,
    pub max_grid_steps: Option<usize>,
    pub calibration: Option<&'a CalibrationResult>,
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UncertaintyEngineMethod {
    UnscentedUt = 0,
    QuasiMonteCarlo = 1,
}

#[derive(Clone, Copy, Debug)]
pub struct PredictionIntervalOptions<'a> {
    pub start_time_hours: Option<f64>,
    pub end_time_hours: Option<f64>,
    pub max_grid_steps: Option<usize>,
    pub method: UncertaintyEngineMethod,
    pub qmc_sample_count: Option<usize>,
    pub calibration: Option<&'a CalibrationResult>,
    pub target_window_pg_ml: [f64; 2],
    pub supraphysiologic_threshold_pg_ml: f64,
    pub epistemic_variance_scale: Option<f64>,
}

impl<'a> Default for PredictionIntervalOptions<'a> {
    fn default() -> Self {
        Self {
            start_time_hours: None,
            end_time_hours: None,
            max_grid_steps: None,
            method: UncertaintyEngineMethod::QuasiMonteCarlo,
            qmc_sample_count: Some(128),
            calibration: None,
            target_window_pg_ml: [100.0, 200.0],
            supraphysiologic_threshold_pg_ml: 300.0,
            epistemic_variance_scale: None,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct EstradiolQuantilePoint {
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

#[derive(Clone, Debug)]
pub struct PredictionIntervalSummary {
    pub method: UncertaintyEngineMethod,
    pub sample_count: usize,
    pub is_posterior_calibrated: bool,
    pub governing_evidence_tier: EvidenceTier,
    pub out_of_validated_bounds: bool,
    pub points: Vec<EstradiolQuantilePoint>,
}

/// Builds the adaptive peri-dose time grid matching TypeScript `toFixed(4)` deduplication.
pub fn build_adaptive_time_grid(
    events: &[DoseEvent],
    start_h: f64,
    end_h: f64,
    max_steps: usize,
) -> Vec<f64> {
    let mut pts = BTreeSet::<i64>::new();
    let span = (end_h - start_h).max(1.0);
    let base_count = max_steps.min((span.ceil() as usize).max(240));
    for i in 0..=base_count {
        let t = start_h + (span * (i as f64)) / (base_count as f64);
        pts.insert((t * 10_000.0).round() as i64);
    }
    const OFFSETS: [f64; 13] = [
        0.0, 0.25, 0.5, 0.7, 1.0, 1.5, 2.0, 2.8, 4.0, 6.0, 12.0, 24.0, 48.0,
    ];
    for ev in events {
        for off in OFFSETS {
            let t_raw = ev.time_hours + off;
            let key = (t_raw * 10_000.0).round() as i64;
            let t = (key as f64) / 10_000.0;
            if t >= start_h && t <= end_h {
                pts.insert(key);
            }
        }
    }
    pts.into_iter().map(|k| (k as f64) / 10_000.0).collect()
}

/// Top-level multi-drug, multi-route PK/PD simulation with causal RK4 warm-start.
pub fn simulate_multi_drug_pk(
    events: &[DoseEvent],
    profile: &PatientProfile,
    options: &SimulationOptions<'_>,
) -> SimulationSummary {
    let mut warnings = Vec::new();
    let provenance = evaluate_regimen_provenance(events);
    if events.is_empty() {
        return SimulationSummary {
            timeline: Vec::new(),
            cumulative_cpa_grams: 0.0,
            cpa_meningioma_risk_tier: CpaMeningiomaRiskTier::None,
            warnings,
            provenance,
        };
    }
    if provenance.out_of_validated_bounds_count > 0 {
        warnings.push(format!(
            "{} dose event(s) exceed validated clinical parameter bounds and were automatically downgraded to tier_c_indirect_literature.",
            provenance.out_of_validated_bounds_count
        ));
    }

    let mut sorted = events.to_vec();
    sorted.sort_by(|a, b| a.time_hours.total_cmp(&b.time_hours));

    let requested_start_h = options
        .start_time_hours
        .unwrap_or(sorted[0].time_hours - 12.0);
    let internal_start_h = requested_start_h.min(sorted[0].time_hours);
    let end_h = options
        .end_time_hours
        .unwrap_or(sorted[sorted.len() - 1].time_hours + 168.0);
    let grid = build_adaptive_time_grid(
        &sorted,
        internal_start_h,
        end_h,
        options.max_grid_steps.unwrap_or(3000),
    );
    let patch_windows = pair_patch_windows(&sorted);

    let eff_bw = smooth_weight_floor_kg(profile.body_weight_kg);
    let bw075 = (eff_bw / 70.0).powf(0.75);
    let bw100 = eff_bw / 70.0;

    let mut cumulative_cpa_mg = 0.0_f64;
    let mut warned_cd = false;
    let mut warned_een_aq = false;
    let mut warned_gel_crust = false;
    for ev in &sorted {
        if ev.compound == CompoundId::CPA && ev.dose_mg > 0.0 {
            cumulative_cpa_mg += ev.dose_mg;
        }
        if !warned_cd && ev.vehicle == Some(DepotVehicle::AqueousCyclodextrin) {
            warned_cd = true;
            warnings.push(
                "Cyclodextrin aqueous solution (HPbetaCD/SBEbetaCD) forms NO solid or oily depot: steroid releases in an IV-like ~1h spike and washes out within 24-36h.".to_string(),
            );
        }
        if !warned_een_aq
            && ev.compound == CompoundId::EEn
            && matches!(
                ev.vehicle,
                Some(DepotVehicle::AqueousMicrocrystal | DepotVehicle::AqueousMicellarEmulsion)
            )
        {
            warned_een_aq = true;
            warnings.push(
                "Estradiol enanthate (EEn, melting point 94-96 C) has no commercial human aqueous suspension reference and exhibits high crystal-size/surfactant burst variability compared to oil depots.".to_string(),
            );
        }
        if !warned_gel_crust
            && ev.route == AdministrationRoute::TransdermalGel
            && ev.gel_concentration_pct.unwrap_or(0.0) > 0.2
            && matches!(
                ev.transdermal_base,
                None | Some(TransdermalVehicleBase::HydroalcoholicCarbomer)
            )
        {
            warned_gel_crust = true;
            warnings.push(
                "High-concentration hydroalcoholic gel (>0.2% w/w) without non-volatile co-solvent/enhancer undergoes ethanol flash-evaporation crystallization on skin, reducing per-mg bioavailability.".to_string(),
            );
        }
    }
    let cumulative_cpa_grams = cumulative_cpa_mg / 1000.0;
    let cpa_risk_tier = if cumulative_cpa_grams >= 10.0 {
        CpaMeningiomaRiskTier::Elevated10g
    } else if cumulative_cpa_grams >= 3.0 {
        CpaMeningiomaRiskTier::Moderate3g
    } else {
        CpaMeningiomaRiskTier::None
    };
    if cpa_risk_tier != CpaMeningiomaRiskTier::None {
        warnings.push(format!(
            "Cumulative CPA dose ({cumulative_cpa_grams:.2} g) exceeds EMA pharmacovigilance threshold ({}).",
            if cpa_risk_tier == CpaMeningiomaRiskTier::Elevated10g {
                "10 g"
            } else {
                "3 g"
            }
        ));
    }

    let n = grid.len();
    let mut raw_e2_series = vec![0.0_f64; n];
    let mut e1_series = vec![0.0_f64; n];
    let mut hep_e2_series = vec![0.0_f64; n];
    let mut exo_t_series = vec![0.0_f64; n];
    let mut gnrh_series = vec![0.0_f64; n];

    for (i, &t_h) in grid.iter().enumerate() {
        let mut e2 = profile.endogenous_e2_pg_ml.unwrap_or(0.0);
        let mut e1 = e2 * 0.6;
        let mut hep_e2 = 0.0;
        let mut exo_t = 0.0;
        let mut gnrh = 0.0;

        for ev in &sorted {
            if ev.time_hours > t_h {
                break;
            }
            if let Some(b) = classify_e2_route_bucket(ev) {
                let (amp, k1s) = options
                    .calibration
                    .map(|c| {
                        let est = c.get(b);
                        (est.amplitude_scale, est.absorption_rate_scale)
                    })
                    .unwrap_or((1.0, 1.0));
                let contrib =
                    evaluate_estrogen_event_at(ev, t_h, profile, &patch_windows, amp, k1s);
                e2 += contrib.estradiol_pg_ml;
                e1 += contrib.estrone_pg_ml;
                hep_e2 += contrib.hepatic_first_pass_pg_ml;
            } else {
                exo_t += evaluate_testosterone_event_at(ev, t_h, profile, &patch_windows);
                gnrh += evaluate_gnrh_peptide_event_ng_ml(ev, t_h, bw075);
            }
        }
        raw_e2_series[i] = e2;
        e1_series[i] = e1;
        hep_e2_series[i] = hep_e2;
        exo_t_series[i] = exo_t;
        gnrh_series[i] = gnrh;
    }

    let par_e2_series: Vec<f64> = raw_e2_series
        .iter()
        .zip(hep_e2_series.iter())
        .map(|(tot, hep)| (tot - hep).max(0.0))
        .collect();
    let nl = integrate_nonlinear_subsystems(
        &grid,
        &sorted,
        profile,
        &par_e2_series,
        &hep_e2_series,
        &exo_t_series,
        &gnrh_series,
    );

    let albumin = profile.albumin_g_l.unwrap_or(43.0);
    let base_shbg = profile.baseline_shbg_nmol_l.unwrap_or(45.0);
    let ref_binding = solve_competitive_steroid_binding(100.0, 30.0, base_shbg, albumin, 0.0);
    let base_gonadal_t = profile.endogenous_t_ng_dl.unwrap_or(0.0);

    let mut timeline = Vec::with_capacity(n);
    for (i, &t_h) in grid.iter().enumerate() {
        let shbg = nl.shbg_nmol_l[i];
        let dht_supp = nl.dht_suppression_pct[i];
        let hpg_factor = nl.gnrh_hpg_factor[i];

        let mut cpa = 0.0;
        let mut bica_r = 0.0;
        let mut bica_s = 0.0;
        let mut sp_parent = 0.0;
        let mut sp_tms = 0.0;
        let mut sp_can = 0.0;
        let mut sp_eq = 0.0;
        let mut p4 = 0.0;
        let mut allo = 0.0;

        for ev in &sorted {
            if ev.time_hours > t_h {
                break;
            }
            match ev.compound {
                CompoundId::CPA => {
                    cpa += evaluate_cpa_event_ng_ml(ev, t_h, bw075, bw100);
                }
                CompoundId::BICA => {
                    let b = evaluate_bicalutamide_event_ng_ml(
                        ev,
                        t_h,
                        bw075,
                        profile.hepatic_impairment,
                    );
                    bica_r += b.active_r_ng_ml;
                    bica_s += b.inactive_s_ng_ml;
                }
                CompoundId::SPIRO => {
                    let s = evaluate_spironolactone_event_ng_ml(ev, t_h, eff_bw, bw075);
                    sp_parent += s.parent_ng_ml;
                    sp_tms += s.tms_ng_ml;
                    sp_can += s.canrenone_ng_ml;
                    sp_eq += s.active_eq_ng_ml;
                }
                CompoundId::P4 => {
                    let p = evaluate_progesterone_event(ev, t_h, bw075);
                    p4 += p.progesterone_ng_ml;
                    allo += p.allopregnanolone_index;
                }
                _ => {}
            }
        }

        let e2_cpa_feedback =
            1.0 / (1.0 + (raw_e2_series[i] / 145.0).powf(1.8) + (cpa / 12.0).powf(1.4));
        let total_t = exo_t_series[i]
            + base_gonadal_t
                * hpg_factor.min(if hpg_factor > 1.02 {
                    hpg_factor
                } else {
                    e2_cpa_feedback
                });

        let pre_bind =
            solve_competitive_steroid_binding(raw_e2_series[i], total_t, shbg, albumin, dht_supp);
        let mcr_mod = (ref_binding.non_shbg_e2_fraction / pre_bind.non_shbg_e2_fraction.max(0.05))
            .clamp(0.4, 2.2)
            .powf(0.35);
        let adjusted_e2 = raw_e2_series[i] * mcr_mod;
        let final_bind =
            solve_competitive_steroid_binding(adjusted_e2, total_t, shbg, albumin, dht_supp);

        timeline.push(TimePointState {
            time_hours: t_h,
            estradiol_pg_ml: adjusted_e2,
            free_estradiol_pg_ml: final_bind.free_e2_pg_ml,
            free_estradiol_pct: final_bind.free_e2_pct,
            estrone_pg_ml: e1_series[i],
            testosterone_ng_dl: total_t,
            free_testosterone_ng_dl: final_bind.free_t_ng_dl,
            dht_suppression_pct: dht_supp,
            shbg_nmol_l: shbg,
            cpa_ng_ml: cpa,
            bicalutamide_active_r_ng_ml: bica_r,
            bicalutamide_inactive_s_ng_ml: bica_s,
            spiro_parent_ng_ml: sp_parent,
            spiro_7alpha_tms_ng_ml: sp_tms,
            spiro_canrenone_ng_ml: sp_can,
            spiro_active_eq_ng_ml: sp_eq,
            progesterone_ng_ml: p4,
            allopregnanolone_index: allo,
            finasteride_ng_ml: nl.finasteride_ng_ml[i],
            dutasteride_ng_ml: nl.dutasteride_ng_ml[i],
            gnrh_peptide_ng_ml: gnrh_series[i],
            gnrh_hpg_factor: hpg_factor,
        });
    }

    let visible_timeline = if requested_start_h > internal_start_h {
        timeline
            .into_iter()
            .filter(|pt| pt.time_hours >= requested_start_h - 1e-6)
            .collect()
    } else {
        timeline
    };

    SimulationSummary {
        timeline: visible_timeline,
        cumulative_cpa_grams,
        cpa_meningioma_risk_tier: cpa_risk_tier,
        warnings,
        provenance,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn confluent_divided_difference_matches_erlang() {
        let k = 0.07_f64;
        let tau = 18.5_f64;
        let exact3 = (tau * tau * tau / 6.0) * (-k * tau).exp();
        for eps in [0.0, 1e-13, 1e-9, 1e-6] {
            let got = exp_div_diff3(k - eps, k, k + 0.5 * eps, k + eps, tau);
            assert!(((got - exact3) / exact3).abs() < 1e-5);
        }
    }

    #[test]
    fn acklam_normal_quantile_inverts_tails() {
        let z95 = openhrt_inv_standard_normal_cdf(0.95);
        assert!((z95 - 1.64485362695).abs() < 1e-6);
        let z05 = openhrt_inv_standard_normal_cdf(0.05);
        assert!((z05 + 1.64485362695).abs() < 1e-6);
    }
}
