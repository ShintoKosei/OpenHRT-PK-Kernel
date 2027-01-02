//! Shared unit normalizers, stoichiometry converters, and deterministic v1.1.0
//! compounded formulation hint extractor (zero external crates, zero `.unwrap()`).

use crate::{
    AdministrationRoute, AssayPlatform, CompoundId, DepotVehicle, DoseEvent, InjectionSite,
    LabObservation, MucosalLiningType, RectalPlacementDepth, SkinApplicationSite, SuppositoryBase,
    TopicalCoApplication, TransdermalVehicleBase,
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

#[derive(Clone, Copy, Debug, Default)]
pub struct CompoundedFormulationHints {
    pub route_override: Option<AdministrationRoute>,
    pub vehicle: Option<DepotVehicle>,
    pub concentration_mg_ml: Option<f64>,
    pub injection_volume_ml: Option<f64>,
    pub benzyl_alcohol_fraction: Option<f64>,
    pub benzyl_benzoate_fraction: Option<f64>,
    pub crystal_particle_um: Option<f64>,
    pub transdermal_base: Option<TransdermalVehicleBase>,
    pub gel_concentration_pct: Option<f64>,
    pub suppository_base: Option<SuppositoryBase>,
    pub rectal_depth: Option<RectalPlacementDepth>,
    pub retention_hours: Option<f64>,
    pub mucosal_lining: Option<MucosalLiningType>,
    pub ambiguous_bare_aqueous: bool,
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

pub fn normalize_fraction_or_percent(val: Option<f64>) -> Option<f64> {
    let v = val?;
    if !v.is_finite() || v < 0.0 {
        return None;
    }
    Some(if v > 1.0 { (v / 100.0).min(1.0) } else { v })
}

pub(crate) fn parse_route(s: &str) -> AdministrationRoute {
    match s.trim().to_lowercase().as_str() {
        "injection" | "injection_im" | "im" | "肌注" | "肌肉注射" => {
            AdministrationRoute::InjectionIm
        }
        "injection_sc" | "subq" | "sc" | "皮下" | "皮下注射" => {
            AdministrationRoute::InjectionSc
        }
        "oral" | "口服" => AdministrationRoute::Oral,
        "sublingual" | "sl" | "舌下" => AdministrationRoute::Sublingual,
        "buccal" | "颊含" => AdministrationRoute::Buccal,
        "gel" | "cream" | "spray" | "transdermal" | "transdermal_gel" | "凝胶" | "乳膏" | "喷雾" => {
            AdministrationRoute::TransdermalGel
        }
        "patch" | "patchapply" | "transdermal_patch" | "贴片" => {
            AdministrationRoute::TransdermalPatch
        }
        "patchremove" | "patch_remove" => AdministrationRoute::PatchRemove,
        "pellet" | "subcutaneous_pellet" | "埋植" => AdministrationRoute::SubcutaneousPellet,
        "rectal" | "suppository" | "直肠" | "栓剂" | "塞药" => AdministrationRoute::Rectal,
        "vaginal" | "pessary" | "阴道" => AdministrationRoute::Vaginal,
        "nasal" | "鼻喷" => AdministrationRoute::Nasal,
        _ => AdministrationRoute::Oral,
    }
}

pub(crate) fn parse_vehicle(s: &str) -> Option<DepotVehicle> {
    match s.trim().to_lowercase().as_str() {
        "sesame_oil" | "sesame" | "芝麻油" => Some(DepotVehicle::SesameOil),
        "cottonseed_oil" | "cottonseed" | "棉籽油" => Some(DepotVehicle::CottonseedOil),
        "castor_oil" | "castor" | "蓖麻油" => Some(DepotVehicle::CastorOil),
        "peanut_sunflower_oil" | "peanut" | "sunflower" | "arachis" | "花生油" | "葵花籽油" => {
            Some(DepotVehicle::PeanutSunflowerOil)
        }
        "grapeseed_oil" | "grapeseed" | "gso" | "葡萄籽油" => Some(DepotVehicle::GrapeseedOil),
        "olive_oil" | "olive" | "橄榄油" => Some(DepotVehicle::OliveOil),
        "mct_oil" | "mct" | "miglyol" | "viscoleo" | "中链甘油三酯" => {
            Some(DepotVehicle::MctOil)
        }
        "ethyl_oleate" | "eo" | "油酸乙酯" => Some(DepotVehicle::EthylOleate),
        "aqueous_microcrystal"
        | "aqueous"
        | "suspension"
        | "microcrystal"
        | "微晶"
        | "微晶水混悬"
        | "水混悬液" => Some(DepotVehicle::AqueousMicrocrystal),
        "aqueous_cyclodextrin"
        | "cyclodextrin"
        | "hpbcd"
        | "hpβcd"
        | "hp-beta-cd"
        | "sbebcd"
        | "环糊精" => Some(DepotVehicle::AqueousCyclodextrin),
        "aqueous_micellar_emulsion"
        | "micellar"
        | "tween80"
        | "tween-80"
        | "polysorbate"
        | "吐温80"
        | "胶束水剂" => Some(DepotVehicle::AqueousMicellarEmulsion),
        _ => None,
    }
}

pub(crate) fn parse_transdermal_base(s: &str) -> Option<TransdermalVehicleBase> {
    match s.trim().to_lowercase().as_str() {
        "hydroalcoholic_carbomer" | "carbomer" | "oestrogel" | "estrogel" => {
            Some(TransdermalVehicleBase::HydroalcoholicCarbomer)
        }
        "propylene_glycol_gel" | "pg_gel" | "divigel" | "sandrena" | "estreva" => {
            Some(TransdermalVehicleBase::PropyleneGlycolGel)
        }
        "ipm_enhanced_gel" | "ipm" | "isopropyl_myristate" => {
            Some(TransdermalVehicleBase::IpmEnhancedGel)
        }
        "terpene_oleic_gel" | "terpene" | "limonene" | "oleic" => {
            Some(TransdermalVehicleBase::TerpeneOleicGel)
        }
        "transcutol_gel" | "transcutol" | "degee" => Some(TransdermalVehicleBase::TranscutolGel),
        "cream_emulsion" | "cream" | "versabase" | "pentravan" => {
            Some(TransdermalVehicleBase::CreamEmulsion)
        }
        "octisalate_spray" | "spray" | "lenzetto" | "evamist" => {
            Some(TransdermalVehicleBase::OctisalateSpray)
        }
        _ => None,
    }
}

pub(crate) fn parse_suppository_base(s: &str) -> Option<SuppositoryBase> {
    match s.trim().to_lowercase().as_str() {
        "hard_fat_witepsol" | "witepsol" | "hard_fat" | "cyclogest" => {
            Some(SuppositoryBase::HardFatWitepsol)
        }
        "cocoa_butter" | "butyrum_cacao" | "可可脂" => Some(SuppositoryBase::CocoaButter),
        "emulsifying_fat" | "massa_estarinum" => Some(SuppositoryBase::EmulsifyingFat),
        "oil_softgel_capsule" | "softgel" | "utrogestan" | "prometrium" => {
            Some(SuppositoryBase::OilSoftgelCapsule)
        }
        "peg_macrogol" | "peg" | "macrogol" => Some(SuppositoryBase::PegMacrogol),
        _ => None,
    }
}

pub(crate) fn parse_rectal_depth(s: &str) -> Option<RectalPlacementDepth> {
    match s.trim().to_lowercase().as_str() {
        "lower_middle" | "lower" | "middle" | "shallow" => Some(RectalPlacementDepth::LowerMiddle),
        "upper_portal" | "upper" | "deep" | "portal" => Some(RectalPlacementDepth::UpperPortal),
        _ => None,
    }
}

pub(crate) fn parse_mucosal_lining(s: &str) -> Option<MucosalLiningType> {
    match s.trim().to_lowercase().as_str() {
        "native_mucosa" | "mucosa" => Some(MucosalLiningType::NativeMucosa),
        "keratinized_lining" | "keratinized" | "skin_lined" => {
            Some(MucosalLiningType::KeratinizedLining)
        }
        "colonic_lining" | "colonic" => Some(MucosalLiningType::ColonicLining),
        _ => None,
    }
}

pub(crate) fn parse_injection_site(s: &str) -> Option<InjectionSite> {
    match s.trim().to_lowercase().as_str() {
        "gluteal" | "臀部" | "臀大肌" => Some(InjectionSite::Gluteal),
        "vastus_lateralis" | "thigh" | "大腿" | "股外侧肌" => {
            Some(InjectionSite::VastusLateralis)
        }
        "deltoid" | "三角肌" => Some(InjectionSite::Deltoid),
        "abdominal_sc" | "abdomen" | "腹部" => Some(InjectionSite::AbdominalSc),
        _ => None,
    }
}

pub(crate) fn parse_skin_site(s: &str) -> Option<SkinApplicationSite> {
    match s.trim().to_lowercase().as_str() {
        "forearm" | "arm" | "前臂" => Some(SkinApplicationSite::Forearm),
        "abdomen" | "腹部" => Some(SkinApplicationSite::Abdomen),
        "thigh" | "大腿" => Some(SkinApplicationSite::Thigh),
        "axilla" | "腋下" => Some(SkinApplicationSite::Axilla),
        "scrotal_genital" | "scrotal" => Some(SkinApplicationSite::ScrotalGenital),
        _ => None,
    }
}

pub(crate) fn parse_co_application(s: &str) -> Option<TopicalCoApplication> {
    match s.trim().to_lowercase().as_str() {
        "chemical_sunscreen" | "sunscreen" => Some(TopicalCoApplication::ChemicalSunscreen),
        "occlusive_moisturizer" | "moisturizer" => {
            Some(TopicalCoApplication::OcclusiveMoisturizer)
        }
        "none" => Some(TopicalCoApplication::None),
        _ => None,
    }
}

pub(crate) fn parse_assay(s: &str) -> AssayPlatform {
    match s.trim().to_lowercase().as_str() {
        "lc_ms_ms" | "lcms" | "lc-ms/ms" => AssayPlatform::LcMsMs,
        "roche_elecsys_iii" => AssayPlatform::RocheElecsysIii,
        "beckman_access_sensitive" => AssayPlatform::BeckmanAccessSensitive,
        "beckman_access_legacy" => AssayPlatform::BeckmanAccessLegacy,
        _ => AssayPlatform::UnknownImmunoassay,
    }
}

fn contains_any(lower: &str, keys: &[&str]) -> bool {
    keys.iter().any(|k| lower.contains(k))
}

fn parse_trailing_number_before(s: &str, idx: usize) -> Option<f64> {
    let prefix = s.get(..idx)?.trim_end();
    let end = prefix.len();
    let mut start = end;
    for (pos, ch) in prefix.char_indices().rev() {
        if ch.is_ascii_digit() || ch == '.' {
            start = pos;
        } else {
            break;
        }
    }
    if start == end {
        return None;
    }
    prefix.get(start..end)?.parse::<f64>().ok()
}

fn find_number_before_unit(lower: &str, units: &[&str]) -> Option<f64> {
    for unit in units {
        let mut offset = 0usize;
        while let Some(rel) = lower.get(offset..).and_then(|s| s.find(unit)) {
            let idx = offset + rel;
            if let Some(v) = parse_trailing_number_before(lower, idx) {
                return Some(v);
            }
            offset = idx + unit.len();
        }
    }
    None
}

fn find_percent_before_label(lower: &str, labels: &[&str]) -> Option<f64> {
    for label in labels {
        let mut offset = 0usize;
        while let Some(rel) = lower.get(offset..).and_then(|s| s.find(label)) {
            let idx = offset + rel;
            let before = lower.get(..idx).unwrap_or("").trim_end();
            if before.ends_with('%') {
                if let Some(pct_idx) = before.rfind('%') {
                    if let Some(v) = parse_trailing_number_before(before, pct_idx) {
                        return Some(v);
                    }
                }
            }
            offset = idx + label.len();
        }
    }
    None
}

/// Deterministically extracts compounded biopharmaceutic parameters from free-text
/// `note` / `memo` / `customName` fields exported by legacy trackers.
pub fn parse_compounded_hints_from_text(
    raw_text: &str,
    current_route: AdministrationRoute,
) -> CompoundedFormulationHints {
    let text = raw_text.trim();
    if text.is_empty() {
        return CompoundedFormulationHints::default();
    }
    let lower = text.to_lowercase();
    let mut hints = CompoundedFormulationHints::default();

    if current_route == AdministrationRoute::Oral {
        if contains_any(&lower, &["直肠", "栓剂", "塞药", "rectal", "suppository"]) {
            hints.route_override = Some(AdministrationRoute::Rectal);
        } else if contains_any(&lower, &["阴道", "vaginal", "pessary"]) {
            hints.route_override = Some(AdministrationRoute::Vaginal);
        }
    }
    let effective = hints.route_override.unwrap_or(current_route);
    let is_inj = matches!(
        effective,
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc
    );
    let is_td = effective == AdministrationRoute::TransdermalGel;
    let is_supp = matches!(
        effective,
        AdministrationRoute::Rectal | AdministrationRoute::Vaginal
    );

    if is_inj {
        if contains_any(
            &lower,
            &[
                "hpβcd",
                "hpbcd",
                "hp-bcd",
                "sbebcd",
                "sbeβcd",
                "cyclodextrin",
                "环糊精",
                "包合",
                "prolutex",
                "lubion",
            ],
        ) {
            hints.vehicle = Some(DepotVehicle::AqueousCyclodextrin);
        } else if contains_any(
            &lower,
            &["tween-80", "tween80", "tween 80", "polysorbate", "吐温", "胶束", "micellar"],
        ) {
            hints.vehicle = Some(DepotVehicle::AqueousMicellarEmulsion);
        } else if contains_any(
            &lower,
            &[
                "microcrystal",
                "微晶",
                "水混悬",
                "水悬",
                "suspension",
                "cyclofem",
                "agofollin",
                "aquadiol",
            ],
        ) {
            hints.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
        } else if contains_any(&lower, &["水剂", "水针", "aqueous", "water-based", "water based"]) {
            hints.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
            hints.ambiguous_bare_aqueous = true;
        } else if contains_any(&lower, &["ethyl oleate", "油酸乙酯"]) {
            hints.vehicle = Some(DepotVehicle::EthylOleate);
        } else if contains_any(&lower, &["mct", "miglyol", "viscoleo", "中链"]) {
            hints.vehicle = Some(DepotVehicle::MctOil);
        } else if contains_any(&lower, &["castor", "蓖麻油", "progynon"]) {
            hints.vehicle = Some(DepotVehicle::CastorOil);
        } else if contains_any(&lower, &["grapeseed", "gso", "葡萄籽油"]) {
            hints.vehicle = Some(DepotVehicle::GrapeseedOil);
        } else if contains_any(&lower, &["olive", "橄榄油"]) {
            hints.vehicle = Some(DepotVehicle::OliveOil);
        } else if contains_any(&lower, &["cottonseed", "棉籽油"]) {
            hints.vehicle = Some(DepotVehicle::CottonseedOil);
        } else if contains_any(&lower, &["peanut", "sunflower", "arachis", "花生油", "葵花籽油"]) {
            hints.vehicle = Some(DepotVehicle::PeanutSunflowerOil);
        } else if contains_any(&lower, &["sesame", "芝麻油"]) {
            hints.vehicle = Some(DepotVehicle::SesameOil);
        }

        if let Some(c) = find_number_before_unit(&lower, &["mg/ml", "mg / ml"]) {
            if (1.0..=350.0).contains(&c) {
                hints.concentration_mg_ml = Some(c);
            }
        }
        if let Some(pct) = find_percent_before_label(&lower, &["bb", "苯甲酸苄酯", "benzyl benzoate"])
        {
            if (0.0..=60.0).contains(&pct) {
                hints.benzyl_benzoate_fraction = Some(pct / 100.0);
            }
        }
        if let Some(pct) = find_percent_before_label(&lower, &["ba", "苯甲醇", "benzyl alcohol"]) {
            if (0.0..=25.0).contains(&pct) {
                hints.benzyl_alcohol_fraction = Some(pct / 100.0);
            }
        }
        if let Some(d) = find_number_before_unit(&lower, &["μm", "µm", "um", "微米"]) {
            if (3.0..=250.0).contains(&d) {
                hints.crystal_particle_um = Some(d);
            }
        }
    }

    if is_td {
        if contains_any(&lower, &["lenzetto", "evamist", "octisalate", "水杨酸辛酯", "喷雾", "spray"])
        {
            hints.transdermal_base = Some(TransdermalVehicleBase::OctisalateSpray);
        } else if contains_any(&lower, &["versabase", "pentravan", "乳膏", "面霜", "cream"]) {
            hints.transdermal_base = Some(TransdermalVehicleBase::CreamEmulsion);
        } else if contains_any(&lower, &["ipm", "isopropyl myristate", "肉豆蔻酸异丙酯"]) {
            hints.transdermal_base = Some(TransdermalVehicleBase::IpmEnhancedGel);
        } else if contains_any(
            &lower,
            &["limonene", "cineole", "niaouli", "terpene", "oleic", "柠檬烯", "桉叶", "油酸", "萜"],
        ) {
            hints.transdermal_base = Some(TransdermalVehicleBase::TerpeneOleicGel);
        } else if contains_any(&lower, &["transcutol", "degee", "二乙二醇单乙醚"]) {
            hints.transdermal_base = Some(TransdermalVehicleBase::TranscutolGel);
        } else if contains_any(&lower, &["divigel", "sandrena", "estreva", "propylene glycol", "丙二醇"])
        {
            hints.transdermal_base = Some(TransdermalVehicleBase::PropyleneGlycolGel);
        } else if contains_any(&lower, &["oestrogel", "estrogel", "爱斯妥", "卡波姆", "carbomer"]) {
            hints.transdermal_base = Some(TransdermalVehicleBase::HydroalcoholicCarbomer);
        }

        // First % number not immediately followed by enhancer label (ipm/pg/etoh/乙醇/酒精/丙二醇)
        let mut offset = 0usize;
        while let Some(rel) = lower.get(offset..).and_then(|s| s.find('%')) {
            let idx = offset + rel;
            let after = lower.get(idx + 1..).unwrap_or("").trim_start();
            let is_enhancer = contains_any(
                after,
                &[],
            ) || ["ipm", "pg", "etoh", "乙醇", "酒精", "丙二醇"]
                .iter()
                .any(|e| after.starts_with(e));
            if !is_enhancer {
                if let Some(p) = parse_trailing_number_before(&lower, idx) {
                    if (0.02..=2.5).contains(&p) {
                        hints.gel_concentration_pct = Some(p);
                        break;
                    }
                }
            }
            offset = idx + 1;
        }
    }

    if is_supp {
        if contains_any(&lower, &["peg", "macrogol", "聚乙二醇", "水溶基质"]) {
            hints.suppository_base = Some(SuppositoryBase::PegMacrogol);
        } else if contains_any(&lower, &["cocoa butter", "butyrum cacao", "可可脂"]) {
            hints.suppository_base = Some(SuppositoryBase::CocoaButter);
        } else if contains_any(&lower, &["massa estarinum", "emulsifying fat", "乳化脂肪"]) {
            hints.suppository_base = Some(SuppositoryBase::EmulsifyingFat);
        } else if contains_any(
            &lower,
            &["softgel", "utrogestan", "prometrium", "安琪坦", "软胶囊", "刺破"],
        ) {
            hints.suppository_base = Some(SuppositoryBase::OilSoftgelCapsule);
        } else if contains_any(&lower, &["witepsol", "hard fat", "cyclogest", "半合成硬脂", "硬脂"])
        {
            hints.suppository_base = Some(SuppositoryBase::HardFatWitepsol);
        }

        if contains_any(&lower, &["upper_portal", "upper portal", "portal", "上段", "深塞", "过深", "门脉"])
        {
            hints.rectal_depth = Some(RectalPlacementDepth::UpperPortal);
        } else if contains_any(&lower, &["lower_middle", "下段", "中段", "浅塞", "浅置"]) {
            hints.rectal_depth = Some(RectalPlacementDepth::LowerMiddle);
        }

        if contains_any(&lower, &["keratinized", "skin-lined", "皮瓣", "角质化"]) {
            hints.mucosal_lining = Some(MucosalLiningType::KeratinizedLining);
        } else if contains_any(&lower, &["colonic", "结肠"]) {
            hints.mucosal_lining = Some(MucosalLiningType::ColonicLining);
        }

        if let Some(h) = find_number_before_unit(&lower, &["小时", "hours", "hour", "hrs", "hr", "h"]) {
            if (0.1..=24.0).contains(&h) {
                hints.retention_hours = Some(h);
            }
        }
    }

    hints
}

pub(crate) fn apply_hints_to_event(ev: &mut DoseEvent, hints: &CompoundedFormulationHints) {
    if let Some(r) = hints.route_override {
        ev.route = r;
    }
    if ev.vehicle.is_none() {
        ev.vehicle = hints.vehicle;
    }
    if ev.concentration_mg_ml.is_none() {
        ev.concentration_mg_ml = hints.concentration_mg_ml;
    }
    if ev.injection_volume_ml.is_none() {
        ev.injection_volume_ml = hints.injection_volume_ml;
    }
    if ev.benzyl_alcohol_fraction.is_none() {
        ev.benzyl_alcohol_fraction = hints.benzyl_alcohol_fraction;
    }
    if ev.benzyl_benzoate_fraction.is_none() {
        ev.benzyl_benzoate_fraction = hints.benzyl_benzoate_fraction;
    }
    if ev.crystal_particle_um.is_none() {
        ev.crystal_particle_um = hints.crystal_particle_um;
    }
    if ev.transdermal_base.is_none() {
        ev.transdermal_base = hints.transdermal_base;
    }
    if ev.gel_concentration_pct.is_none() {
        ev.gel_concentration_pct = hints.gel_concentration_pct;
    }
    if ev.suppository_base.is_none() {
        ev.suppository_base = hints.suppository_base;
    }
    if ev.rectal_depth.is_none() {
        ev.rectal_depth = hints.rectal_depth;
    }
    if ev.retention_hours.is_none() {
        ev.retention_hours = hints.retention_hours;
    }
    if ev.mucosal_lining.is_none() {
        ev.mucosal_lining = hints.mucosal_lining;
    }
}
