import type {
  AdministrationRoute,
  CompoundId,
  DepotVehicle,
  DoseEvent,
  MucosalLiningType,
  RectalPlacementDepth,
  SuppositoryBase,
  TransdermalVehicleBase,
} from '../openhrt_pk_kernel.js';
import type { EvidenceTier } from '../provenance/index.js';

export interface BilingualText {
  readonly zhCN: string;
  readonly en: string;
}

export type FormulationCategory = 'injectable' | 'transdermal' | 'suppository';

export type PhysicalAppearanceHint =
  | 'viscous_oil'
  | 'clear_medium_oil'
  | 'ultra_thin_oil'
  | 'milky_white_suspension'
  | 'opalescent_micellar'
  | 'water_clear_aqueous'
  | 'clear_alcohol_gel'
  | 'opaque_white_cream'
  | 'metered_mist_spray'
  | 'waxy_torpedo_pessary'
  | 'punctured_oil_softgel'
  | 'translucent_peg_pessary';

export type PresetRiskTier =
  | 'standard'
  | 'caution'
  | 'high_variability'
  | 'critical_spike';

export interface FormulationPresetDefaults {
  readonly vehicle?: DepotVehicle;
  readonly concentrationMgMl?: number;
  readonly benzylAlcoholFraction?: number;
  readonly benzylBenzoateFraction?: number;
  readonly crystalParticleUm?: number;
  readonly transdermalBase?: TransdermalVehicleBase;
  readonly gelConcentrationPct?: number;
  readonly areaCm2?: number;
  readonly suppositoryBase?: SuppositoryBase;
  readonly rectalDepth?: RectalPlacementDepth;
  readonly mucosalLining?: MucosalLiningType;
}

export interface FormulationPreset {
  readonly id: string;
  readonly category: FormulationCategory;
  readonly supportedCompounds: readonly CompoundId[];
  readonly defaultRoutes: readonly AdministrationRoute[];
  readonly appearance: PhysicalAppearanceHint;
  readonly riskTier: PresetRiskTier;
  readonly evidenceTier: EvidenceTier;
  readonly compoundEvidenceTiers?: Readonly<Partial<Record<CompoundId, EvidenceTier>>>;
  readonly title: BilingualText;
  readonly subtitle: BilingualText;
  readonly defaults: FormulationPresetDefaults;
  readonly cautionBanner?: BilingualText;
}

