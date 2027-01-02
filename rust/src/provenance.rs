//! 4-Tier Parameter Evidence Provenance Registry (`EvidenceTier::TierAHumanPk` .. `TierDMechanisticPrior`).
//!
//! 1:1 Rust mirror of `ts/src/provenance/index.ts`, exposing machine-readable literature provenance,
//! executable numeric applicability bounds (`ProvenanceNumericBounds`), automatic out-of-bounds
//! downgrade (`Tier A / B -> Tier C`), and regimen active-dose evidence composition.
//!
//! Epistemic Scope: `EvidenceTier` classifies the literature source provenance of a parameter set
//! within its validated clinical bounds — NOT guaranteed individual accuracy across all populations.

use crate::{
    AdministrationRoute, CompoundId, DepotVehicle, DoseEvent, MucosalLiningType,
    RectalPlacementDepth, SkinApplicationSite, SuppositoryBase, TransdermalVehicleBase,
};

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum EvidenceTier {
    TierAHumanPk = 0,
    TierBAnimalOrIvpt = 1,
    TierCIndirectLiterature = 2,
    TierDMechanisticPrior = 3,
}

impl EvidenceTier {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::TierAHumanPk => "tier_a_human_pk",
            Self::TierBAnimalOrIvpt => "tier_b_animal_or_ivpt",
            Self::TierCIndirectLiterature => "tier_c_indirect_literature",
            Self::TierDMechanisticPrior => "tier_d_mechanistic_prior",
        }
    }

    pub const fn uncertainty_inflation_factor(self) -> f64 {
        match self {
            Self::TierAHumanPk => 1.00,
            Self::TierBAnimalOrIvpt => 1.15,
            Self::TierCIndirectLiterature => 1.25,
            Self::TierDMechanisticPrior => 1.45,
        }
    }
}

#[repr(u8)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ProvenanceSubsystem {
    CoreMath = 0,
    Injectable = 1,
    OralMucosal = 2,
    Transdermal = 3,
    Suppository = 4,
    AdjunctAntiandrogen = 5,
    ShbgBinding = 6,
    CalibrationAssay = 7,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct ProvenanceNumericBounds {
    pub dose_mg_range: Option<[f64; 2]>,
    pub concentration_mg_ml_max: Option<f64>,
    pub gel_concentration_pct_max: Option<f64>,
    pub area_cm2_range: Option<[f64; 2]>,
    pub patch_release_ug_per_day_range: Option<[f64; 2]>,
    pub crystal_particle_um_range: Option<[f64; 2]>,
}

impl ProvenanceNumericBounds {
    pub const NONE: Self = Self {
        dose_mg_range: None,
        concentration_mg_ml_max: None,
        gel_concentration_pct_max: None,
        area_cm2_range: None,
        patch_release_ug_per_day_range: None,
        crystal_particle_um_range: None,
    };
}

#[derive(Clone, Copy, Debug)]
pub struct ParameterProvenanceRecord {
    pub id: &'static str,
    pub subsystem: ProvenanceSubsystem,
    pub tier: EvidenceTier,
    pub summary_zh_cn: &'static str,
    pub summary_en: &'static str,
    pub primary_sources: &'static [&'static str],
    pub applicability_bounds: &'static str,
    pub validated_bounds: ProvenanceNumericBounds,
    pub uncertainty_inflation_factor: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct DoseEventProvenanceReport {
    pub event_id: String,
    pub governing_tier: EvidenceTier,
    pub has_mechanistic_prior: bool,
    pub out_of_validated_bounds: bool,
    pub bound_violation_reasons: Vec<String>,
    pub uncertainty_inflation_factor: f64,
    pub matched_record_ids: Vec<&'static str>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct RegimenProvenanceReport {
    pub governing_tier: EvidenceTier,
    pub has_mechanistic_prior: bool,
    pub out_of_validated_bounds_count: usize,
    pub max_uncertainty_inflation_factor: f64,
    pub tier_counts: [usize; 4],
    pub tier_share_by_active_dose_pct: [f64; 4],
    pub events: Vec<DoseEventProvenanceReport>,
}

