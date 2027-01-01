//! Shared unit normalizers, stoichiometry converters, and imported dataset types.

use crate::{
    AdministrationRoute, AssayPlatform, CompoundId, DepotVehicle, DoseEvent, InjectionSite,
    LabObservation, SkinApplicationSite, TopicalCoApplication,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EcosystemFormat {
    Oyama,
    Kira,
    Featherline,
    HrtRecorder,
}

#[derive(Clone, Debug, Default)]
pub struct PartialPatientProfile {
    pub body_weight_kg: Option<f64>,
    pub age_years: Option<f64>,
    pub albumin_g_l: Option<f64>,
    pub baseline_shbg_nmol_l: Option<f64>,
    pub endogenous_e2_pg_ml: Option<f64>,
    pub endogenous_t_ng_dl: Option<f64>,
}

#[derive(Clone, Debug)]
pub struct ImportedDataset {
    pub source_format: EcosystemFormat,
    pub events: Vec<DoseEvent>,
    pub labs: Vec<LabObservation>,
    pub profile: Option<PartialPatientProfile>,
    pub warnings: Vec<String>,
}

/// Converts estradiol concentration to `pg/mL` (`pmol/L -> pg/mL` via `272.38 / 1000`).
pub fn normalize_estradiol_to_pg_ml(value: f64, unit: &str) -> f64 {
    match unit.trim().to_ascii_lowercase().as_str() {
        "pmol/l" | "pmol" => value * (272.38 / 1000.0),
        "pg/ml" | "ng/l" | "" => value,
        _ => value,
    }
}

/// Converts testosterone concentration to `ng/dL` (`nmol/L -> ng/dL` via `28.842`).
pub fn normalize_testosterone_to_ng_dl(value: f64, unit: &str) -> f64 {
    match unit.trim().to_ascii_lowercase().as_str() {
        "nmol/l" | "nmol" => value * 28.842,
        "ng/ml" => value * 100.0,
        "ng/dl" | "" => value,
        _ => value,
    }
}

/// Converts active-hormone-equivalent mass (mg) back to raw ester mass (mg) via `MOLECULAR_WEIGHTS`.
pub fn active_equivalent_to_raw_ester_mg(active_mg: f64, compound: CompoundId) -> f64 {
    active_mg / compound.active_mass_factor()
}

/// Converts raw ester mass (mg) to active-hormone-equivalent mass (mg) via `MOLECULAR_WEIGHTS`.
pub fn raw_ester_to_active_equivalent_mg(raw_mg: f64, compound: CompoundId) -> f64 {
    raw_mg * compound.active_mass_factor()
}

pub(crate) fn parse_route(s: &str) -> AdministrationRoute {
    match s.trim().to_ascii_lowercase().as_str() {
        "injection" | "injection_im" | "im" => AdministrationRoute::InjectionIm,
        "injection_sc" | "subq" | "sc" => AdministrationRoute::InjectionSc,
        "oral" => AdministrationRoute::Oral,
        "sublingual" => AdministrationRoute::Sublingual,
        "buccal" => AdministrationRoute::Buccal,
        "gel" | "transdermal_gel" => AdministrationRoute::TransdermalGel,
        "patch" | "patchapply" | "transdermal_patch" => AdministrationRoute::TransdermalPatch,
        "patchremove" | "patch_remove" => AdministrationRoute::PatchRemove,
        "pellet" | "subcutaneous_pellet" => AdministrationRoute::SubcutaneousPellet,
        "rectal" => AdministrationRoute::Rectal,
        "vaginal" => AdministrationRoute::Vaginal,
        "nasal" => AdministrationRoute::Nasal,
        _ => AdministrationRoute::Oral,
    }
}

pub(crate) fn parse_vehicle(s: &str) -> Option<DepotVehicle> {
    match s.trim().to_ascii_lowercase().as_str() {
        "sesame_oil" | "sesame" => Some(DepotVehicle::SesameOil),
        "cottonseed_oil" | "cottonseed" => Some(DepotVehicle::CottonseedOil),
        "castor_oil" | "castor" => Some(DepotVehicle::CastorOil),
        "peanut_sunflower_oil" | "peanut" | "sunflower" => Some(DepotVehicle::PeanutSunflowerOil),
        "mct_oil" | "mct" => Some(DepotVehicle::MctOil),
        "aqueous_microcrystal" | "aqueous" | "suspension" => {
            Some(DepotVehicle::AqueousMicrocrystal)
        }
        _ => None,
    }
}

pub(crate) fn parse_injection_site(s: &str) -> Option<InjectionSite> {
    match s.trim().to_ascii_lowercase().as_str() {
        "gluteal" => Some(InjectionSite::Gluteal),
        "vastus_lateralis" | "thigh" => Some(InjectionSite::VastusLateralis),
        "deltoid" => Some(InjectionSite::Deltoid),
        "abdominal_sc" | "abdomen" => Some(InjectionSite::AbdominalSc),
        _ => None,
    }
}

pub(crate) fn parse_skin_site(s: &str) -> Option<SkinApplicationSite> {
    match s.trim().to_ascii_lowercase().as_str() {
        "forearm" | "arm" => Some(SkinApplicationSite::Forearm),
        "abdomen" => Some(SkinApplicationSite::Abdomen),
        "thigh" => Some(SkinApplicationSite::Thigh),
        "axilla" => Some(SkinApplicationSite::Axilla),
        "scrotal_genital" | "scrotal" => Some(SkinApplicationSite::ScrotalGenital),
        _ => None,
    }
}

pub(crate) fn parse_co_application(s: &str) -> Option<TopicalCoApplication> {
    match s.trim().to_ascii_lowercase().as_str() {
        "chemical_sunscreen" | "sunscreen" => Some(TopicalCoApplication::ChemicalSunscreen),
        "occlusive_moisturizer" | "moisturizer" => {
            Some(TopicalCoApplication::OcclusiveMoisturizer)
        }
        "none" => Some(TopicalCoApplication::None),
        _ => None,
    }
}

pub(crate) fn parse_assay(s: &str) -> AssayPlatform {
    match s.trim().to_ascii_lowercase().as_str() {
        "lc_ms_ms" | "lcms" | "lc-ms/ms" => AssayPlatform::LcMsMs,
        "roche_elecsys_iii" => AssayPlatform::RocheElecsysIii,
        "beckman_access_sensitive" => AssayPlatform::BeckmanAccessSensitive,
        "beckman_access_legacy" => AssayPlatform::BeckmanAccessLegacy,
        _ => AssayPlatform::UnknownImmunoassay,
    }
}