export const FORMULATION_PRESETS: readonly FormulationPreset[] = [
  // ==========================================================================
  // 1. Injectable Presets (Oils & 3 Distinct Aqueous Mechanisms)
  // ==========================================================================
  {
    id: 'inj_oil_sesame_standard_20',
    category: 'injectable',
    supportedCompounds: ['EB', 'EV', 'EC', 'EEn', 'TC', 'TE', 'P4'],
    defaultRoutes: ['injection_im', 'injection_sc'],
    appearance: 'clear_medium_oil',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '标准植物长链油剂（芝麻油 / 棉籽油，20 mg/mL）',
      en: 'Standard LCT Oil Solution (Sesame / Cottonseed, 20 mg/mL)',
    },
    subtitle: {
      zhCN: '澄清淡黄色油液，中低助溶剂比例（2% BA + 10% BB），USP 药典参考吸收曲线',
      en: 'Clear pale-yellow oil with standard co-solvents (2% BA + 10% BB); USP reference depot profile',
    },
    defaults: {
      vehicle: 'sesame_oil',
      concentrationMgMl: 20.0,
      benzylAlcoholFraction: 0.02,
      benzylBenzoateFraction: 0.10,
    },
  },
  {
    id: 'inj_oil_castor_depot_10',
    category: 'injectable',
    supportedCompounds: ['EV', 'EC', 'EEn', 'EU', 'TU'],
    defaultRoutes: ['injection_im'],
    appearance: 'viscous_oil',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    compoundEvidenceTiers: { EU: 'tier_c_indirect_literature' },
    title: {
      zhCN: '高黏度蓖麻油缓释储库（Castor Oil，10 mg/mL）',
      en: 'High-Viscosity Castor Oil Depot (10 mg/mL)',
    },
    subtitle: {
      zhCN: '稠厚高黏度油液（如 Progynon Depot / Nebido 体系），峰谷波动最平缓',
      en: 'Thick high-viscosity oil (Progynon Depot / Nebido class) with flattest peak-to-trough ratio',
    },
    defaults: {
      vehicle: 'castor_oil',
      concentrationMgMl: 10.0,
      benzylAlcoholFraction: 0.02,
      benzylBenzoateFraction: 0.20,
    },
  },
  {
    id: 'inj_oil_mct_compounded_40',
    category: 'injectable',
    supportedCompounds: ['EV', 'EC', 'EEn', 'EU', 'TC', 'TE'],
    defaultRoutes: ['injection_sc', 'injection_im'],
    appearance: 'clear_medium_oil',
    riskTier: 'caution',
    evidenceTier: 'tier_c_indirect_literature',
    compoundEvidenceTiers: { TC: 'tier_b_animal_or_ivpt', TE: 'tier_b_animal_or_ivpt' },
    title: {
      zhCN: '自配高浓度 MCT 中链油剂（40 mg/mL + 20% BB）',
      en: 'Compounded High-Conc MCT Oil (40 mg/mL + 20% BB)',
    },
    subtitle: {
      zhCN: '无色或极浅透明薄油（小体积微升注射），达峰比芝麻油/蓖麻油更早且峰值更高',
      en: 'Colorless thin oil (micro-volume injection); earlier Tmax and sharper peak than sesame/castor oil',
    },
    defaults: {
      vehicle: 'mct_oil',
      concentrationMgMl: 40.0,
      benzylAlcoholFraction: 0.02,
      benzylBenzoateFraction: 0.20,
    },
    cautionBanner: {
      zhCN: '40 mg/mL 高浓度下 5 mg 仅对应 0.125 mL：储库比表面积更大且 MCT 组织清除更快（半衰期约 14 天），单凭周期末谷值血检极易低估第 2–3 天真实峰值。',
      en: 'At 40 mg/mL, 5 mg is only 0.125 mL: higher surface-to-volume ratio and faster 14-day MCT clearance produce sharper peaks that trough-only labs can miss.',
    },
  },
  {
    id: 'inj_oil_ethyl_oleate_50',
    category: 'injectable',
    supportedCompounds: ['EV', 'EC', 'EEn', 'TC', 'TE', 'P4'],
    defaultRoutes: ['injection_im', 'injection_sc'],
    appearance: 'ultra_thin_oil',
    riskTier: 'caution',
    evidenceTier: 'tier_c_indirect_literature',
    compoundEvidenceTiers: { TC: 'tier_b_animal_or_ivpt', TE: 'tier_b_animal_or_ivpt', P4: 'tier_b_animal_or_ivpt' },
    title: {
      zhCN: '超低黏度油酸乙酯高浓配方（Ethyl Oleate，50 mg/mL + 30% BB）',
      en: 'Ultra-Thin Ethyl Oleate High-Conc Depot (50 mg/mL + 30% BB)',
    },
    subtitle: {
      zhCN: '流动性近似水状的极薄酯类油液，肌束膜铺展最快，早期峰浓度显著抬升',
      en: 'Near-water fluidity monoester oil; rapid fascicle sheet spreading with elevated early peak',
    },
    defaults: {
      vehicle: 'ethyl_oleate',
      concentrationMgMl: 50.0,
      benzylAlcoholFraction: 0.02,
      benzylBenzoateFraction: 0.30,
    },
    cautionBanner: {
      zhCN: '油酸乙酯（约 3.9 cP）叠加 30% 苯甲酸苄酯会在前 48 小时产生显著吸收突峰，而助溶剂在 52 小时耗竭后尾段转为纯油过饱和慢释。',
      en: 'Ethyl oleate (~3.9 cP) with 30% BB causes rapid 48 h burst absorption followed by neat-oil supersaturation tailing after 52 h co-solvent washout.',
    },
  },
  {
    id: 'inj_aq_microcrystal_commercial',
    category: 'injectable',
    supportedCompounds: ['EC', 'EB', 'E2', 'T'],
    defaultRoutes: ['injection_im', 'injection_sc'],
    appearance: 'milky_white_suspension',
    riskTier: 'caution',
    evidenceTier: 'tier_a_human_pk',
    compoundEvidenceTiers: {
      EC: 'tier_a_human_pk',
      EB: 'tier_c_indirect_literature',
      E2: 'tier_c_indirect_literature',
      T: 'tier_c_indirect_literature',
    },
    title: {
      zhCN: '药用级微晶水混悬针剂（摇匀呈牛奶状白色悬浊，d50 ≈ 25 μm）',
      en: 'Pharmaceutical Microcrystalline Aqueous Suspension (Milky White, d50 ≈ 25 μm)',
    },
    subtitle: {
      zhCN: '静置有白色固体微晶沉淀、摇匀呈乳白不透明（如 Cyclofem EC / Agofollin EB / Aquadiol）',
      en: 'Settles into white solid sediment and shakes to opaque milkiness (Cyclofem EC / Agofollin EB)',
    },
    defaults: {
      vehicle: 'aqueous_microcrystal',
      crystalParticleUm: 25.0,
    },
    cautionBanner: {
      zhCN: '微晶水混悬由晶体熔点与粒径决定：苯甲酸雌二醇（EB，熔点 195 °C）水悬维持 16–21 天（比油剂慢 3–4 倍），切勿套用油剂给药周期。',
      en: 'Microcrystalline suspensions follow crystal lattice energy: EB (Tm 195 C) lasts 16-21 days in water (3-4x longer than EB in oil).',
    },
  },
  {
    id: 'inj_aq_microcrystal_een_compounded',
    category: 'injectable',
    supportedCompounds: ['EEn', 'EV'],
    defaultRoutes: ['injection_im', 'injection_sc'],
    appearance: 'milky_white_suspension',
    riskTier: 'high_variability',
    evidenceTier: 'tier_d_mechanistic_prior',
    title: {
      zhCN: '自配庚酸/戊酸雌二醇微晶水混悬液（低熔点酯类固体悬浊）',
      en: 'Compounded EEn / EV Microcrystalline Aqueous Suspension',
    },
    subtitle: {
      zhCN: '摇匀呈白色悬浊液（非透明液体！）；受重结晶粒径（15–80 μm）影响极大',
      en: 'Opaque white suspension on shaking (NOT clear water!); highly sensitive to crystal particle size (15-80 μm)',
    },
    defaults: {
      vehicle: 'aqueous_microcrystal',
      crystalParticleUm: 30.0,
    },
    cautionBanner: {
      zhCN: '高变异性提示（Tier D 机制先验）：庚酸雌二醇（EEn）熔点仅 94–96 °C，无商业人体水混悬临床参考；细晶（15 μm）峰值几乎是粗晶（80 μm）的两倍，建议结合峰+谷双相血检校准。',
      en: 'High variability (Tier D mechanistic prior): EEn has a low melting point (94-96 C) and zero commercial human aqueous trials; 15 μm crystals peak nearly 2x higher than 80 μm crystals.',
    },
  },
  {
    id: 'inj_aq_micellar_tween80',
    category: 'injectable',
    supportedCompounds: ['EEn', 'EV', 'EC', 'E2'],
    defaultRoutes: ['injection_im', 'injection_sc'],
    appearance: 'opalescent_micellar',
    riskTier: 'high_variability',
    evidenceTier: 'tier_d_mechanistic_prior',
    title: {
      zhCN: '表面活性剂/胶束水分散针剂（吐温-80 / 丙二醇增溶水剂）',
      en: 'Surfactant / Micellar Aqueous Dispersion (Polysorbate-80 / PG)',
    },
    subtitle: {
      zhCN: '半透明泛蓝光或轻摇易起细腻泡沫的水基分散液，兼具首日高突释与析出拖尾',
      en: 'Translucent opalescent/foaming surfactant liquid; sharp Day-1 micellar breakup burst + precipitated tail',
    },
    defaults: {
      vehicle: 'aqueous_micellar_emulsion',
    },
    cautionBanner: {
      zhCN: 'Tier D 机制先验：吐温-80/助溶剂胶束注射后被组织液稀释破乳，约 55% 剂量在首日突释达峰，仅余约 45% 原位析出形成慢尾，无人体临床试验基准。',
      en: 'Tier D mechanistic prior: interstitial dilution breaks surfactant micelles on Day 1 (~55% rapid burst, ~45% precipitated tail); lacks human clinical trial anchors.',
    },
  },
  {
    id: 'inj_aq_cyclodextrin_hpbcd',
    category: 'injectable',
    supportedCompounds: ['E2', 'EEn', 'EV', 'EC', 'P4', 'T'],
    defaultRoutes: ['injection_sc', 'injection_im'],
    appearance: 'water_clear_aqueous',
    riskTier: 'critical_spike',
    evidenceTier: 'tier_c_indirect_literature',
    compoundEvidenceTiers: {
      P4: 'tier_a_human_pk',
      E2: 'tier_c_indirect_literature',
      EEn: 'tier_c_indirect_literature',
      EV: 'tier_c_indirect_literature',
      EC: 'tier_c_indirect_literature',
      T: 'tier_c_indirect_literature',
    },
    title: {
      zhCN: '环糊精包合澄清真水溶液（HPβCD / SBEβCD，完全透明无沉淀）',
      en: 'Cyclodextrin Inclusion Aqueous Solution (HPβCD / SBEβCD, Water-Clear)',
    },
    subtitle: {
      zhCN: '外观如纯净水般完全澄清透明、静置无任何沉淀（无长效储库！1–2.5 小时暴冲达峰）',
      en: '100% water-clear solution with zero sediment (FORMS NO DEPOT! Spikes in 1-2.5 h and clears in <36 h)',
    },
    defaults: {
      vehicle: 'aqueous_cyclodextrin',
    },
    cautionBanner: {
      zhCN: '严重暴冲风险：环糊精包合水溶液不形成任何油滴或微晶储库！注射整周剂量（如 4–5 mg）将在 1–2.5 小时内引发破万 pg/mL 的类静脉推注峰值并在 24–36 小时跌回基线。若你的水剂静置分层或摇匀变白，请改选“微晶水混悬液”。',
      en: 'CRITICAL SPIKE WARNING: Cyclodextrin solutions form ZERO depot! Injecting a weekly 4-5 mg dose causes a >10,000 pg/mL spike within hours and crashes in 24-36 h. If your vial shakes cloudy/white, select Microcrystalline Suspension instead.',
    },
  },

  // ==========================================================================
  // 2. Transdermal Gels, Creams & Metered Sprays
  // ==========================================================================
  {
    id: 'gel_comm_carbomer_006',
    category: 'transdermal',
    supportedCompounds: ['E2', 'T'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'clear_alcohol_gel',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '商业标准 0.06% 水醇卡波姆凝胶（如爱斯妥 Oestrogel / EstroGel）',
      en: 'Standard 0.06% Hydroalcoholic Carbomer Gel (Oestrogel / EstroGel)',
    },
    subtitle: {
      zhCN: '透明水醇凝胶（每泵 1.25 g 含 0.75 mg E2），建议单次涂抹面积 200–400 cm²',
      en: 'Clear hydroalcoholic gel (0.75 mg E2 per 1.25 g actuation); optimal spread 200-400 cm²',
    },
    defaults: {
      transdermalBase: 'hydroalcoholic_carbomer',
      gelConcentrationPct: 0.06,
      areaCm2: 300,
    },
  },
  {
    id: 'gel_comm_pg_010',
    category: 'transdermal',
    supportedCompounds: ['E2', 'T'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'clear_alcohol_gel',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '商业 0.1% 丙二醇促渗凝胶（如 Divigel / Sandrena / Estreva）',
      en: '0.1% Propylene Glycol Enhanced Gel (Divigel / Sandrena / Estreva)',
    },
    subtitle: {
      zhCN: '含丙二醇抗结晶共溶剂，推荐涂抹于约 200 cm²（约一个手掌至前臂面积）',
      en: 'Contains propylene glycol co-solvent; recommended spread ~200 cm²',
    },
    defaults: {
      transdermalBase: 'propylene_glycol_gel',
      gelConcentrationPct: 0.10,
      areaCm2: 200,
    },
  },
  {
    id: 'gel_comp_high_conc_no_enhancer_060',
    category: 'transdermal',
    supportedCompounds: ['E2', 'T'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'clear_alcohol_gel',
    riskTier: 'high_variability',
    evidenceTier: 'tier_d_mechanistic_prior',
    compoundEvidenceTiers: { E2: 'tier_d_mechanistic_prior', T: 'tier_a_human_pk' },
    title: {
      zhCN: '自配高浓度纯醇卡波姆凝胶（0.5%–1.0%，无 IPM / 丙二醇助溶剂）',
      en: 'Compounded High-Strength Pure Hydroalcoholic Gel (0.5%-1.0%, No Enhancer)',
    },
    subtitle: {
      zhCN: '免洗洗手液或纯乙醇+卡波姆基底，干后皮肤偶见微量白霜状药物微晶析出',
      en: 'Hand-sanitizer / plain ethanol-carbomer base; prone to white microcrystal crusting as ethanol flashes off',
    },
    defaults: {
      transdermalBase: 'hydroalcoholic_carbomer',
      gelConcentrationPct: 0.60,
      areaCm2: 120,
    },
    cautionBanner: {
      zhCN: '闪蒸结晶折损（Tier D 机制先验）：>0.2% 的高浓纯乙醇凝胶在涂抹后 90 秒内乙醇挥发，跨越临界过饱和度析出惰性微晶结壳，每毫克有效吸收度较商业 0.06% 凝胶显著下降。',
      en: 'Flash-crystallization loss (Tier D mechanistic prior): >0.2% pure-alcohol gels nucleate an inert crystal crust on skin as ethanol evaporates in <90 s.',
    },
  },
  {
    id: 'gel_comp_ipm_enhanced_060',
    category: 'transdermal',
    supportedCompounds: ['E2', 'T'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'clear_alcohol_gel',
    riskTier: 'standard',
    evidenceTier: 'tier_c_indirect_literature',
    compoundEvidenceTiers: { E2: 'tier_c_indirect_literature', T: 'tier_b_animal_or_ivpt' },
    title: {
      zhCN: '自配高浓度 IPM / 促渗醇凝胶（0.5%–1.0%，含肉豆蔻酸异丙酯）',
      en: 'Compounded High-Strength IPM-Enhanced Gel (0.5%-1.0% + Isopropyl Myristate)',
    },
    subtitle: {
      zhCN: '含 1%–5% 非挥发性 IPM 或丙二醇共溶剂，挥发后保留液态微膜防止结晶',
      en: 'Contains non-volatile IPM/PG co-solvent preventing crystal collapse and fluidizing stratum corneum lipids',
    },
    defaults: {
      transdermalBase: 'ipm_enhanced_gel',
      gelConcentrationPct: 0.60,
      areaCm2: 150,
    },
  },
  {
    id: 'cream_emulsion_compounded',
    category: 'transdermal',
    supportedCompounds: ['E2', 'T', 'P4'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'opaque_white_cream',
    riskTier: 'caution',
    evidenceTier: 'tier_b_animal_or_ivpt',
    title: {
      zhCN: '药房调配水包油乳膏基质（VersaBase / Pentravan 白色乳霜）',
      en: 'Compounded Oil-in-Water Cream Base (VersaBase / Pentravan)',
    },
    subtitle: {
      zhCN: '不透明白色护肤霜状质地，油滴分配缓释，达峰慢且峰值约为水醇凝胶的 1/7（离体皮肤 IVPT 标定）',
      en: 'Opaque white cosmetic cream; slow partition from emulsion oil droplets calibrated via human skin Franz-cell IVPT',
    },
    defaults: {
      transdermalBase: 'cream_emulsion',
      gelConcentrationPct: 0.25,
      areaCm2: 150,
    },
  },
  {
    id: 'spray_octisalate_lenzetto',
    category: 'transdermal',
    supportedCompounds: ['E2'],
    defaultRoutes: ['transdermal_gel'],
    appearance: 'metered_mist_spray',
    riskTier: 'caution',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '定量水杨酸辛酯透皮喷雾（Lenzetto / Evamist，1.53 mg/喷）',
      en: 'Metered Octisalate Transdermal Spray (Lenzetto / Evamist, 1.53 mg/spray)',
    },
    subtitle: {
      zhCN: '1.7% E2 + 8.5% 水杨酸辛酯定容喷雾，前臂内侧互不重叠喷涂（20 cm²/喷）',
      en: '1.7% E2 + 8.5% octisalate spray on inner forearm in non-overlapping 20 cm² zones',
    },
    defaults: {
      transdermalBase: 'octisalate_spray',
      gelConcentrationPct: 1.70,
      areaCm2: 40,
    },
    cautionBanner: {
      zhCN: '勿按凝胶毫克数直接换算：Lenzetto 说明书实测 1/2/3 喷（1.53/3.06/4.59 mg）含基线稳态均值为 35.5/48.7/54.8 pg/mL，每毫克外源暴露仅约为丙二醇凝胶的 1/3。',
      en: 'Do NOT equate mg-for-mg with gel: Lenzetto SmPC Day-14 Cavg is 35.5/48.7/54.8 pg/mL for 1/2/3 sprays (~0.36x per-mg exposure vs PG gel).',
    },
  },

  // ==========================================================================
  // 3. Rectal & Vaginal / Mucosal Suppositories (E2 & P4)
  // ==========================================================================
  {
    id: 'supp_witepsol_rectal_lower',
    category: 'suppository',
    supportedCompounds: ['E2', 'P4'],
    defaultRoutes: ['rectal', 'vaginal'],
    appearance: 'waxy_torpedo_pessary',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '半合成硬脂/可可脂成型栓（Witepsol / Cyclogest，下中段浅置）',
      en: 'Molded Hard-Fat / Witepsol Suppository (Cyclogest Class, Lower-Middle Placement)',
    },
    subtitle: {
      zhCN: '乳白蜡质鱼雷形栓剂（34–36 °C 体温融化），置入直肠下中段（括约肌内 2–4 cm）绕过肝首过',
      en: 'Waxy molded torpedo pessary melting at body temperature; lower/middle rectal placement bypasses liver',
    },
    defaults: {
      suppositoryBase: 'hard_fat_witepsol',
      rectalDepth: 'lower_middle',
      mucosalLining: 'native_mucosa',
    },
  },
  {
    id: 'supp_cocoa_butter_compounded',
    category: 'suppository',
    supportedCompounds: ['E2', 'P4'],
    defaultRoutes: ['rectal', 'vaginal'],
    appearance: 'waxy_torpedo_pessary',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    title: {
      zhCN: '自制/药房可可脂模具栓（Cocoa Butter，缓释脂膜分配）',
      en: 'Compounded Cocoa Butter Suppository (Butyrum Cacao Molded)',
    },
    subtitle: {
      zhCN: '天然淡黄可可脂基底，融化快但亲脂截留明显，>100 mg P4 或 >0.5 mg E2 呈次线性饱和',
      en: 'Natural cocoa-butter base; rapid melt with lipid-film partitioning and sub-linear mucosal saturation',
    },
    defaults: {
      suppositoryBase: 'cocoa_butter',
      rectalDepth: 'lower_middle',
      mucosalLining: 'native_mucosa',
    },
  },
  {
    id: 'supp_oil_softgel_punctured',
    category: 'suppository',
    supportedCompounds: ['P4', 'E2'],
    defaultRoutes: ['rectal', 'vaginal'],
    appearance: 'punctured_oil_softgel',
    riskTier: 'standard',
    evidenceTier: 'tier_a_human_pk',
    compoundEvidenceTiers: { P4: 'tier_a_human_pk', E2: 'tier_c_indirect_literature' },
    title: {
      zhCN: '微粉化油悬软胶囊直肠/黏膜给药（如安琪坦 Utrogestan / Prometrium 润湿或刺破）',
      en: 'Micronized Oil Softgel Capsule Used Rectally/Vaginally (Utrogestan / Prometrium)',
    },
    subtitle: {
      zhCN: '明胶外壳吸水软化破裂后释放花生油/葵花籽油微粉混悬液，避免口服 98% 首过灭活与嗜睡',
      en: 'Gelatin shell ruptures to release oil-suspended micronized steroid, bypassing 98% oral first-pass metabolism',
    },
    defaults: {
      suppositoryBase: 'oil_softgel_capsule',
      rectalDepth: 'lower_middle',
      mucosalLining: 'native_mucosa',
    },
  },
  {
    id: 'supp_peg_macrogol_hydrophilic',
    category: 'suppository',
    supportedCompounds: ['E2', 'P4'],
    defaultRoutes: ['rectal', 'vaginal'],
    appearance: 'translucent_peg_pessary',
    riskTier: 'caution',
    evidenceTier: 'tier_c_indirect_literature',
    title: {
      zhCN: '水溶性聚乙二醇基质栓（PEG 1000/4000，无油脂截留快峰）',
      en: 'Hydrophilic PEG / Macrogol Suppository (Rapid Aqueous Dissolution)',
    },
    subtitle: {
      zhCN: '半透明偏硬水溶栓，直接溶解于黏液层无油相分配延迟，达峰更快更高（2–2.5 h）',
      en: 'Translucent firm water-soluble base dissolving directly in mucus; faster, sharper 2-2.5 h peak',
    },
    defaults: {
      suppositoryBase: 'peg_macrogol',
      rectalDepth: 'lower_middle',
      mucosalLining: 'native_mucosa',
    },
    cautionBanner: {
      zhCN: '高渗 PEG 基质会向肠腔吸取水分刺激蠕动：若在置入后 1–2 小时内诱发排便排出，请在记录中填写实际留存小时数（retentionHours）以截断未吸收剂量。',
      en: 'Hyperosmolar PEG bases draw water and may trigger early expulsion; set retentionHours if expelled within 1-3 hours.',
    },
  },
];

