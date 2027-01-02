/**
 * 4-Tier Parameter Evidence Provenance Registry & Executable Applicability Bounds (`v1.2.0`).
 *
 * IMPORTANT EPISTEMIC SCOPE:
 * `EvidenceTier` classifies the *empirical literature source provenance* of a parameter set
 * *within its validated clinical bounds* (`validatedBounds`). It does NOT guarantee individual
 * predictive accuracy across arbitrary patient populations, comorbidities, or unvalidated
 * supraphysiologic dosing regimes. Whenever a `DoseEvent` exceeds `validatedBounds`, Tier A / B
 * records automatically downgrade to `tier_c_indirect_literature` (`outOfValidatedBounds = true`).
 */
import type {
  AdministrationRoute,
  CompoundId,
  DoseEvent,
} from '../openhrt_pk_kernel.js';

export type EvidenceTier =
  | 'tier_a_human_pk'
  | 'tier_b_animal_or_ivpt'
  | 'tier_c_indirect_literature'
  | 'tier_d_mechanistic_prior';

export type ProvenanceSubsystem =
  | 'core_math'
  | 'injectable'
  | 'oral_mucosal'
  | 'transdermal'
  | 'suppository'
  | 'adjunct_antiandrogen'
  | 'shbg_binding'
  | 'calibration_assay';

export interface BilingualProvenanceText {
  readonly zhCN: string;
  readonly en: string;
}

export interface ProvenanceNumericBounds {
  readonly doseMgRange?: readonly [number, number];
  readonly concentrationMgMlMax?: number;
  readonly gelConcentrationPctMax?: number;
  readonly areaCm2Range?: readonly [number, number];
  readonly patchReleaseUgPerDayRange?: readonly [number, number];
  readonly crystalParticleUmRange?: readonly [number, number];
}

export interface ParameterProvenanceRecord {
  readonly id: string;
  readonly subsystem: ProvenanceSubsystem;
  readonly tier: EvidenceTier;
  readonly compounds: readonly CompoundId[];
  readonly routes: readonly AdministrationRoute[];
  readonly summary: BilingualProvenanceText;
  readonly primarySources: readonly string[];
  readonly applicabilityBounds: string;
  readonly validatedBounds?: ProvenanceNumericBounds;
  readonly uncertaintyInflationFactor: number;
}

export interface DoseEventProvenanceReport {
  readonly eventId: string;
  readonly governingTier: EvidenceTier;
  readonly hasMechanisticPrior: boolean;
  readonly outOfValidatedBounds: boolean;
  readonly boundViolationReasons: readonly string[];
  readonly uncertaintyInflationFactor: number;
  readonly matchedRecordIds: readonly string[];
}

export interface RegimenProvenanceReport {
  readonly governingTier: EvidenceTier;
  readonly hasMechanisticPrior: boolean;
  readonly outOfValidatedBoundsCount: number;
  readonly maxUncertaintyInflationFactor: number;
  readonly tierCounts: Readonly<Record<EvidenceTier, number>>;
  readonly tierShareByActiveDosePct: Readonly<Record<EvidenceTier, number>>;
  readonly events: readonly DoseEventProvenanceReport[];
}

const LOCAL_MW: Readonly<Record<CompoundId, number>> = {
  E2: 272.38,
  EB: 376.50,
  EV: 356.50,
  EC: 396.58,
  EEn: 384.56,
  EU: 440.66,
  T: 288.42,
  TC: 412.61,
  TE: 400.59,
  TU: 456.70,
  CPA: 416.94,
  BICA: 430.37,
  SPIRO: 416.57,
  P4: 314.46,
  FIN: 372.55,
  DUT: 528.53,
  LEUP: 1209.40,
  TRIP: 1311.45,
};

function localActiveMassFactor(compound: CompoundId): number {
  if (isEstrogen(compound)) {
    return LOCAL_MW.E2 / LOCAL_MW[compound];
  }
  if (isAndrogen(compound)) {
    return LOCAL_MW.T / LOCAL_MW[compound];
  }
  return 1.0;
}

export function evidenceTierRank(tier: EvidenceTier): number {
  switch (tier) {
    case 'tier_a_human_pk':
      return 0;
    case 'tier_b_animal_or_ivpt':
      return 1;
    case 'tier_c_indirect_literature':
      return 2;
    case 'tier_d_mechanistic_prior':
      return 3;
  }
}

export function evidenceTierInflationFactor(tier: EvidenceTier): number {
  switch (tier) {
    case 'tier_a_human_pk':
      return 1.00;
    case 'tier_b_animal_or_ivpt':
      return 1.15;
    case 'tier_c_indirect_literature':
      return 1.25;
    case 'tier_d_mechanistic_prior':
      return 1.45;
  }
}