pub const PARAMETER_PROVENANCE_REGISTRY: &[ParameterProvenanceRecord] = &[
    ParameterProvenanceRecord {
        id: "core_hypoexp_transit_kernel",
        subsystem: ProvenanceSubsystem::CoreMath,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "严格质量守恒单位面积次指数转移核与 Hermite-Genocchi 无奇点均差求解器",
        summary_en: "Mass-conserving unit-area hypoexponential transit kernel with singularity-free Hermite-Genocchi divided differences",
        primary_sources: &["Bateman 1910 linear compartmental mass balance", "de Boor 2005 divided differences of the exponential"],
        applicability_bounds: "Linear first-order transit cascades with F in (0, 1] and positive rate vector k_1..k_n",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "patch_remove_control_event",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "透皮贴片揭除截断控制事件（按配对时间窗停止零级输入并转入角质层残余洗脱）",
        summary_en: "Transdermal patch removal control event terminating zero-order input into intracutaneous depot washout",
        primary_sources: &["FDA NDA 020375 Climara PI", "FDA NDA 020538 Vivelle-Dot PI"],
        applicability_bounds: "Paired by patchId or FIFO with a preceding transdermal_patch event",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_oral_micronized",
        subsystem: ProvenanceSubsystem::OralMucosal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "口服微粉化雌二醇/戊酸雌二醇（肠道与肝脏首过硫酸/葡糖醛酸结合及 E1 转化）",
        summary_en: "Oral micronized estradiol / estradiol valerate with splanchnic first-pass conjugation and estrone conversion",
        primary_sources: &["Kuhl 2005 Climacteric (PMID 16112947)", "FDA Estrace Oral NDA 084499"],
        applicability_bounds: "0.25-8.0 mg single or divided oral doses in adults without decompensated cirrhosis",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.25, 8.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_sublingual_buccal",
        subsystem: ProvenanceSubsystem::OralMucosal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "舌下/颊黏膜微粉化雌二醇双通路模型（口腔黏膜直通体循环分支 + 唾液吞咽胃肠分支）",
        summary_en: "Dual-pathway sublingual/buccal micronized estradiol (transmucosal caval bypass + swallowed GI fraction)",
        primary_sources: &["Price et al. 1997 Obstet Gynecol (PMID 9052579)", "Burnier et al. 1981 Am J Obstet Gynecol"],
        applicability_bounds: "0.10-2.5 mg micronized tablet held 5-30 min; high swallowing variance across individuals",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.10, 2.5]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_transdermal_patch",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "商业基质型透皮雌二醇贴片（标称日释放率驱动零级透皮输入与揭除后角质层洗脱）",
        summary_en: "Commercial matrix estradiol transdermal patch driven by nominal ug/day zero-order delivery and post-removal depot decay",
        primary_sources: &["FDA NDA 020375 Climara PI", "FDA NDA 020538 Vivelle-Dot PI"],
        applicability_bounds: "12.5-250 ug/day nominal delivery over 3.5-day or 7-day wear intervals on intact abdomen/buttock skin",
        validated_bounds: ProvenanceNumericBounds {
            patch_release_ug_per_day_range: Some([12.5, 250.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_gel_hydroalcoholic_reference",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "商业低浓度（0.06%）水醇卡波姆凝胶及涂抹面密度效应",
        summary_en: "Commercial 0.06% hydroalcoholic carbomer estradiol gel with surface-area saturation kinetics",
        primary_sources: &["Jarvinen et al. 1997 Maturitas (PMID 9389778)", "FDA EstroGel NDA 021166"],
        applicability_bounds: "0.2-3.5 mg E2 at <= 0.15% w/w spread across 80-900 cm2 intact non-genital skin",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.2, 3.5]),
            gel_concentration_pct_max: Some(0.15),
            area_cm2_range: Some([80.0, 900.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_gel_propylene_glycol",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "商业 0.1% 丙二醇水醇凝胶（含水洗截断与防晒霜促渗人体试验锚点）",
        summary_en: "Commercial 0.1% propylene-glycol hydroalcoholic estradiol gel with wash-off and sunscreen interaction trials",
        primary_sources: &["FDA Divigel NDA 022038 Clinical Pharmacology Review"],
        applicability_bounds: "0.15-2.5 mg E2 at <= 0.20% w/w on 80-600 cm2 thigh/forearm skin",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.15, 2.5]),
            gel_concentration_pct_max: Some(0.20),
            area_cm2_range: Some([80.0, 600.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_spray_octisalate",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "定量水杨酸辛酯透皮喷雾（1.53 mg/喷，约 0.36x 每毫克凝胶暴露量）",
        summary_en: "Metered octisalate transdermal estradiol spray (1.53 mg/spray; ~0.36x per-mg exposure vs PG gel)",
        primary_sources: &["EMC Lenzetto 1.53 mg/spray SmPC (Product 11175)", "FDA Evamist NDA 022014"],
        applicability_bounds: "1-3 non-overlapping sprays (1.0-5.0 mg/day) on inner forearm",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([1.0, 5.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "e2_cream_emulsion_ivpt",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierBAnimalOrIvpt,
        summary_zh_cn: "药房水包油乳膏基质（VersaBase / Pentravan）基于人体离体皮肤 Franz 扩散池（IVPT）通量标定",
        summary_en: "Compounded oil-in-water cream base (VersaBase / Pentravan) calibrated from excised human skin Franz-cell IVPT flux",
        primary_sources: &["PMC12030386 human skin IVPT comparison of VersaBase vs EstroGel"],
        applicability_bounds: "Ex vivo human skin flux ratio extrapolated to in vivo systemic clearance (0.2-6.0 mg E2; <= 200 mg T/P4)",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.2, 200.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.15,
    },
    ParameterProvenanceRecord {
        id: "e2_gel_penetration_enhancers_ivpt",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierBAnimalOrIvpt,
        summary_zh_cn: "肉豆蔻酸异丙酯（IPM）、萜烯/油酸与 Transcutol 促渗体系（离体透皮扩散池增强倍率外推）",
        summary_en: "Isopropyl myristate (IPM), terpene/oleic, and Transcutol enhancers scaled from in vitro skin permeation enhancement ratios",
        primary_sources: &["PMC6311647 IPM lipid fluidization", "PMC6264261 terpene/oleic transdermal steroid permeation"],
        applicability_bounds: "1%-5% enhancer co-solvent systems (0.2-6.0 mg E2; <= 200 mg T)",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.2, 200.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.15,
    },
    ParameterProvenanceRecord {
        id: "transdermal_scrotal_permeability",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierBAnimalOrIvpt,
        summary_zh_cn: "阴囊/生殖器薄角质层高透皮倍率（综合小样本贴片/睾酮临床与区域角质层通量比）",
        summary_en: "Scrotal/genital regional stratum corneum hyper-permeability (~4.5-5.0x vs forearm/abdomen)",
        primary_sources: &["Premoli et al. 2005 scrotal vs forearm estradiol study", "Feldmann & Maibach regional permeability"],
        applicability_bounds: "Small-N clinical & regional flux data; high sensitivity to local blood flow and sweat wash-off",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.15,
    },
    ParameterProvenanceRecord {
        id: "transdermal_high_strength_compounded_scaling",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "高浓度（> 0.20% w/w）含促渗剂自配凝胶基于 Higuchi 热力学活度与面密度方程间接外推",
        summary_en: "High-strength (> 0.20% w/w) enhancer-buffered compounded gels extrapolated via Higuchi thermodynamic activity scaling",
        primary_sources: &["Higuchi 1960 thermodynamic activity law", "Jarvinen et al. 1997 (PMID 9389778)"],
        applicability_bounds: "0.20%-1.5% w/w with adequate anti-nucleant co-solvent; lacks commercial NDA human trial at >= 0.5%",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "transdermal_flash_crystallization_crust",
        subsystem: ProvenanceSubsystem::Transdermal,
        tier: EvidenceTier::TierDMechanisticPrior,
        summary_zh_cn: "高浓度（> 0.15% w/w）无助溶剂纯水醇卡波姆凝胶乙醇闪蒸析晶结壳折损（纯物理机制假设先验）",
        summary_en: "Flash-evaporation microcrystalline crusting penalty on > 0.15% w/w unenhanced hydroalcoholic gels (mechanistic hypothesis prior)",
        primary_sources: &["Higuchi supersaturation nucleation theory (no human clinical PK trial on DIY hand-sanitizer E2 gels)"],
        applicability_bounds: "Mechanistic power-law penalty; actual crust loss varies strongly with ambient humidity, rubbing duration, and carbomer grade",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.45,
    },
    ParameterProvenanceRecord {
        id: "ev_ec_eb_reference_oil_human_pk",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "商业标准浓度（5–20 mg/mL）芝麻油/棉籽油/蓖麻油雌二醇酯针剂人体临床曲线锚点",
        summary_en: "Commercial standard-strength (5-20 mg/mL) sesame/cottonseed/castor oil estradiol ester human clinical PK anchors",
        primary_sources: &["Oriowo et al. 1980", "Dusterberg & Nishino 1982", "Transfem Science 24-study injectable E2 meta-analysis"],
        applicability_bounds: "1.0-12.0 mg IM/SC in USP vegetable oil at <= 25 mg/mL with standard co-solvent fractions",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([1.0, 12.0]),
            concentration_mg_ml_max: Some(25.0),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "een_oil_perlutan_human_pk",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "庚酸雌二醇（EEn）标准油剂人体临床 PK 锚点（源自复方避孕针 Perlutan/Topasel 人体多点采样）",
        summary_en: "Estradiol enanthate (EEn) standard oil depot anchored to human clinical PK studies of Perlutan / Topasel (10 mg EEn + DHPA)",
        primary_sources: &["Wiemeyer et al. 1986", "Garza-Flores et al. 1991", "Transfem Science injectable E2 meta-analysis"],
        applicability_bounds: "2.0-15.0 mg in standard LCT oil at <= 25 mg/mL; monotherapy transfeminine SC cohorts remain sparse relative to EV",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([2.0, 15.0]),
            concentration_mg_ml_max: Some(25.0),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "eu_oil_legacy_derived",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "十一酸雌二醇（EU）油剂基于早期历史小样本 RIA 数据及亲脂分配系数间接标定",
        summary_en: "Estradiol undecylate (EU) oil depot derived from historical small-N RIA clinical series and lipophilic logP scaling",
        primary_sources: &["Geppert 1975", "Vermeulen 1975"],
        applicability_bounds: "Historical 20-100 mg IM oil series; high inter-individual terminal tail variance and zero modern LC-MS/MS RCT",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "ec_aqueous_microcrystal_cyclofem",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "环戊丙酸雌二醇（EC）药用微晶水混悬液（Cyclofem / Lunelle 5 mg 人体 LC-MS/MS 临床试验）",
        summary_en: "Estradiol cypionate (EC) pharmaceutical microcrystalline aqueous suspension (Cyclofem / Lunelle 5 mg human LC-MS/MS trials)",
        primary_sources: &["Sierra-Ramirez et al. 2011 Contraception (IM vs SC Cyclofem)", "FDA Lunelle NDA 020874"],
        applicability_bounds: "2.0-10.0 mg GMP milled d50 ~ 15-40 um sterile aqueous suspension; home-recrystallized particle distributions may deviate markedly",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([2.0, 10.0]),
            crystal_particle_um_range: Some([15.0, 40.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "eb_e2_aqueous_microcrystal_agofollin",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "高熔点 EB（Agofollin Depot）与 E2（Aquadiol）微晶水混悬液（历史作用时长结合 Noyes-Whitney 粒径方程推导）",
        summary_en: "High-melting-point EB (Agofollin Depot) and E2 (Aquadiol) microcrystalline suspensions scaled via Noyes-Whitney lattice dissolution",
        primary_sources: &["Kuhl 1990", "Transfem Science aqueous suspensions review"],
        applicability_bounds: "Derived from historical duration endpoints and crystal melting points (178-195 C) + d50^-0.82 scaling",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "een_aqueous_microcrystal_unvalidated",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierDMechanisticPrior,
        summary_zh_cn: "低熔点庚酸/戊酸雌二醇（EEn 熔点 94–96 °C）自配微晶水混悬液（零人体临床试验，纯晶格溶出机制先验）",
        summary_en: "Low-melting-point EEn/EV/EU compounded microcrystalline aqueous suspension (ZERO human clinical trials; pure lattice-dissolution prior)",
        primary_sources: &["MedChemExpress HY-B1830 melting point 94-96 C", "Noyes-Whitney / Hixson-Crowell mechanistic prior"],
        applicability_bounds: "Unvalidated mechanistic hypothesis; sensitive to recrystallization polymorphism, Ostwald ripening, and oiling-out",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.45,
    },
    ParameterProvenanceRecord {
        id: "oil_vehicle_partition_pig_depot",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierBAnimalOrIvpt,
        summary_zh_cn: "MCT、油酸乙酯、葡萄籽油、橄榄油等非药典基准载体速率比（源自猪肌注储库消失半衰期与油水分配实验）",
        summary_en: "MCT, ethyl oleate, grapeseed, and olive oil depot rate multipliers derived from porcine depot disappearance and oil-water partitioning",
        primary_sources: &["Larsen & Larsen 2009 AAPS J (PMC2782087)", "Schultz et al. 1997 (PMID 11672957)", "Kalicharan et al. 2016 (PMID 27019966)"],
        applicability_bounds: "Animal depot disappearance ordering (MCT 14 d vs Castor 20 d vs Sesame 23 d) within 1-250 mg at <= 250 mg/mL",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([1.0, 250.0]),
            concentration_mg_ml_max: Some(250.0),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.15,
    },
    ParameterProvenanceRecord {
        id: "minto_microvolume_cosolvent_scaling",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "高浓度（>= 30 mg/mL）微体积储库表面积缩放（Minto 1997 V^-0.22）与高比例 BB 迁出后过饱和尾段修正",
        summary_en: "High-concentration (>= 30 mg/mL) micro-volume surface-area scaling (Minto 1997 V^-0.22) and high-BB post-washout tailing",
        primary_sources: &["Minto et al. 1997 nandrolone volume-concentration trial (PMID 9103484)", "Kalicharan et al. 2016 (PMID 27019966)"],
        applicability_bounds: "Indirectly extrapolated from 1-4 mL nandrolone oil depots down to 0.05-0.20 mL compounded micro-volumes",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "estrogen_aqueous_cyclodextrin_extrapolated",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "非孕酮类甾体环糊精（HPβCD / SBEβCD）真水溶液注射（由 Prolutex 水针瞬时解离动力学跨化合物推导）",
        summary_en: "Non-progesterone cyclodextrin (HPbetaCD / SBEbetaCD) aqueous injection extrapolated from Prolutex inclusion-complex dissociation kinetics",
        primary_sources: &["FDA NDA 208562 Prolutex ClinPharm Review extrapolated to E2/ester esterase cleavage"],
        applicability_bounds: "Indirect cross-steroid extrapolation showing zero depot formation and rapid 1-2.5 h systemic spike",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "injectable_tween80_micellar_prior",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierDMechanisticPrior,
        summary_zh_cn: "吐温-80（Polysorbate-80）/ 丙二醇胶束水分散针剂（55% 首日破乳突释 + 45% 原位析出慢尾机制假设先验）",
        summary_en: "Polysorbate-80 (Tween-80) / PG micellar aqueous dispersion (55% Day-1 breakup burst + 45% precipitated tail mechanistic prior)",
        primary_sources: &["Surfactant dilution & in situ precipitation biopharmaceutics (no human steroid micellar PK trial)"],
        applicability_bounds: "Unvalidated mechanistic prior; burst fraction depends heavily on surfactant-to-drug ratio and local tissue fluid volume",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.45,
    },
    ParameterProvenanceRecord {
        id: "e2_p4_mucosal_suppository_human_pk",
        subsystem: ProvenanceSubsystem::Suppository,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "原生黏膜下中段直肠/阴道硬脂与可可脂栓剂（Lauritzen 1986 E2、Cyclogest 与 Mircioiu 1998 P4 人体试验）",
        summary_en: "Native-mucosa rectal/vaginal hard-fat and cocoa-butter suppositories anchored to Lauritzen 1986 (E2), Cyclogest, and Mircioiu 1998 (P4)",
        primary_sources: &["Lauritzen 1986 rectal 1 mg E2", "Mircioiu et al. 1998 (PMID 9842982)", "PMC6732017 Cyclogest 400 mg"],
        applicability_bounds: "0.25-2.5 mg E2 or 25-450 mg P4 in standard lipophilic pessaries on native rectal/vaginal mucosa",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.25, 450.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "suppository_alternative_base_and_portal_scaling",
        subsystem: ProvenanceSubsystem::Suppository,
        tier: EvidenceTier::TierCIndirectLiterature,
        summary_zh_cn: "聚乙二醇（PEG）水溶栓、上段直肠门静脉回流分流（de Boer 1982）及提前排便留存截断推导",
        summary_en: "PEG hydrophilic suppository dissolution, upper-rectal portal drainage split (de Boer 1982), and early expulsion truncation",
        primary_sources: &["de Boer et al. 1982 Clin Pharmacokinet (PMID 6126289)", "Chakmakjian & Zachariah 1987 (PMID 3612635)"],
        applicability_bounds: "Venous bypass fraction (0.74 lower vs 0.26 upper) extrapolated from human lidocaine/propranolol rectal depth studies",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.25,
    },
    ParameterProvenanceRecord {
        id: "neovaginal_mucosal_lining_prior",
        subsystem: ProvenanceSubsystem::Suppository,
        tier: EvidenceTier::TierDMechanisticPrior,
        summary_zh_cn: "术后角质化皮瓣内衬（keratinized_lining）或结肠移植内衬（colonic_lining）栓剂吸收修正（零人体 PK 对照，纯组织学先验）",
        summary_en: "Post-operative keratinized skin-flap or colonic neovaginal lining absorption modifiers (zero controlled human PK trials; histological prior)",
        primary_sources: &["Histological barrier & mesenteric drainage hypothesis (Transfem Science genital application review)"],
        applicability_bounds: "Unvalidated mechanistic prior; graft vascularization, pH, and mucus volume vary widely across surgical techniques",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.45,
    },
    ParameterProvenanceRecord {
        id: "androgen_and_prolutex_standard_human_pk",
        subsystem: ProvenanceSubsystem::Injectable,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "标准睾酮制剂（TC/TE/TU 油针、经皮凝胶/贴片/鼻用、口服淋巴 TU）与 Prolutex 25 mg HPβCD 水针人体试验锚点",
        summary_en: "Approved testosterone formulations (TC/TE/TU oil, gel, patch, nasal, oral lymphatic TU) and Prolutex 25 mg HPbetaCD aqueous P4 human PK",
        primary_sources: &["FDA NDA 208562 Prolutex", "Sator et al. 2013", "FDA Nebido/Aveed/AndroGel/Jatenzo/Natesto NDAs"],
        applicability_bounds: "Approved commercial vehicles and labeled adult dosing intervals (0.5-1000 mg T/esters; 10-300 mg P4)",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.5, 1000.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "adjunct_antiandrogen_human_pk",
        subsystem: ProvenanceSubsystem::AdjunctAntiandrogen,
        tier: EvidenceTier::TierAHumanPk,
        summary_zh_cn: "抗雄激素（CPA、比卡鲁胺 R/S、螺内酯 CES1 7α-TMS）、5α-还原酶抑制剂（FIN/DUT）与 GnRHa 微球人体 PK/PD 锚点",
        summary_en: "Anti-androgens (CPA, R/S-Bicalutamide, Spironolactone CES1 7alpha-TMS), 5alpha-R inhibitors (FIN/DUT), and GnRHa PLGA human PK/PD",
        primary_sources: &["HPRA Androcur SmPC", "Cockshott 2004 (PMID 15509184)", "PMC11944562 2025 Spironolactone PBPK", "FDA Proscar/Avodart/Lupron NDAs"],
        applicability_bounds: "Standard oral tablets (CPA, BICA, SPIRO, FIN, DUT) and 1-month PLGA depot (LEUP/TRIP) or IM oil (CPA) within 0.25-300 mg",
        validated_bounds: ProvenanceNumericBounds {
            dose_mg_range: Some([0.25, 300.0]),
            ..ProvenanceNumericBounds::NONE
        },
        uncertainty_inflation_factor: 1.00,
    },
    ParameterProvenanceRecord {
        id: "unvalidated_route_extrapolation",
        subsystem: ProvenanceSubsystem::CoreMath,
        tier: EvidenceTier::TierDMechanisticPrior,
        summary_zh_cn: "超出已发表临床给药途径组合的兜底机制外推（缺乏对应化合物×途径人体药代数据）",
        summary_en: "Fallback mechanistic extrapolation for off-label compound x route combinations lacking published human PK trials",
        primary_sources: &["Mechanistic structural fallback (unvalidated compound-route pairing)"],
        applicability_bounds: "Experimental exploration only; do not rely on absolute quantitative values without blood-test verification",
        validated_bounds: ProvenanceNumericBounds::NONE,
        uncertainty_inflation_factor: 1.45,
    },
];

pub fn get_parameter_provenance_record(id: &str) -> Option<&'static ParameterProvenanceRecord> {
    PARAMETER_PROVENANCE_REGISTRY.iter().find(|r| r.id == id)
}

#[inline]
fn is_estrogen(c: CompoundId) -> bool {
    matches!(
        c,
        CompoundId::E2
            | CompoundId::EB
            | CompoundId::EV
            | CompoundId::EC
            | CompoundId::EEn
            | CompoundId::EU
    )
}

#[inline]
fn is_androgen(c: CompoundId) -> bool {
    matches!(
        c,
        CompoundId::T | CompoundId::TC | CompoundId::TE | CompoundId::TU
    )
}

#[inline]
fn is_reference_pharmacopeial_oil(v: Option<DepotVehicle>) -> bool {
    matches!(
        v,
        None | Some(
            DepotVehicle::SesameOil | DepotVehicle::CottonseedOil | DepotVehicle::CastorOil
        )
    )
}

fn check_record_numeric_bounds(
    rec: &ParameterProvenanceRecord,
    event: &DoseEvent,
    violations: &mut Vec<String>,
) {
    let b = &rec.validated_bounds;

    if event.dose_mg > 0.0 {
        let mut dose_range = b.dose_mg_range;
        if rec.id == "e2_p4_mucosal_suppository_human_pk" {
            if event.compound == CompoundId::E2 {
                dose_range = Some([0.25, 2.5]);
            } else if event.compound == CompoundId::P4 {
                dose_range = Some([25.0, 450.0]);
            }
        } else if (rec.id == "e2_cream_emulsion_ivpt"
            || rec.id == "e2_gel_penetration_enhancers_ivpt")
            && is_estrogen(event.compound)
        {
            dose_range = Some([0.2, 6.0]);
        } else if rec.id == "androgen_and_prolutex_standard_human_pk"
            && event.compound == CompoundId::P4
        {
            dose_range = Some([10.0, 300.0]);
        }

        if let Some([min_d, max_d]) = dose_range {
            if event.dose_mg < min_d - 1e-9 || event.dose_mg > max_d + 1e-9 {
                violations.push(format!(
                    "{}: doseMg={} outside validated [{}, {}] mg",
                    rec.id, event.dose_mg, min_d, max_d
                ));
            }
        }
    }

    let conc = event.concentration_mg_ml.unwrap_or(0.0);
    if let Some(max_conc) = b.concentration_mg_ml_max {
        if conc > max_conc + 1e-9 {
            violations.push(format!(
                "{}: concentrationMgMl={} exceeds validated <= {} mg/mL",
                rec.id, conc, max_conc
            ));
        }
    }

    let pct = event.gel_concentration_pct.unwrap_or(0.0);
    if let Some(max_pct) = b.gel_concentration_pct_max {
        if pct > max_pct + 1e-9 {
            violations.push(format!(
                "{}: gelConcentrationPct={} exceeds validated <= {}% w/w",
                rec.id, pct, max_pct
            ));
        }
    }

    let area = event.area_cm2.unwrap_or(0.0);
    if let Some([min_a, max_a]) = b.area_cm2_range {
        if area > 0.0 && (area < min_a - 1e-9 || area > max_a + 1e-9) {
            violations.push(format!(
                "{}: areaCm2={} outside validated [{}, {}] cm2",
                rec.id, area, min_a, max_a
            ));
        }
    }

    let patch_rate = event.patch_release_ug_per_day.unwrap_or(0.0);
    if let Some([min_p, max_p]) = b.patch_release_ug_per_day_range {
        if patch_rate > 0.0 && (patch_rate < min_p - 1e-9 || patch_rate > max_p + 1e-9) {
            violations.push(format!(
                "{}: patchReleaseUgPerDay={} outside validated [{}, {}] ug/day",
                rec.id, patch_rate, min_p, max_p
            ));
        }
    }

    let crystal_um = event.crystal_particle_um.unwrap_or(0.0);
    if let Some([min_c, max_c]) = b.crystal_particle_um_range {
        if crystal_um > 0.0 && (crystal_um < min_c - 1e-9 || crystal_um > max_c + 1e-9) {
            violations.push(format!(
                "{}: crystalParticleUm={} outside validated [{}, {}] um",
                rec.id, crystal_um, min_c, max_c
            ));
        }
    }
}

pub fn evaluate_dose_event_provenance(event: &DoseEvent) -> DoseEventProvenanceReport {
    if event.route == AdministrationRoute::PatchRemove {
        return DoseEventProvenanceReport {
            event_id: event.id.clone(),
            governing_tier: EvidenceTier::TierAHumanPk,
            has_mechanistic_prior: false,
            out_of_validated_bounds: false,
            bound_violation_reasons: Vec::new(),
            uncertainty_inflation_factor: 1.00,
            matched_record_ids: vec!["patch_remove_control_event"],
        };
    }

    let mut matched: Vec<&'static str> = vec!["core_hypoexp_transit_kernel"];
    let c = event.compound;
    let r = event.route;
    let is_inj = matches!(
        r,
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc
    );

    if is_estrogen(c) {
        if matches!(c, CompoundId::E2 | CompoundId::EV) && r == AdministrationRoute::Oral {
            matched.push("e2_oral_micronized");
        } else if matches!(c, CompoundId::E2 | CompoundId::EV)
            && matches!(
                r,
                AdministrationRoute::Sublingual | AdministrationRoute::Buccal
            )
        {
            matched.push("e2_sublingual_buccal");
        } else if c == CompoundId::E2 && r == AdministrationRoute::TransdermalPatch {
            matched.push("e2_transdermal_patch");
            if event.skin_site == Some(SkinApplicationSite::ScrotalGenital) {
                matched.push("transdermal_scrotal_permeability");
            }
        } else if c == CompoundId::E2 && r == AdministrationRoute::TransdermalGel {
            let base = event
                .transdermal_base
                .unwrap_or(TransdermalVehicleBase::HydroalcoholicCarbomer);
            let pct = event.gel_concentration_pct.unwrap_or(0.0);
            match base {
                TransdermalVehicleBase::HydroalcoholicCarbomer => {
                    matched.push("e2_gel_hydroalcoholic_reference");
                    if pct > 0.15 {
                        matched.push("transdermal_flash_crystallization_crust");
                    }
                }
                TransdermalVehicleBase::PropyleneGlycolGel => {
                    matched.push("e2_gel_propylene_glycol");
                    if pct > 0.20 {
                        matched.push("transdermal_high_strength_compounded_scaling");
                    }
                }
                TransdermalVehicleBase::OctisalateSpray => {
                    matched.push("e2_spray_octisalate");
                }
                TransdermalVehicleBase::CreamEmulsion => {
                    matched.push("e2_cream_emulsion_ivpt");
                }
                TransdermalVehicleBase::IpmEnhancedGel
                | TransdermalVehicleBase::TerpeneOleicGel
                | TransdermalVehicleBase::TranscutolGel => {
                    matched.push("e2_gel_penetration_enhancers_ivpt");
                    if pct > 0.20 {
                        matched.push("transdermal_high_strength_compounded_scaling");
                    }
                }
            }
            if event.skin_site == Some(SkinApplicationSite::ScrotalGenital) {
                matched.push("transdermal_scrotal_permeability");
            }
        } else if c == CompoundId::E2
            && matches!(r, AdministrationRoute::Rectal | AdministrationRoute::Vaginal)
        {
            matched.push("e2_p4_mucosal_suppository_human_pk");
            if matches!(
                event.suppository_base,
                Some(
                    SuppositoryBase::PegMacrogol
                        | SuppositoryBase::EmulsifyingFat
                        | SuppositoryBase::OilSoftgelCapsule
                )
            ) || event.rectal_depth == Some(RectalPlacementDepth::UpperPortal)
                || event.retention_hours.unwrap_or(0.0) > 0.0
            {
                matched.push("suppository_alternative_base_and_portal_scaling");
            }
            if matches!(
                event.mucosal_lining,
                Some(MucosalLiningType::KeratinizedLining | MucosalLiningType::ColonicLining)
            ) {
                matched.push("neovaginal_mucosal_lining_prior");
            }
        } else if c == CompoundId::E2 && r == AdministrationRoute::SubcutaneousPellet {
            matched.push("androgen_and_prolutex_standard_human_pk");
        } else if is_inj {
            match event.vehicle {
                Some(DepotVehicle::AqueousMicrocrystal) => match c {
                    CompoundId::EC => matched.push("ec_aqueous_microcrystal_cyclofem"),
                    CompoundId::EB | CompoundId::E2 => {
                        matched.push("eb_e2_aqueous_microcrystal_agofollin")
                    }
                    _ => matched.push("een_aqueous_microcrystal_unvalidated"),
                },
                Some(DepotVehicle::AqueousCyclodextrin) => {
                    matched.push("estrogen_aqueous_cyclodextrin_extrapolated");
                }
                Some(DepotVehicle::AqueousMicellarEmulsion) => {
                    matched.push("injectable_tween80_micellar_prior");
                }
                _ => {
                    match c {
                        CompoundId::EB | CompoundId::EV | CompoundId::EC => {
                            matched.push("ev_ec_eb_reference_oil_human_pk")
                        }
                        CompoundId::EEn => matched.push("een_oil_perlutan_human_pk"),
                        CompoundId::EU => matched.push("eu_oil_legacy_derived"),
                        _ => matched.push("eb_e2_aqueous_microcrystal_agofollin"),
                    }
                    if !is_reference_pharmacopeial_oil(event.vehicle) {
                        matched.push("oil_vehicle_partition_pig_depot");
                    }
                    if event.concentration_mg_ml.unwrap_or(0.0) >= 30.0
                        || event.benzyl_benzoate_fraction.unwrap_or(-1.0) > 0.22
                    {
                        matched.push("minto_microvolume_cosolvent_scaling");
                    }
                }
            }
        } else {
            matched.push("unvalidated_route_extrapolation");
        }
    } else if is_androgen(c) {
        if is_inj {
            match event.vehicle {
                Some(DepotVehicle::AqueousMicellarEmulsion) => {
                    matched.push("injectable_tween80_micellar_prior");
                }
                Some(DepotVehicle::AqueousCyclodextrin) => {
                    matched.push("estrogen_aqueous_cyclodextrin_extrapolated");
                }
                Some(DepotVehicle::AqueousMicrocrystal) => {
                    matched.push("eb_e2_aqueous_microcrystal_agofollin");
                }
                _ => {
                    matched.push("androgen_and_prolutex_standard_human_pk");
                    if !is_reference_pharmacopeial_oil(event.vehicle) {
                        matched.push("oil_vehicle_partition_pig_depot");
                    }
                    if event.concentration_mg_ml.unwrap_or(0.0) >= 280.0 {
                        matched.push("minto_microvolume_cosolvent_scaling");
                    }
                }
            }
        } else if (c == CompoundId::T
            && matches!(
                r,
                AdministrationRoute::TransdermalGel
                    | AdministrationRoute::TransdermalPatch
                    | AdministrationRoute::Nasal
                    | AdministrationRoute::SubcutaneousPellet
            ))
            || (c == CompoundId::TU && r == AdministrationRoute::Oral)
        {
            matched.push("androgen_and_prolutex_standard_human_pk");
            if r == AdministrationRoute::TransdermalGel {
                let base = event
                    .transdermal_base
                    .unwrap_or(TransdermalVehicleBase::HydroalcoholicCarbomer);
                let pct = event.gel_concentration_pct.unwrap_or(0.0);
                if base == TransdermalVehicleBase::CreamEmulsion {
                    matched.push("e2_cream_emulsion_ivpt");
                } else if matches!(
                    base,
                    TransdermalVehicleBase::IpmEnhancedGel
                        | TransdermalVehicleBase::TerpeneOleicGel
                        | TransdermalVehicleBase::TranscutolGel
                ) {
                    matched.push("e2_gel_penetration_enhancers_ivpt");
                } else if base == TransdermalVehicleBase::HydroalcoholicCarbomer && pct > 2.5 {
                    matched.push("transdermal_flash_crystallization_crust");
                }
            }
            if event.skin_site == Some(SkinApplicationSite::ScrotalGenital) {
                matched.push("transdermal_scrotal_permeability");
            }
        } else {
            matched.push("unvalidated_route_extrapolation");
        }
    } else if c == CompoundId::P4 {
        if r == AdministrationRoute::Oral {
            matched.push("androgen_and_prolutex_standard_human_pk");
        } else if matches!(r, AdministrationRoute::Rectal | AdministrationRoute::Vaginal) {
            matched.push("e2_p4_mucosal_suppository_human_pk");
            if event.suppository_base == Some(SuppositoryBase::PegMacrogol)
                || event.rectal_depth == Some(RectalPlacementDepth::UpperPortal)
                || event.retention_hours.unwrap_or(0.0) > 0.0
            {
                matched.push("suppository_alternative_base_and_portal_scaling");
            }
            if matches!(
                event.mucosal_lining,
                Some(MucosalLiningType::KeratinizedLining | MucosalLiningType::ColonicLining)
            ) {
                matched.push("neovaginal_mucosal_lining_prior");
            }
        } else if is_inj {
            match event.vehicle {
                Some(DepotVehicle::AqueousCyclodextrin) => {
                    matched.push("androgen_and_prolutex_standard_human_pk");
                }
                Some(
                    DepotVehicle::AqueousMicellarEmulsion | DepotVehicle::AqueousMicrocrystal,
                ) => {
                    matched.push("injectable_tween80_micellar_prior");
                }
                _ => {
                    matched.push("androgen_and_prolutex_standard_human_pk");
                    if !is_reference_pharmacopeial_oil(event.vehicle) {
                        matched.push("oil_vehicle_partition_pig_depot");
                    }
                }
            }
        } else if r == AdministrationRoute::TransdermalGel
            && event.transdermal_base == Some(TransdermalVehicleBase::CreamEmulsion)
        {
            matched.push("e2_cream_emulsion_ivpt");
        } else {
            matched.push("unvalidated_route_extrapolation");
        }
    } else {
        let valid_approved = (c == CompoundId::CPA
            && (r == AdministrationRoute::Oral || is_inj))
            || (matches!(
                c,
                CompoundId::BICA | CompoundId::SPIRO | CompoundId::FIN | CompoundId::DUT
            ) && r == AdministrationRoute::Oral)
            || (matches!(c, CompoundId::LEUP | CompoundId::TRIP) && is_inj);
        if valid_approved {
            matched.push("adjunct_antiandrogen_human_pk");
        } else {
            matched.push("unvalidated_route_extrapolation");
        }
    }

    let mut governing_tier = EvidenceTier::TierAHumanPk;
    let mut max_inflation = 1.00_f64;
    let mut bound_violations = Vec::new();

    for id in &matched {
        if let Some(rec) = get_parameter_provenance_record(id) {
            if rec.tier > governing_tier {
                governing_tier = rec.tier;
            }
            if rec.uncertainty_inflation_factor > max_inflation {
                max_inflation = rec.uncertainty_inflation_factor;
            }
            check_record_numeric_bounds(rec, event, &mut bound_violations);
        }
    }

    let out_of_validated_bounds = !bound_violations.is_empty();
    if out_of_validated_bounds && governing_tier < EvidenceTier::TierCIndirectLiterature {
        governing_tier = EvidenceTier::TierCIndirectLiterature;
        if max_inflation < 1.30 {
            max_inflation = 1.30;
        }
    }

    DoseEventProvenanceReport {
        event_id: event.id.clone(),
        governing_tier,
        has_mechanistic_prior: governing_tier == EvidenceTier::TierDMechanisticPrior,
        out_of_validated_bounds,
        bound_violation_reasons: bound_violations,
        uncertainty_inflation_factor: max_inflation,
        matched_record_ids: matched,
    }
}

pub fn evaluate_regimen_provenance(events: &[DoseEvent]) -> RegimenProvenanceReport {
    let mut counts = [0usize; 4];
    let mut active_dose_by_tier = [0.0_f64; 4];
    let mut total_active_dose_mg = 0.0_f64;
    let mut reports = Vec::with_capacity(events.len());
    let mut governing_tier = EvidenceTier::TierAHumanPk;
    let mut max_inflation = 1.00_f64;
    let mut out_of_bounds_count = 0usize;

    for ev in events {
        let rep = evaluate_dose_event_provenance(ev);
        let tier_idx = rep.governing_tier as usize;
        counts[tier_idx] += 1;
        if rep.out_of_validated_bounds {
            out_of_bounds_count += 1;
        }
        if ev.route != AdministrationRoute::PatchRemove && ev.dose_mg > 0.0 {
            let active_mg = ev.dose_mg * ev.compound.active_mass_factor();
            active_dose_by_tier[tier_idx] += active_mg;
            total_active_dose_mg += active_mg;
        }
        if rep.governing_tier > governing_tier {
            governing_tier = rep.governing_tier;
        }
        if rep.uncertainty_inflation_factor > max_inflation {
            max_inflation = rep.uncertainty_inflation_factor;
        }
        reports.push(rep);
    }

    let tier_share_by_active_dose_pct = if total_active_dose_mg > 1e-12 {
        [
            100.0 * active_dose_by_tier[0] / total_active_dose_mg,
            100.0 * active_dose_by_tier[1] / total_active_dose_mg,
            100.0 * active_dose_by_tier[2] / total_active_dose_mg,
            100.0 * active_dose_by_tier[3] / total_active_dose_mg,
        ]
    } else {
        [0.0; 4]
    };

    RegimenProvenanceReport {
        governing_tier,
        has_mechanistic_prior: governing_tier == EvidenceTier::TierDMechanisticPrior,
        out_of_validated_bounds_count: out_of_bounds_count,
        max_uncertainty_inflation_factor: max_inflation,
        tier_counts: counts,
        tier_share_by_active_dose_pct,
        events: reports,
    }
}