const PRESET_MAP: ReadonlyMap<string, FormulationPreset> = new Map(
  FORMULATION_PRESETS.map((p) => [p.id, p]),
);

export function getFormulationPreset(presetId: string): FormulationPreset | undefined {
  return PRESET_MAP.get(presetId);
}

/**
 * Resolves the exact compound-specific `EvidenceTier` for a formulation preset.
 * For multi-compound presets (e.g. `inj_aq_microcrystal_commercial` where `EC` Cyclofem is Tier A
 * while `EB` Agofollin / `E2` Aquadiol / `T` are Tier C, or `inj_aq_cyclodextrin_hpbcd` where `P4`
 * Prolutex is Tier A while estrogens/androgens are Tier C), returns the exact compound-resolved tier
 * (or `tier_d_mechanistic_prior` if `compound` is unsupported by the preset).
 */
export function resolvePresetEvidenceTier(
  presetId: string,
  compound?: CompoundId,
): EvidenceTier | undefined {
  const preset = PRESET_MAP.get(presetId);
  if (!preset) return undefined;
  if (!compound) return preset.evidenceTier;
  if (!preset.supportedCompounds.includes(compound)) {
    return 'tier_d_mechanistic_prior';
  }
  return preset.compoundEvidenceTiers?.[compound] ?? preset.evidenceTier;
}