export const PARAMETER_PROVENANCE_REGISTRY: readonly ParameterProvenanceRecord[] = [
  {
    id: 'core_hypoexp_transit_kernel',
    subsystem: 'core_math',
    tier: 'tier_a_human_pk',
    compounds: ['E2', 'EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU', 'CPA', 'BICA', 'SPIRO', 'P4', 'FIN', 'DUT', 'LEUP', 'TRIP'],
    routes: ['injection_im', 'injection_sc', 'oral', 'sublingual', 'buccal', 'transdermal_gel', 'transdermal_patch', 'subcutaneous_pellet', 'rectal', 'vaginal', 'nasal'],
    summary: {
      zhCN: '严格质量守恒单位面积次指数转移核与 Hermite-Genocchi 无奇点均差求解器',
      en: 'Mass-conserving unit-area hypoexponential transit kernel with singularity-free Hermite-Genocchi divided differences',
    },
    primarySources: ['Bateman 1910 linear compartmental mass balance', 'de Boor 2005 divided differences of the exponential'],
    applicabilityBounds: 'Linear first-order transit cascades with F in (0, 1] and positive rate vector k_1..k_n',
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'patch_remove_control_event',
    subsystem: 'transdermal',
    tier: 'tier_a_human_pk',
    compounds: ['E2', 'T'],
    routes: ['patch_remove'],
    summary: {
      zhCN: '透皮贴片揭除截断控制事件（按配对时间窗停止零级输入并转入角质层残余洗脱）',
      en: 'Transdermal patch removal control event terminating zero-order input into intracutaneous depot washout',
    },
    primarySources: ['FDA NDA 020375 Climara PI', 'FDA NDA 020538 Vivelle-Dot PI'],
    applicabilityBounds: 'Paired by patchId or FIFO with a preceding transdermal_patch event',
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_oral_micronized',
    subsystem: 'oral_mucosal',
    tier: 'tier_a_human_pk',
    compounds: ['E2', 'EV'],
    routes: ['oral'],
    summary: {
      zhCN: '口服微粉化雌二醇/戊酸雌二醇（肠道与肝脏首过硫酸/葡糖醛酸结合及 E1 转化）',
      en: 'Oral micronized estradiol / estradiol valerate with splanchnic first-pass conjugation and estrone conversion',
    },
    primarySources: ['Kuhl 2005 Climacteric (PMID 16112947)', 'FDA Estrace Oral NDA 084499'],
    applicabilityBounds: '0.25-8.0 mg single or divided oral doses in adults without decompensated cirrhosis',
    validatedBounds: { doseMgRange: [0.25, 8.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_sublingual_buccal',
    subsystem: 'oral_mucosal',
    tier: 'tier_a_human_pk',
    compounds: ['E2', 'EV'],
    routes: ['sublingual', 'buccal'],
    summary: {
      zhCN: '舌下/颊黏膜微粉化雌二醇双通路模型（口腔黏膜直通体循环分支 + 唾液吞咽胃肠分支）',
      en: 'Dual-pathway sublingual/buccal micronized estradiol (transmucosal caval bypass + swallowed GI fraction)',
    },
    primarySources: ['Price et al. 1997 Obstet Gynecol (PMID 9052579)', 'Burnier et al. 1981 Am J Obstet Gynecol'],
    applicabilityBounds: '0.10-2.5 mg micronized tablet held 5-30 min; high swallowing variance across individuals',
    validatedBounds: { doseMgRange: [0.10, 2.5] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_transdermal_patch',
    subsystem: 'transdermal',
    tier: 'tier_a_human_pk',
    compounds: ['E2'],
    routes: ['transdermal_patch'],
    summary: {
      zhCN: '商业基质型透皮雌二醇贴片（标称日释放率驱动零级透皮输入与揭除后角质层洗脱）',
      en: 'Commercial matrix estradiol transdermal patch driven by nominal ug/day zero-order delivery and post-removal depot decay',
    },
    primarySources: ['FDA NDA 020375 Climara PI', 'FDA NDA 020538 Vivelle-Dot PI'],
    applicabilityBounds: '12.5-250 ug/day nominal delivery over 3.5-day or 7-day wear intervals on intact abdomen/buttock skin',
    validatedBounds: { patchReleaseUgPerDayRange: [12.5, 250.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_gel_hydroalcoholic_reference',
    subsystem: 'transdermal',
    tier: 'tier_a_human_pk',
    compounds: ['E2'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '商业低浓度（0.06%）水醇卡波姆凝胶及涂抹面密度效应',
      en: 'Commercial 0.06% hydroalcoholic carbomer estradiol gel with surface-area saturation kinetics',
    },
    primarySources: ['Järvinen et al. 1997 Maturitas (PMID 9389778)', 'FDA EstroGel NDA 021166'],
    applicabilityBounds: '0.2-3.5 mg E2 at <= 0.15% w/w spread across 80-900 cm2 intact non-genital skin',
    validatedBounds: { doseMgRange: [0.2, 3.5], gelConcentrationPctMax: 0.15, areaCm2Range: [80.0, 900.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_gel_propylene_glycol',
    subsystem: 'transdermal',
    tier: 'tier_a_human_pk',
    compounds: ['E2'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '商业 0.1% 丙二醇水醇凝胶（含水洗截断与防晒霜促渗人体试验锚点）',
      en: 'Commercial 0.1% propylene-glycol hydroalcoholic estradiol gel with wash-off and sunscreen interaction trials',
    },
    primarySources: ['FDA Divigel NDA 022038 Clinical Pharmacology Review'],
    applicabilityBounds: '0.15-2.5 mg E2 at <= 0.20% w/w on 80-600 cm2 thigh/forearm skin',
    validatedBounds: { doseMgRange: [0.15, 2.5], gelConcentrationPctMax: 0.20, areaCm2Range: [80.0, 600.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_spray_octisalate',
    subsystem: 'transdermal',
    tier: 'tier_a_human_pk',
    compounds: ['E2'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '定量水杨酸辛酯透皮喷雾（1.53 mg/喷，约 0.36x 每毫克凝胶暴露量）',
      en: 'Metered octisalate transdermal estradiol spray (1.53 mg/spray; ~0.36x per-mg exposure vs PG gel)',
    },
    primarySources: ['EMC Lenzetto 1.53 mg/spray SmPC (Product 11175)', 'FDA Evamist NDA 022014'],
    applicabilityBounds: '1-3 non-overlapping sprays (1.0-5.0 mg/day) on inner forearm',
    validatedBounds: { doseMgRange: [1.0, 5.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'e2_cream_emulsion_ivpt',
    subsystem: 'transdermal',
    tier: 'tier_b_animal_or_ivpt',
    compounds: ['E2', 'T', 'P4'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '药房水包油乳膏基质（VersaBase / Pentravan）基于人体离体皮肤 Franz 扩散池（IVPT）通量标定',
      en: 'Compounded oil-in-water cream base (VersaBase / Pentravan) calibrated from excised human skin Franz-cell IVPT flux',
    },
    primarySources: ['PMC12030386 human skin IVPT comparison of VersaBase vs EstroGel'],
    applicabilityBounds: 'Ex vivo human skin flux ratio extrapolated to in vivo systemic clearance (0.2-6.0 mg E2; <= 200 mg T/P4)',
    validatedBounds: { doseMgRange: [0.2, 200.0] },
    uncertaintyInflationFactor: 1.15,
  },
  {
    id: 'e2_gel_penetration_enhancers_ivpt',
    subsystem: 'transdermal',
    tier: 'tier_b_animal_or_ivpt',
    compounds: ['E2', 'T'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '肉豆蔻酸异丙酯（IPM）、萜烯/油酸与 Transcutol 促渗体系（离体透皮扩散池增强倍率外推）',
      en: 'Isopropyl myristate (IPM), terpene/oleic, and Transcutol enhancers scaled from in vitro skin permeation enhancement ratios',
    },
    primarySources: ['PMC6311647 IPM lipid fluidization', 'PMC6264261 terpene/oleic transdermal steroid permeation'],
    applicabilityBounds: '1%-5% enhancer co-solvent systems (0.2-6.0 mg E2; <= 200 mg T)',
    validatedBounds: { doseMgRange: [0.2, 200.0] },
    uncertaintyInflationFactor: 1.15,
  },
  {
    id: 'transdermal_scrotal_permeability',
    subsystem: 'transdermal',
    tier: 'tier_b_animal_or_ivpt',
    compounds: ['E2', 'T'],
    routes: ['transdermal_gel', 'transdermal_patch'],
    summary: {
      zhCN: '阴囊/生殖器薄角质层高透皮倍率（综合小样本贴片/睾酮临床与区域角质层通量比）',
      en: 'Scrotal/genital regional stratum corneum hyper-permeability (~4.5-5.0x vs forearm/abdomen)',
    },
    primarySources: ['Premoli et al. 2005 scrotal vs forearm estradiol study', 'Feldmann & Maibach regional permeability'],
    applicabilityBounds: 'Small-N clinical & regional flux data; high sensitivity to local blood flow and sweat wash-off',
    uncertaintyInflationFactor: 1.15,
  },
  {
    id: 'transdermal_high_strength_compounded_scaling',
    subsystem: 'transdermal',
    tier: 'tier_c_indirect_literature',
    compounds: ['E2', 'T'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '高浓度（> 0.20% w/w）含促渗剂自配凝胶基于 Higuchi 热力学活度与面密度方程间接外推',
      en: 'High-strength (> 0.20% w/w) enhancer-buffered compounded gels extrapolated via Higuchi thermodynamic activity scaling',
    },
    primarySources: ['Higuchi 1960 thermodynamic activity law', 'Järvinen et al. 1997 (PMID 9389778)'],
    applicabilityBounds: '0.20%-1.5% w/w with adequate anti-nucleant co-solvent; lacks commercial NDA human trial at >= 0.5%',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'transdermal_flash_crystallization_crust',
    subsystem: 'transdermal',
    tier: 'tier_d_mechanistic_prior',
    compounds: ['E2', 'T'],
    routes: ['transdermal_gel'],
    summary: {
      zhCN: '高浓度（> 0.15% w/w）无助溶剂纯水醇卡波姆凝胶乙醇闪蒸析晶结壳折损（纯物理机制假设先验）',
      en: 'Flash-evaporation microcrystalline crusting penalty on > 0.15% w/w unenhanced hydroalcoholic gels (mechanistic hypothesis prior)',
    },
    primarySources: ['Higuchi supersaturation nucleation theory (no human clinical PK trial on DIY hand-sanitizer E2 gels)'],
    applicabilityBounds: 'Mechanistic power-law penalty; actual crust loss varies strongly with ambient humidity, rubbing duration, and carbomer grade',
    uncertaintyInflationFactor: 1.45,
  },
  {
    id: 'ev_ec_eb_reference_oil_human_pk',
    subsystem: 'injectable',
    tier: 'tier_a_human_pk',
    compounds: ['EB', 'EV', 'EC'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '商业标准浓度（5–20 mg/mL）芝麻油/棉籽油/蓖麻油雌二醇酯针剂人体临床曲线锚点',
      en: 'Commercial standard-strength (5-20 mg/mL) sesame/cottonseed/castor oil estradiol ester human clinical PK anchors',
    },
    primarySources: ['Oriowo et al. 1980', 'Düsterberg & Nishino 1982', 'Transfem Science 24-study injectable E2 meta-analysis'],
    applicabilityBounds: '1.0-12.0 mg IM/SC in USP vegetable oil at <= 25 mg/mL with standard co-solvent fractions',
    validatedBounds: { doseMgRange: [1.0, 12.0], concentrationMgMlMax: 25.0 },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'een_oil_perlutan_human_pk',
    subsystem: 'injectable',
    tier: 'tier_a_human_pk',
    compounds: ['EEn'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '庚酸雌二醇（EEn）标准油剂人体临床 PK 锚点（源自复方避孕针 Perlutan/Topasel 人体多点采样）',
      en: 'Estradiol enanthate (EEn) standard oil depot anchored to human clinical PK studies of Perlutan / Topasel (10 mg EEn + DHPA)',
    },
    primarySources: ['Wiemeyer et al. 1986', 'Garza-Flores et al. 1991', 'Transfem Science injectable E2 meta-analysis'],
    applicabilityBounds: '2.0-15.0 mg in standard LCT oil at <= 25 mg/mL; monotherapy transfeminine SC cohorts remain sparse relative to EV',
    validatedBounds: { doseMgRange: [2.0, 15.0], concentrationMgMlMax: 25.0 },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'eu_oil_legacy_derived',
    subsystem: 'injectable',
    tier: 'tier_c_indirect_literature',
    compounds: ['EU'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '十一酸雌二醇（EU）油剂基于早期历史小样本 RIA 数据及亲脂分配系数间接标定',
      en: 'Estradiol undecylate (EU) oil depot derived from historical small-N RIA clinical series and lipophilic logP scaling',
    },
    primarySources: ['Geppert 1975', 'Vermeulen 1975'],
    applicabilityBounds: 'Historical 20-100 mg IM oil series; high inter-individual terminal tail variance and zero modern LC-MS/MS RCT',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'ec_aqueous_microcrystal_cyclofem',
    subsystem: 'injectable',
    tier: 'tier_a_human_pk',
    compounds: ['EC'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '环戊丙酸雌二醇（EC）药用微晶水混悬液（Cyclofem / Lunelle 5 mg 人体 LC-MS/MS 临床试验）',
      en: 'Estradiol cypionate (EC) pharmaceutical microcrystalline aqueous suspension (Cyclofem / Lunelle 5 mg human LC-MS/MS trials)',
    },
    primarySources: ['Sierra-Ramírez et al. 2011 Contraception (IM vs SC Cyclofem)', 'FDA Lunelle NDA 020874'],
    applicabilityBounds: '2.0-10.0 mg GMP milled d50 ~ 15-40 um sterile aqueous suspension; home-recrystallized particle distributions may deviate markedly',
    validatedBounds: { doseMgRange: [2.0, 10.0], crystalParticleUmRange: [15.0, 40.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'eb_e2_aqueous_microcrystal_agofollin',
    subsystem: 'injectable',
    tier: 'tier_c_indirect_literature',
    compounds: ['EB', 'E2'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '高熔点 EB（Agofollin Depot）与 E2（Aquadiol）微晶水混悬液（历史作用时长结合 Noyes-Whitney 粒径方程推导）',
      en: 'High-melting-point EB (Agofollin Depot) and E2 (Aquadiol) microcrystalline suspensions scaled via Noyes-Whitney lattice dissolution',
    },
    primarySources: ['Kuhl 1990', 'Transfem Science aqueous suspensions review'],
    applicabilityBounds: 'Derived from historical duration endpoints and crystal melting points (178-195 C) + d50^-0.82 scaling',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'een_aqueous_microcrystal_unvalidated',
    subsystem: 'injectable',
    tier: 'tier_d_mechanistic_prior',
    compounds: ['EEn', 'EU', 'EV'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '低熔点庚酸/戊酸雌二醇（EEn 熔点 94–96 °C）自配微晶水混悬液（零人体临床试验，纯晶格溶出机制先验）',
      en: 'Low-melting-point EEn/EV/EU compounded microcrystalline aqueous suspension (ZERO human clinical trials; pure lattice-dissolution prior)',
    },
    primarySources: ['MedChemExpress HY-B1830 melting point 94-96 C', 'Noyes-Whitney / Hixson-Crowell mechanistic prior'],
    applicabilityBounds: 'Unvalidated mechanistic hypothesis; sensitive to recrystallization polymorphism, Ostwald ripening, and oiling-out',
    uncertaintyInflationFactor: 1.45,
  },
  {
    id: 'oil_vehicle_partition_pig_depot',
    subsystem: 'injectable',
    tier: 'tier_b_animal_or_ivpt',
    compounds: ['E2', 'EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU', 'P4', 'CPA'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: 'MCT、油酸乙酯、葡萄籽油、橄榄油等非药典基准载体速率比（源自猪肌注储库消失半衰期与油水分配实验）',
      en: 'MCT, ethyl oleate, grapeseed, and olive oil depot rate multipliers derived from porcine depot disappearance and oil-water partitioning',
    },
    primarySources: ['Larsen & Larsen 2009 AAPS J (PMC2782087)', 'Schultz et al. 1997 (PMID 11672957)', 'Kalicharan et al. 2016 (PMID 27019966)'],
    applicabilityBounds: 'Animal depot disappearance ordering (MCT 14 d vs Castor 20 d vs Sesame 23 d) within 1-250 mg at <= 250 mg/mL',
    validatedBounds: { doseMgRange: [1.0, 250.0], concentrationMgMlMax: 250.0 },
    uncertaintyInflationFactor: 1.15,
  },
  {
    id: 'minto_microvolume_cosolvent_scaling',
    subsystem: 'injectable',
    tier: 'tier_c_indirect_literature',
    compounds: ['E2', 'EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU', 'P4'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '高浓度（>= 30 mg/mL）微体积储库表面积缩放（Minto 1997 V^-0.22）与高比例 BB 迁出后过饱和尾段修正',
      en: 'High-concentration (>= 30 mg/mL) micro-volume surface-area scaling (Minto 1997 V^-0.22) and high-BB post-washout tailing',
    },
    primarySources: ['Minto et al. 1997 nandrolone volume-concentration trial (PMID 9103484)', 'Kalicharan et al. 2016 (PMID 27019966)'],
    applicabilityBounds: 'Indirectly extrapolated from 1-4 mL nandrolone oil depots down to 0.05-0.20 mL compounded micro-volumes',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'estrogen_aqueous_cyclodextrin_extrapolated',
    subsystem: 'injectable',
    tier: 'tier_c_indirect_literature',
    compounds: ['E2', 'EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '非孕酮类甾体环糊精（HPβCD / SBEβCD）真水溶液注射（由 Prolutex 水针瞬时解离动力学跨化合物推导）',
      en: 'Non-progesterone cyclodextrin (HPbetaCD / SBEbetaCD) aqueous injection extrapolated from Prolutex inclusion-complex dissociation kinetics',
    },
    primarySources: ['FDA NDA 208562 Prolutex ClinPharm Review extrapolated to E2/ester esterase cleavage'],
    applicabilityBounds: 'Indirect cross-steroid extrapolation showing zero depot formation and rapid 1-2.5 h systemic spike',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'injectable_tween80_micellar_prior',
    subsystem: 'injectable',
    tier: 'tier_d_mechanistic_prior',
    compounds: ['E2', 'EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU', 'P4'],
    routes: ['injection_im', 'injection_sc'],
    summary: {
      zhCN: '吐温-80（Polysorbate-80）/ 丙二醇胶束水分散针剂（55% 首日破乳突释 + 45% 原位析出慢尾机制假设先验）',
      en: 'Polysorbate-80 (Tween-80) / PG micellar aqueous dispersion (55% Day-1 breakup burst + 45% precipitated tail mechanistic prior)',
    },
    primarySources: ['Surfactant dilution & in situ precipitation biopharmaceutics (no human steroid micellar PK trial)'],
    applicabilityBounds: 'Unvalidated mechanistic prior; burst fraction depends heavily on surfactant-to-drug ratio and local tissue fluid volume',
    uncertaintyInflationFactor: 1.45,
  },
  {
    id: 'e2_p4_mucosal_suppository_human_pk',
    subsystem: 'suppository',
    tier: 'tier_a_human_pk',
    compounds: ['E2', 'P4'],
    routes: ['rectal', 'vaginal'],
    summary: {
      zhCN: '原生黏膜下中段直肠/阴道硬脂与可可脂栓剂（Lauritzen 1986 E2、Cyclogest 与 Mircioiu 1998 P4 人体试验）',
      en: 'Native-mucosa rectal/vaginal hard-fat and cocoa-butter suppositories anchored to Lauritzen 1986 (E2), Cyclogest, and Mircioiu 1998 (P4)',
    },
    primarySources: ['Lauritzen 1986 rectal 1 mg E2', 'Mircioiu et al. 1998 Eur J Drug Metab Pharmacokinet (PMID 9842982)', 'PMC6732017 Cyclogest 400 mg'],
    applicabilityBounds: '0.25-2.5 mg E2 or 25-450 mg P4 in standard lipophilic pessaries on native rectal/vaginal mucosa',
    validatedBounds: { doseMgRange: [0.25, 450.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'suppository_alternative_base_and_portal_scaling',
    subsystem: 'suppository',
    tier: 'tier_c_indirect_literature',
    compounds: ['E2', 'P4'],
    routes: ['rectal', 'vaginal'],
    summary: {
      zhCN: '聚乙二醇（PEG）水溶栓、上段直肠门静脉回流分流（de Boer 1982）及提前排便留存截断推导',
      en: 'PEG hydrophilic suppository dissolution, upper-rectal portal drainage split (de Boer 1982), and early expulsion truncation',
    },
    primarySources: ['de Boer et al. 1982 Clin Pharmacokinet (PMID 6126289)', 'Chakmakjian & Zachariah 1987 (PMID 3612635)'],
    applicabilityBounds: 'Venous bypass fraction (0.74 lower vs 0.26 upper) extrapolated from human lidocaine/propranolol rectal depth studies',
    uncertaintyInflationFactor: 1.25,
  },
  {
    id: 'neovaginal_mucosal_lining_prior',
    subsystem: 'suppository',
    tier: 'tier_d_mechanistic_prior',
    compounds: ['E2', 'P4'],
    routes: ['vaginal', 'rectal'],
    summary: {
      zhCN: '术后角质化皮瓣内衬（keratinized_lining）或结肠移植内衬（colonic_lining）栓剂吸收修正（零人体 PK 对照，纯组织学先验）',
      en: 'Post-operative keratinized skin-flap or colonic neovaginal lining absorption modifiers (zero controlled human PK trials; histological prior)',
    },
    primarySources: ['Histological barrier & mesenteric drainage hypothesis (Transfem Science genital application review)'],
    applicabilityBounds: 'Unvalidated mechanistic prior; graft vascularization, pH, and mucus volume vary widely across surgical techniques',
    uncertaintyInflationFactor: 1.45,
  },
  {
    id: 'androgen_and_prolutex_standard_human_pk',
    subsystem: 'injectable',
    tier: 'tier_a_human_pk',
    compounds: ['T', 'TC', 'TE', 'TU', 'P4'],
    routes: ['injection_im', 'injection_sc', 'oral', 'transdermal_gel', 'transdermal_patch', 'nasal', 'subcutaneous_pellet'],
    summary: {
      zhCN: '标准睾酮制剂（TC/TE/TU 油针、经皮凝胶/贴片/鼻用、口服淋巴 TU）与 Prolutex 25 mg HPβCD 水针人体试验锚点',
      en: 'Approved testosterone formulations (TC/TE/TU oil, gel, patch, nasal, oral lymphatic TU) and Prolutex 25 mg HPbetaCD aqueous P4 human PK',
    },
    primarySources: ['FDA NDA 208562 Prolutex', 'Sator et al. 2013', 'FDA Nebido/Aveed/AndroGel/Jatenzo/Natesto NDAs'],
    applicabilityBounds: 'Approved commercial vehicles and labeled adult dosing intervals (0.5-1000 mg T/esters; 10-300 mg P4)',
    validatedBounds: { doseMgRange: [0.5, 1000.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'adjunct_antiandrogen_human_pk',
    subsystem: 'adjunct_antiandrogen',
    tier: 'tier_a_human_pk',
    compounds: ['CPA', 'BICA', 'SPIRO', 'FIN', 'DUT', 'LEUP', 'TRIP'],
    routes: ['oral', 'injection_im', 'injection_sc'],
    summary: {
      zhCN: '抗雄激素（CPA、比卡鲁胺 R/S、螺内酯 CES1 7α-TMS）、5α-还原酶抑制剂（FIN/DUT）与 GnRHa 微球人体 PK/PD 锚点',
      en: 'Anti-androgens (CPA, R/S-Bicalutamide, Spironolactone CES1 7alpha-TMS), 5alpha-R inhibitors (FIN/DUT), and GnRHa PLGA human PK/PD',
    },
    primarySources: ['HPRA Androcur SmPC', 'Cockshott 2004 (PMID 15509184)', 'PMC11944562 2025 Spironolactone PBPK', 'FDA Proscar/Avodart/Lupron NDAs'],
    applicabilityBounds: 'Standard oral tablets (CPA, BICA, SPIRO, FIN, DUT) and 1-month PLGA depot (LEUP/TRIP) or IM oil (CPA) within 0.25-300 mg',
    validatedBounds: { doseMgRange: [0.25, 300.0] },
    uncertaintyInflationFactor: 1.00,
  },
  {
    id: 'unvalidated_route_extrapolation',
    subsystem: 'core_math',
    tier: 'tier_d_mechanistic_prior',
    compounds: ['EB', 'EV', 'EC', 'EEn', 'EU', 'T', 'TC', 'TE', 'TU', 'CPA', 'BICA', 'SPIRO', 'P4', 'FIN', 'DUT', 'LEUP', 'TRIP'],
    routes: ['injection_im', 'injection_sc', 'oral', 'sublingual', 'buccal', 'transdermal_gel', 'transdermal_patch', 'subcutaneous_pellet', 'rectal', 'vaginal', 'nasal'],
    summary: {
      zhCN: '超出已发表临床给药途径组合的兜底机制外推（缺乏对应化合物×途径人体药代数据）',
      en: 'Fallback mechanistic extrapolation for off-label compound x route combinations lacking published human PK trials',
    },
    primarySources: ['Mechanistic structural fallback (unvalidated compound-route pairing)'],
    applicabilityBounds: 'Experimental exploration only; do not rely on absolute quantitative values without blood-test verification',
    uncertaintyInflationFactor: 1.45,
  },
];

const PROVENANCE_BY_ID: ReadonlyMap<string, ParameterProvenanceRecord> = new Map(
  PARAMETER_PROVENANCE_REGISTRY.map((r) => [r.id, r]),
);

export function getParameterProvenanceRecord(id: string): ParameterProvenanceRecord | undefined {
  return PROVENANCE_BY_ID.get(id);
}

function isEstrogen(c: CompoundId): boolean {
  return c === 'E2' || c === 'EB' || c === 'EV' || c === 'EC' || c === 'EEn' || c === 'EU';
}

function isAndrogen(c: CompoundId): boolean {
  return c === 'T' || c === 'TC' || c === 'TE' || c === 'TU';
}

function isReferencePharmacopeialOil(v: DoseEvent['vehicle']): boolean {
  return !v || v === 'sesame_oil' || v === 'cottonseed_oil' || v === 'castor_oil';
}

function checkRecordNumericBounds(
  rec: ParameterProvenanceRecord,
  event: DoseEvent,
  violations: string[],
): void {
  const b = rec.validatedBounds;
  if (!b) return;

  if (event.doseMg > 0) {
    let minDose = b.doseMgRange?.[0];
    let maxDose = b.doseMgRange?.[1];

    // Refine compound-specific physiological clinical bounds on shared multi-compound records
    if (rec.id === 'e2_p4_mucosal_suppository_human_pk') {
      if (event.compound === 'E2') {
        minDose = 0.25;
        maxDose = 2.5;
      } else if (event.compound === 'P4') {
        minDose = 25.0;
        maxDose = 450.0;
      }
    } else if (
      rec.id === 'e2_cream_emulsion_ivpt' ||
      rec.id === 'e2_gel_penetration_enhancers_ivpt'
    ) {
      if (isEstrogen(event.compound)) {
        minDose = 0.2;
        maxDose = 6.0;
      }
    } else if (rec.id === 'androgen_and_prolutex_standard_human_pk') {
      if (event.compound === 'P4') {
        minDose = 10.0;
        maxDose = 300.0;
      }
    }

    if (
      minDose !== undefined &&
      maxDose !== undefined &&
      (event.doseMg < minDose - 1e-9 || event.doseMg > maxDose + 1e-9)
    ) {
      violations.push(
        `${rec.id}: doseMg=${event.doseMg} outside validated [${minDose}, ${maxDose}] mg`,
      );
    }
  }

  const conc = event.concentrationMgMl ?? 0;
  if (b.concentrationMgMlMax !== undefined && conc > b.concentrationMgMlMax + 1e-9) {
    violations.push(
      `${rec.id}: concentrationMgMl=${conc} exceeds validated <= ${b.concentrationMgMlMax} mg/mL`,
    );
  }

  const pct = event.gelConcentrationPct ?? 0;
  if (b.gelConcentrationPctMax !== undefined && pct > b.gelConcentrationPctMax + 1e-9) {
    violations.push(
      `${rec.id}: gelConcentrationPct=${pct} exceeds validated <= ${b.gelConcentrationPctMax}% w/w`,
    );
  }

  const area = event.areaCm2 ?? 0;
  if (
    b.areaCm2Range !== undefined &&
    area > 0 &&
    (area < b.areaCm2Range[0] - 1e-9 || area > b.areaCm2Range[1] + 1e-9)
  ) {
    violations.push(
      `${rec.id}: areaCm2=${area} outside validated [${b.areaCm2Range[0]}, ${b.areaCm2Range[1]}] cm2`,
    );
  }

  const patchRate = event.patchReleaseUgPerDay ?? 0;
  if (
    b.patchReleaseUgPerDayRange !== undefined &&
    patchRate > 0 &&
    (patchRate < b.patchReleaseUgPerDayRange[0] - 1e-9 ||
      patchRate > b.patchReleaseUgPerDayRange[1] + 1e-9)
  ) {
    violations.push(
      `${rec.id}: patchReleaseUgPerDay=${patchRate} outside validated [${b.patchReleaseUgPerDayRange[0]}, ${b.patchReleaseUgPerDayRange[1]}] ug/day`,
    );
  }

  const crystalUm = event.crystalParticleUm ?? 0;
  if (
    b.crystalParticleUmRange !== undefined &&
    crystalUm > 0 &&
    (crystalUm < b.crystalParticleUmRange[0] - 1e-9 ||
      crystalUm > b.crystalParticleUmRange[1] + 1e-9)
  ) {
    violations.push(
      `${rec.id}: crystalParticleUm=${crystalUm} outside validated [${b.crystalParticleUmRange[0]}, ${b.crystalParticleUmRange[1]}] um`,
    );
  }
}

/**
 * Deterministically evaluates all active biopharmaceutic records governing a single `DoseEvent`,
 * enforces executable numeric applicability bounds (automatically downgrading Tier A/B to Tier C
 * when out of validated clinical bounds), and returns the governing `EvidenceTier`.
 */
export function evaluateDoseEventProvenance(event: DoseEvent): DoseEventProvenanceReport {
  if (event.route === 'patch_remove') {
    return {
      eventId: event.id,
      governingTier: 'tier_a_human_pk',
      hasMechanisticPrior: false,
      outOfValidatedBounds: false,
      boundViolationReasons: [],
      uncertaintyInflationFactor: 1.00,
      matchedRecordIds: ['patch_remove_control_event'],
    };
  }

  const matched: string[] = ['core_hypoexp_transit_kernel'];
  const c = event.compound;
  const r = event.route;
  const isInj = r === 'injection_im' || r === 'injection_sc';

  if (isEstrogen(c)) {
    if ((c === 'E2' || c === 'EV') && r === 'oral') {
      matched.push('e2_oral_micronized');
    } else if ((c === 'E2' || c === 'EV') && (r === 'sublingual' || r === 'buccal')) {
      matched.push('e2_sublingual_buccal');
    } else if (c === 'E2' && r === 'transdermal_patch') {
      matched.push('e2_transdermal_patch');
      if (event.skinSite === 'scrotal_genital') {
        matched.push('transdermal_scrotal_permeability');
      }
    } else if (c === 'E2' && r === 'transdermal_gel') {
      const base = event.transdermalBase ?? 'hydroalcoholic_carbomer';
      const pct = event.gelConcentrationPct ?? 0;
      if (base === 'hydroalcoholic_carbomer') {
        matched.push('e2_gel_hydroalcoholic_reference');
        if (pct > 0.15) {
          matched.push('transdermal_flash_crystallization_crust');
        }
      } else if (base === 'propylene_glycol_gel') {
        matched.push('e2_gel_propylene_glycol');
        if (pct > 0.20) {
          matched.push('transdermal_high_strength_compounded_scaling');
        }
      } else if (base === 'octisalate_spray') {
        matched.push('e2_spray_octisalate');
      } else if (base === 'cream_emulsion') {
        matched.push('e2_cream_emulsion_ivpt');
      } else {
        matched.push('e2_gel_penetration_enhancers_ivpt');
        if (pct > 0.20) {
          matched.push('transdermal_high_strength_compounded_scaling');
        }
      }
      if (event.skinSite === 'scrotal_genital') {
        matched.push('transdermal_scrotal_permeability');
      }
    } else if (c === 'E2' && (r === 'rectal' || r === 'vaginal')) {
      matched.push('e2_p4_mucosal_suppository_human_pk');
      if (
        event.suppositoryBase === 'peg_macrogol' ||
        event.suppositoryBase === 'emulsifying_fat' ||
        event.suppositoryBase === 'oil_softgel_capsule' ||
        event.rectalDepth === 'upper_portal' ||
        (event.retentionHours ?? 0) > 0
      ) {
        matched.push('suppository_alternative_base_and_portal_scaling');
      }
      if (
        event.mucosalLining === 'keratinized_lining' ||
        event.mucosalLining === 'colonic_lining'
      ) {
        matched.push('neovaginal_mucosal_lining_prior');
      }
    } else if (c === 'E2' && r === 'subcutaneous_pellet') {
      matched.push('androgen_and_prolutex_standard_human_pk');
    } else if (isInj) {
      if (event.vehicle === 'aqueous_microcrystal') {
        if (c === 'EC') {
          matched.push('ec_aqueous_microcrystal_cyclofem');
        } else if (c === 'EB' || c === 'E2') {
          matched.push('eb_e2_aqueous_microcrystal_agofollin');
        } else {
          matched.push('een_aqueous_microcrystal_unvalidated');
        }
      } else if (event.vehicle === 'aqueous_cyclodextrin') {
        matched.push('estrogen_aqueous_cyclodextrin_extrapolated');
      } else if (event.vehicle === 'aqueous_micellar_emulsion') {
        matched.push('injectable_tween80_micellar_prior');
      } else {
        if (c === 'EB' || c === 'EV' || c === 'EC') {
          matched.push('ev_ec_eb_reference_oil_human_pk');
        } else if (c === 'EEn') {
          matched.push('een_oil_perlutan_human_pk');
        } else if (c === 'EU') {
          matched.push('eu_oil_legacy_derived');
        } else {
          matched.push('eb_e2_aqueous_microcrystal_agofollin');
        }
        if (!isReferencePharmacopeialOil(event.vehicle)) {
          matched.push('oil_vehicle_partition_pig_depot');
        }
        if (
          (event.concentrationMgMl ?? 0) >= 30.0 ||
          (event.benzylBenzoateFraction ?? -1) > 0.22
        ) {
          matched.push('minto_microvolume_cosolvent_scaling');
        }
      }
    } else {
      matched.push('unvalidated_route_extrapolation');
    }
  } else if (isAndrogen(c)) {
    if (isInj) {
      if (event.vehicle === 'aqueous_micellar_emulsion') {
        matched.push('injectable_tween80_micellar_prior');
      } else if (event.vehicle === 'aqueous_cyclodextrin') {
        matched.push('estrogen_aqueous_cyclodextrin_extrapolated');
      } else if (event.vehicle === 'aqueous_microcrystal') {
        matched.push('eb_e2_aqueous_microcrystal_agofollin');
      } else {
        matched.push('androgen_and_prolutex_standard_human_pk');
        if (!isReferencePharmacopeialOil(event.vehicle)) {
          matched.push('oil_vehicle_partition_pig_depot');
        }
        if ((event.concentrationMgMl ?? 0) >= 280.0) {
          matched.push('minto_microvolume_cosolvent_scaling');
        }
      }
    } else if (
      (c === 'T' && (r === 'transdermal_gel' || r === 'transdermal_patch' || r === 'nasal' || r === 'subcutaneous_pellet')) ||
      (c === 'TU' && r === 'oral')
    ) {
      matched.push('androgen_and_prolutex_standard_human_pk');
      if (r === 'transdermal_gel') {
        const base = event.transdermalBase ?? 'hydroalcoholic_carbomer';
        const pct = event.gelConcentrationPct ?? 0;
        if (base === 'cream_emulsion') {
          matched.push('e2_cream_emulsion_ivpt');
        } else if (
          base === 'ipm_enhanced_gel' ||
          base === 'terpene_oleic_gel' ||
          base === 'transcutol_gel'
        ) {
          matched.push('e2_gel_penetration_enhancers_ivpt');
        } else if (base === 'hydroalcoholic_carbomer' && pct > 2.5) {
          matched.push('transdermal_flash_crystallization_crust');
        }
      }
      if (event.skinSite === 'scrotal_genital') {
        matched.push('transdermal_scrotal_permeability');
      }
    } else {
      matched.push('unvalidated_route_extrapolation');
    }
  } else if (c === 'P4') {
    if (r === 'oral') {
      matched.push('androgen_and_prolutex_standard_human_pk');
    } else if (r === 'rectal' || r === 'vaginal') {
      matched.push('e2_p4_mucosal_suppository_human_pk');
      if (
        event.suppositoryBase === 'peg_macrogol' ||
        event.rectalDepth === 'upper_portal' ||
        (event.retentionHours ?? 0) > 0
      ) {
        matched.push('suppository_alternative_base_and_portal_scaling');
      }
      if (
        event.mucosalLining === 'keratinized_lining' ||
        event.mucosalLining === 'colonic_lining'
      ) {
        matched.push('neovaginal_mucosal_lining_prior');
      }
    } else if (isInj) {
      if (event.vehicle === 'aqueous_cyclodextrin') {
        matched.push('androgen_and_prolutex_standard_human_pk');
      } else if (
        event.vehicle === 'aqueous_micellar_emulsion' ||
        event.vehicle === 'aqueous_microcrystal'
      ) {
        matched.push('injectable_tween80_micellar_prior');
      } else {
        matched.push('androgen_and_prolutex_standard_human_pk');
        if (!isReferencePharmacopeialOil(event.vehicle)) {
          matched.push('oil_vehicle_partition_pig_depot');
        }
      }
    } else if (r === 'transdermal_gel' && event.transdermalBase === 'cream_emulsion') {
      matched.push('e2_cream_emulsion_ivpt');
    } else {
      matched.push('unvalidated_route_extrapolation');
    }
  } else {
    // CPA, BICA, SPIRO, FIN, DUT, LEUP, TRIP
    const validApproved =
      (c === 'CPA' && (r === 'oral' || isInj)) ||
      ((c === 'BICA' || c === 'SPIRO' || c === 'FIN' || c === 'DUT') && r === 'oral') ||
      ((c === 'LEUP' || c === 'TRIP') && isInj);
    if (validApproved) {
      matched.push('adjunct_antiandrogen_human_pk');
    } else {
      matched.push('unvalidated_route_extrapolation');
    }
  }

  let governingTier: EvidenceTier = 'tier_a_human_pk';
  let maxInflation = 1.00;
  const boundViolations: string[] = [];

  for (const id of matched) {
    const rec = PROVENANCE_BY_ID.get(id);
    if (!rec) continue;
    if (evidenceTierRank(rec.tier) > evidenceTierRank(governingTier)) {
      governingTier = rec.tier;
    }
    if (rec.uncertaintyInflationFactor > maxInflation) {
      maxInflation = rec.uncertaintyInflationFactor;
    }
    checkRecordNumericBounds(rec, event, boundViolations);
  }

  const outOfValidatedBounds = boundViolations.length > 0;
  if (
    outOfValidatedBounds &&
    evidenceTierRank(governingTier) < evidenceTierRank('tier_c_indirect_literature')
  ) {
    governingTier = 'tier_c_indirect_literature';
    if (maxInflation < 1.30) {
      maxInflation = 1.30;
    }
  }

  return {
    eventId: event.id,
    governingTier,
    hasMechanisticPrior: governingTier === 'tier_d_mechanistic_prior',
    outOfValidatedBounds,
    boundViolationReasons: boundViolations,
    uncertaintyInflationFactor: maxInflation,
    matchedRecordIds: matched,
  };
}

export function evaluateRegimenProvenance(
  events: readonly DoseEvent[],
): RegimenProvenanceReport {
  const counts: Record<EvidenceTier, number> = {
    tier_a_human_pk: 0,
    tier_b_animal_or_ivpt: 0,
    tier_c_indirect_literature: 0,
    tier_d_mechanistic_prior: 0,
  };
  const activeDoseByTier: Record<EvidenceTier, number> = {
    tier_a_human_pk: 0,
    tier_b_animal_or_ivpt: 0,
    tier_c_indirect_literature: 0,
    tier_d_mechanistic_prior: 0,
  };
  const reports: DoseEventProvenanceReport[] = [];
  let governingTier: EvidenceTier = 'tier_a_human_pk';
  let maxInflation = 1.00;
  let outOfBoundsCount = 0;
  let totalActiveDoseMg = 0.0;

  for (const ev of events) {
    const rep = evaluateDoseEventProvenance(ev);
    reports.push(rep);
    counts[rep.governingTier] += 1;
    if (rep.outOfValidatedBounds) {
      outOfBoundsCount += 1;
    }
    if (ev.route !== 'patch_remove' && ev.doseMg > 0) {
      const activeMg = ev.doseMg * localActiveMassFactor(ev.compound);
      activeDoseByTier[rep.governingTier] += activeMg;
      totalActiveDoseMg += activeMg;
    }
    if (evidenceTierRank(rep.governingTier) > evidenceTierRank(governingTier)) {
      governingTier = rep.governingTier;
    }
    if (rep.uncertaintyInflationFactor > maxInflation) {
      maxInflation = rep.uncertaintyInflationFactor;
    }
  }

  const denom = totalActiveDoseMg > 1e-12 ? totalActiveDoseMg : 0.0;
  const tierShareByActiveDosePct: Record<EvidenceTier, number> = {
    tier_a_human_pk: denom > 0 ? (100.0 * activeDoseByTier.tier_a_human_pk) / denom : 0.0,
    tier_b_animal_or_ivpt: denom > 0 ? (100.0 * activeDoseByTier.tier_b_animal_or_ivpt) / denom : 0.0,
    tier_c_indirect_literature: denom > 0 ? (100.0 * activeDoseByTier.tier_c_indirect_literature) / denom : 0.0,
    tier_d_mechanistic_prior: denom > 0 ? (100.0 * activeDoseByTier.tier_d_mechanistic_prior) / denom : 0.0,
  };

  return {
    governingTier,
    hasMechanisticPrior: governingTier === 'tier_d_mechanistic_prior',
    outOfValidatedBoundsCount: outOfBoundsCount,
    maxUncertaintyInflationFactor: maxInflation,
    tierCounts: counts,
    tierShareByActiveDosePct,
    events: reports,
  };
}