export function listFormulationPresets(options?: {
  readonly category?: FormulationCategory;
  readonly compound?: CompoundId;
  readonly route?: AdministrationRoute;
}): readonly FormulationPreset[] {
  return FORMULATION_PRESETS.filter((p) => {
    if (options?.category && p.category !== options.category) return false;
    if (options?.compound && !p.supportedCompounds.includes(options.compound)) return false;
    if (options?.route && !p.defaultRoutes.includes(options.route)) return false;
    return true;
  });
}

/**
 * Applies a formulation preset's biopharmaceutic defaults onto a partial/complete `DoseEvent`
 * without overwriting fields explicitly supplied by the user.
 */
export function applyFormulationPreset(event: DoseEvent, presetId: string): DoseEvent {
  const preset = PRESET_MAP.get(presetId);
  if (!preset) {
    throw new Error(`Unknown formulation preset '${presetId}'`);
  }
  const d = preset.defaults;
  return {
    ...event,
    vehicle: event.vehicle ?? d.vehicle,
    concentrationMgMl: event.concentrationMgMl ?? d.concentrationMgMl,
    benzylAlcoholFraction: event.benzylAlcoholFraction ?? d.benzylAlcoholFraction,
    benzylBenzoateFraction: event.benzylBenzoateFraction ?? d.benzylBenzoateFraction,
    crystalParticleUm: event.crystalParticleUm ?? d.crystalParticleUm,
    transdermalBase: event.transdermalBase ?? d.transdermalBase,
    gelConcentrationPct: event.gelConcentrationPct ?? d.gelConcentrationPct,
    areaCm2: event.areaCm2 ?? d.areaCm2,
    suppositoryBase: event.suppositoryBase ?? d.suppositoryBase,
    rectalDepth: event.rectalDepth ?? d.rectalDepth,
    mucosalLining: event.mucosalLining ?? d.mucosalLining,
  };
}

// ============================================================================
// Real-Time Pre-Submit Form Guardrail Diagnostics (Bilingual zh-CN / en)
// ============================================================================

export type GuardrailSeverity = 'info' | 'caution' | 'high_risk';

export type GuardrailCode =
  | 'CYCLODEXTRIN_NO_DEPOT_SPIKE'
  | 'EEN_AQUEOUS_LOW_MELTING_POINT'
  | 'EB_AQUEOUS_LONG_LATTICE_TAIL'
  | 'HIGH_CONC_OIL_MICRO_VOLUME'
  | 'HIGH_CONC_GEL_CRYSTAL_CRUST'
  | 'GEL_EXCESSIVE_SURFACE_DENSITY'
  | 'SPRAY_LOWER_PER_MG_EXPOSURE'
  | 'RECTAL_UPPER_PORTAL_FIRST_PASS'
  | 'SUPPOSITORY_MUCOSAL_SATURATION';

export interface DoseGuardrailDiagnostic {
  readonly code: GuardrailCode;
  readonly severity: GuardrailSeverity;
  readonly title: BilingualText;
  readonly message: BilingualText;
  readonly suggestedPresetId?: string;
}

export function inspectDoseEventGuardrails(event: DoseEvent): readonly DoseGuardrailDiagnostic[] {
  const out: DoseGuardrailDiagnostic[] = [];
  const isInj = event.route === 'injection_im' || event.route === 'injection_sc';

  if (isInj && event.vehicle === 'aqueous_cyclodextrin') {
    out.push({
      code: 'CYCLODEXTRIN_NO_DEPOT_SPIKE',
      severity: 'high_risk',
      title: {
        zhCN: '环糊精水剂无长效储库（防误选核对）',
        en: 'Cyclodextrin Aqueous Solution Forms No Depot (Verify Appearance)',
      },
      message: {
        zhCN: `当前选择了完全透明的环糊精包合水溶液（${event.doseMg} mg）：药物将在 1–2.5 小时内类静脉暴冲达峰并在 24–36 小时排空。若药液静置有白色沉淀、摇匀呈牛奶状悬浊，请切换为“微晶水混悬液”。`,
        en: `Water-clear cyclodextrin solution (${event.doseMg} mg) releases in an IV-like 1-2.5 h spike and washes out in 24-36 h. If your vial shakes cloudy/milky white, switch to Microcrystalline Suspension.`,
      },
      suggestedPresetId: 'inj_aq_microcrystal_commercial',
    });
  }

  if (
    isInj &&
    event.compound === 'EEn' &&
    (event.vehicle === 'aqueous_microcrystal' || event.vehicle === 'aqueous_micellar_emulsion')
  ) {
    out.push({
      code: 'EEN_AQUEOUS_LOW_MELTING_POINT',
      severity: 'high_risk',
      title: {
        zhCN: '庚酸雌二醇（EEn）水基混悬/胶束高变异性提示（Tier D 机制先验）',
        en: 'High Variability on Aqueous Estradiol Enanthate (EEn, Tier D Prior)',
      },
      message: {
        zhCN: 'EEn 晶体熔点仅 94–96 °C，无商业人体水悬针剂临床基准，吸收速度高度依赖重结晶粒径（15–80 μm）与吐温表面活性剂比例，峰值波动远大于油剂，建议在给药后第 2 天与周期末双点验血校准。',
        en: 'EEn has a low crystal melting point (94-96 C) and zero commercial human aqueous suspension trials; release varies strongly with particle size (15-80 μm) and surfactant burst. Calibrate with both Day-2 peak and trough labs.',
      },
    });
  }

  if (isInj && event.compound === 'EB' && event.vehicle === 'aqueous_microcrystal') {
    out.push({
      code: 'EB_AQUEOUS_LONG_LATTICE_TAIL',
      severity: 'caution',
      title: {
        zhCN: '苯甲酸雌二醇（EB）微晶水悬比油剂慢 3–4 倍',
        en: 'Aqueous Microcrystalline EB Outlasts EB Oil by 3-4x',
      },
      message: {
        zhCN: 'EB 晶体熔点高达 195 °C（Agofollin Depot 机制），微晶水悬作用长达 16–21 天，若按油剂每 3–4 天高频注射会导致显著蓄积。',
        en: 'With a 195 C crystal melting point (Agofollin Depot), microcrystalline aqueous EB lasts 16-21 days; dosing every 3-4 days like EB oil will cause substantial accumulation.',
      },
    });
  }

  if (isInj && (event.concentrationMgMl ?? 0) >= 35.0) {
    const volMl = event.doseMg / event.concentrationMgMl!;
    out.push({
      code: 'HIGH_CONC_OIL_MICRO_VOLUME',
      severity: 'caution',
      title: {
        zhCN: `高浓度微体积注射（${event.concentrationMgMl} mg/mL → ${volMl.toFixed(3)} mL）`,
        en: `High-Concentration Micro-Volume Depot (${event.concentrationMgMl} mg/mL -> ${volMl.toFixed(3)} mL)`,
      },
      message: {
        zhCN: `注射体积仅 ${volMl.toFixed(3)} mL：储库比表面积增大加速早期吸收，且普通留置死腔（~0.05–0.07 mL）针头易造成显著剂量误差，建议使用低死腔一体式注射器刻度核对。`,
        en: `Depot volume is only ${volMl.toFixed(3)} mL: higher surface-to-volume ratio accelerates early release, and standard hub dead space (~0.05-0.07 mL) can skew delivered dose unless low-dead-space syringes are used.`,
      },
    });
  }

  if (
    event.route === 'transdermal_gel' &&
    (event.gelConcentrationPct ?? 0) > 0.20 &&
    (!event.transdermalBase || event.transdermalBase === 'hydroalcoholic_carbomer')
  ) {
    out.push({
      code: 'HIGH_CONC_GEL_CRYSTAL_CRUST',
      severity: 'caution',
      title: {
        zhCN: '高浓度无促渗纯醇凝胶存在闪蒸结晶折损（Tier D 机制先验）',
        en: 'Flash-Evaporation Crystallization Loss on Unenhanced High-% Gel (Tier D Prior)',
      },
      message: {
        zhCN: `当前浓度 ${event.gelConcentrationPct}% 超过纯水醇卡波姆抗结晶上限（~0.15%），乙醇挥发后易在皮肤表面析出惰性白霜微晶。若配方含肉豆蔻酸异丙酯（IPM）或丙二醇，请将基质切换为对应促渗类型以获得准确曲线。`,
        en: `At ${event.gelConcentrationPct}%, plain hydroalcoholic carbomer gels nucleate an inert crystal crust on skin as ethanol evaporates. If your gel contains IPM or PG, select the matching enhanced base.`,
      },
      suggestedPresetId: 'gel_comp_ipm_enhanced_060',
    });
  }

  if (
    event.route === 'transdermal_gel' &&
    event.areaCm2 &&
    event.areaCm2 > 0 &&
    event.doseMg / event.areaCm2 > 0.025 &&
    event.transdermalBase !== 'octisalate_spray'
  ) {
    out.push({
      code: 'GEL_EXCESSIVE_SURFACE_DENSITY',
      severity: 'info',
      title: {
        zhCN: '涂抹面积过小触发角质层储库饱和',
        en: 'Small Spread Area Triggers Stratum Corneum Saturation',
      },
      message: {
        zhCN: `当前面密度（${(event.doseMg / event.areaCm2).toFixed(3)} mg/cm²）远高于 Järvinen 1997 最优透皮面密度（~0.005 mg/cm²），适当扩大涂抹面积可提升单位剂量生物利用度。`,
        en: `Surface density (${(event.doseMg / event.areaCm2).toFixed(3)} mg/cm²) exceeds optimal ~0.005 mg/cm² (Järvinen 1997); spreading slightly wider improves per-mg absorption.`,
      },
    });
  }

  if (event.route === 'transdermal_gel' && event.transdermalBase === 'octisalate_spray') {
    out.push({
      code: 'SPRAY_LOWER_PER_MG_EXPOSURE',
      severity: 'info',
      title: {
        zhCN: '水杨酸辛酯喷雾每毫克血药低于传统凝胶',
        en: 'Octisalate Spray Yields ~0.36x Per-mg Exposure vs Gel',
      },
      message: {
        zhCN: '已启用 Lenzetto 喷雾动力学（每喷 1.53 mg 对应约 11.6 pg/mL/mg 外源稳态均值，且喷后 1 小时涂防晒霜会降低约 10% 吸收）。',
        en: 'Using Lenzetto spray kinetics (~11.6 pg/mL/mg exogenous Cavg at 1.53 mg/spray; sunscreen 1 h post-spray reduces absorption by ~10%).',
      },
    });
  }

  if (event.route === 'rectal' && event.rectalDepth === 'upper_portal') {
    out.push({
      code: 'RECTAL_UPPER_PORTAL_FIRST_PASS',
      severity: 'caution',
      title: {
        zhCN: '直肠上段过深置入触发门静脉首过灭活',
        en: 'Deep Upper-Rectal Placement Drains to Hepatic Portal Vein',
      },
      message: {
        zhCN: '直肠上静脉汇入肠系膜下静脉进入肝脏，系统雌二醇/黄体酮峰值较下中段（括约肌内 2–4 cm 下腔静脉直通）下降超 50%，并显著升高雌酮（E1）或四氢孕酮嗜睡代谢物。',
        en: 'Superior rectal veins drain into the portal system, cutting systemic E2/P4 by >50% vs lower/middle (2-4 cm) placement and elevating estrone (E1) or sedative allopregnanolone.',
      },
    });
  }

  if (
    (event.route === 'rectal' || event.route === 'vaginal') &&
    ((event.compound === 'E2' && event.doseMg > 1.0) || (event.compound === 'P4' && event.doseMg > 200.0))
  ) {
    out.push({
      code: 'SUPPOSITORY_MUCOSAL_SATURATION',
      severity: 'info',
      title: {
        zhCN: '单次高剂量栓剂存在黏膜溶出饱和效应',
        en: 'Sub-Linear Mucosal Saturation at High Single Suppository Dose',
      },
      message: {
        zhCN: '受限于 1–3 mL 局部黏液液体积与油-水界面面积，大剂量单粒栓剂呈次线性吸收（如可可脂黄体酮 200 mg 较 100 mg AUC 仅增至 1.38 倍，分次 q12h 给药利用率更高）。',
        en: 'Limited mucosal fluid (1-3 mL) causes sub-linear saturation at high single doses (200 mg vs 100 mg P4 yields ~1.38x AUC; split q12h dosing achieves higher systemic exposure).',
      },
    });
  }

  return out;
}
