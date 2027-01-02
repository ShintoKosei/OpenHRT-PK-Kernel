import Foundation

// MARK: - Appearance-Disambiguated Presets & Bilingual Safety Guardrails (v1.1.0)

public struct BilingualText: Sendable, Codable, Equatable, Hashable {
    public let zhCN: String
    public let en: String

    public init(zhCN: String, en: String) {
        self.zhCN = zhCN
        self.en = en
    }
}

public enum FormulationCategory: String, Sendable, Codable, CaseIterable {
    case injectable
    case transdermal
    case suppository
}

public enum PhysicalAppearanceHint: String, Sendable, Codable, CaseIterable {
    case viscousOil = "viscous_oil"
    case clearMediumOil = "clear_medium_oil"
    case ultraThinOil = "ultra_thin_oil"
    case milkyWhiteSuspension = "milky_white_suspension"
    case opalescentMicellar = "opalescent_micellar"
    case waterClearAqueous = "water_clear_aqueous"
    case clearAlcoholGel = "clear_alcohol_gel"
    case opaqueWhiteCream = "opaque_white_cream"
    case meteredMistSpray = "metered_mist_spray"
    case waxyTorpedoPessary = "waxy_torpedo_pessary"
    case puncturedOilSoftgel = "punctured_oil_softgel"
    case translucentPegPessary = "translucent_peg_pessary"
}

public enum PresetRiskTier: String, Sendable, Codable, CaseIterable {
    case standard
    case caution
    case highVariability = "high_variability"
    case criticalSpike = "critical_spike"
}

public enum EvidenceTier: String, Sendable, Codable, CaseIterable {
    case tierAHumanPk = "tier_a_human_pk"
    case tierBAnimalOrIvpt = "tier_b_animal_or_ivpt"
    case tierCIndirectLiterature = "tier_c_indirect_literature"
    case tierDMechanisticPrior = "tier_d_mechanistic_prior"
}

public struct FormulationPresetDefaults: Sendable, Codable, Equatable {
    public let vehicle: DepotVehicle?
    public let concentrationMgMl: Double?
    public let benzylAlcoholFraction: Double?
    public let benzylBenzoateFraction: Double?
    public let crystalParticleUm: Double?
    public let transdermalBase: TransdermalVehicleBase?
    public let gelConcentrationPct: Double?
    public let areaCm2: Double?
    public let suppositoryBase: SuppositoryBase?
    public let rectalDepth: RectalPlacementDepth?
    public let mucosalLining: MucosalLiningType?

    public init(
        vehicle: DepotVehicle? = nil,
        concentrationMgMl: Double? = nil,
        benzylAlcoholFraction: Double? = nil,
        benzylBenzoateFraction: Double? = nil,
        crystalParticleUm: Double? = nil,
        transdermalBase: TransdermalVehicleBase? = nil,
        gelConcentrationPct: Double? = nil,
        areaCm2: Double? = nil,
        suppositoryBase: SuppositoryBase? = nil,
        rectalDepth: RectalPlacementDepth? = nil,
        mucosalLining: MucosalLiningType? = nil
    ) {
        self.vehicle = vehicle
        self.concentrationMgMl = concentrationMgMl
        self.benzylAlcoholFraction = benzylAlcoholFraction
        self.benzylBenzoateFraction = benzylBenzoateFraction
        self.crystalParticleUm = crystalParticleUm
        self.transdermalBase = transdermalBase
        self.gelConcentrationPct = gelConcentrationPct
        self.areaCm2 = areaCm2
        self.suppositoryBase = suppositoryBase
        self.rectalDepth = rectalDepth
        self.mucosalLining = mucosalLining
    }
}

public struct FormulationPreset: Sendable, Codable, Equatable, Identifiable {
    public let id: String
    public let category: FormulationCategory
    public let supportedCompounds: [CompoundId]
    public let defaultRoutes: [AdministrationRoute]
    public let appearance: PhysicalAppearanceHint
    public let riskTier: PresetRiskTier
    public let evidenceTier: EvidenceTier
    public let compoundEvidenceTiers: [CompoundId: EvidenceTier]
    public let title: BilingualText
    public let subtitle: BilingualText
    public let defaults: FormulationPresetDefaults
    public let cautionBanner: BilingualText?

    public init(
        id: String,
        category: FormulationCategory,
        supportedCompounds: [CompoundId],
        defaultRoutes: [AdministrationRoute],
        appearance: PhysicalAppearanceHint,
        riskTier: PresetRiskTier,
        evidenceTier: EvidenceTier,
        compoundEvidenceTiers: [CompoundId: EvidenceTier] = [:],
        title: BilingualText,
        subtitle: BilingualText,
        defaults: FormulationPresetDefaults,
        cautionBanner: BilingualText?
    ) {
        self.id = id
        self.category = category
        self.supportedCompounds = supportedCompounds
        self.defaultRoutes = defaultRoutes
        self.appearance = appearance
        self.riskTier = riskTier
        self.evidenceTier = evidenceTier
        self.compoundEvidenceTiers = compoundEvidenceTiers
        self.title = title
        self.subtitle = subtitle
        self.defaults = defaults
        self.cautionBanner = cautionBanner
    }

    public func evidenceTier(for compound: CompoundId?) -> EvidenceTier {
        guard let compound else { return evidenceTier }
        guard supportedCompounds.contains(compound) else { return .tierDMechanisticPrior }
        return compoundEvidenceTiers[compound] ?? evidenceTier
    }
}

public enum GuardrailSeverity: String, Sendable, Codable, CaseIterable {
    case info
    case caution
    case highRisk = "high_risk"
}

public enum GuardrailCode: String, Sendable, Codable, CaseIterable {
    case cyclodextrinNoDepotSpike = "CYCLODEXTRIN_NO_DEPOT_SPIKE"
    case eenAqueousLowMeltingPoint = "EEN_AQUEOUS_LOW_MELTING_POINT"
    case ebAqueousLongLatticeTail = "EB_AQUEOUS_LONG_LATTICE_TAIL"
    case highConcOilMicroVolume = "HIGH_CONC_OIL_MICRO_VOLUME"
    case highConcGelCrystalCrust = "HIGH_CONC_GEL_CRYSTAL_CRUST"
    case gelExcessiveSurfaceDensity = "GEL_EXCESSIVE_SURFACE_DENSITY"
    case sprayLowerPerMgExposure = "SPRAY_LOWER_PER_MG_EXPOSURE"
    case rectalUpperPortalFirstPass = "RECTAL_UPPER_PORTAL_FIRST_PASS"
    case suppositoryMucosalSaturation = "SUPPOSITORY_MUCOSAL_SATURATION"
}

public struct DoseGuardrailDiagnostic: Sendable, Codable, Equatable {
    public let code: GuardrailCode
    public let severity: GuardrailSeverity
    public let title: BilingualText
    public let message: BilingualText
    public let suggestedPresetId: String?
}

public enum FormulationPresets {
    public static let all: [FormulationPreset] = [
        // 1. Injectables (Oils & 3 Distinct Aqueous Mechanisms)
        FormulationPreset(
            id: "inj_oil_sesame_standard_20",
            category: .injectable,
            supportedCompounds: [.eb, .ev, .ec, .een, .tc, .te, .p4],
            defaultRoutes: [.injectionIM, .injectionSC],
            appearance: .clearMediumOil,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "标准植物长链油剂（芝麻油 / 棉籽油，20 mg/mL）",
                en: "Standard LCT Oil Solution (Sesame / Cottonseed, 20 mg/mL)"
            ),
            subtitle: BilingualText(
                zhCN: "澄清淡黄色油液，中低助溶剂比例（2% BA + 10% BB），USP 药典参考吸收曲线",
                en: "Clear pale-yellow oil with standard co-solvents (2% BA + 10% BB); USP reference depot profile"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .sesameOil,
                concentrationMgMl: 20.0,
                benzylAlcoholFraction: 0.02,
                benzylBenzoateFraction: 0.10
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "inj_oil_castor_depot_10",
            category: .injectable,
            supportedCompounds: [.ev, .ec, .een, .eu, .tu],
            defaultRoutes: [.injectionIM],
            appearance: .viscousOil,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            compoundEvidenceTiers: [.eu: .tierCIndirectLiterature],
            title: BilingualText(
                zhCN: "高黏度蓖麻油缓释储库（Castor Oil，10 mg/mL）",
                en: "High-Viscosity Castor Oil Depot (10 mg/mL)"
            ),
            subtitle: BilingualText(
                zhCN: "稠厚高黏度油液（如 Progynon Depot / Nebido 体系），峰谷波动最平缓",
                en: "Thick high-viscosity oil (Progynon Depot / Nebido class) with flattest peak-to-trough ratio"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .castorOil,
                concentrationMgMl: 10.0,
                benzylAlcoholFraction: 0.02,
                benzylBenzoateFraction: 0.20
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "inj_oil_mct_compounded_40",
            category: .injectable,
            supportedCompounds: [.ev, .ec, .een, .eu, .tc, .te],
            defaultRoutes: [.injectionSC, .injectionIM],
            appearance: .clearMediumOil,
            riskTier: .caution,
            evidenceTier: .tierCIndirectLiterature,
            compoundEvidenceTiers: [.tc: .tierBAnimalOrIvpt, .te: .tierBAnimalOrIvpt],
            title: BilingualText(
                zhCN: "自配高浓度 MCT 中链油剂（40 mg/mL + 20% BB）",
                en: "Compounded High-Conc MCT Oil (40 mg/mL + 20% BB)"
            ),
            subtitle: BilingualText(
                zhCN: "无色或极浅透明薄油（小体积微升注射），达峰比芝麻油/蓖麻油更早且峰值更高",
                en: "Colorless thin oil (micro-volume injection); earlier Tmax and sharper peak than sesame/castor oil"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .mctOil,
                concentrationMgMl: 40.0,
                benzylAlcoholFraction: 0.02,
                benzylBenzoateFraction: 0.20
            ),
            cautionBanner: BilingualText(
                zhCN: "40 mg/mL 高浓度下 5 mg 仅对应 0.125 mL：储库比表面积更大且 MCT 组织清除更快（半衰期约 14 天），单凭周期末谷值血检极易低估第 2–3 天真实峰值。",
                en: "At 40 mg/mL, 5 mg is only 0.125 mL: higher surface-to-volume ratio and faster 14-day MCT clearance produce sharper peaks that trough-only labs can miss."
            )
        ),
        FormulationPreset(
            id: "inj_oil_ethyl_oleate_50",
            category: .injectable,
            supportedCompounds: [.ev, .ec, .een, .tc, .te, .p4],
            defaultRoutes: [.injectionIM, .injectionSC],
            appearance: .ultraThinOil,
            riskTier: .caution,
            evidenceTier: .tierCIndirectLiterature,
            compoundEvidenceTiers: [.tc: .tierBAnimalOrIvpt, .te: .tierBAnimalOrIvpt, .p4: .tierBAnimalOrIvpt],
            title: BilingualText(
                zhCN: "超低黏度油酸乙酯高浓配方（Ethyl Oleate，50 mg/mL + 30% BB）",
                en: "Ultra-Thin Ethyl Oleate High-Conc Depot (50 mg/mL + 30% BB)"
            ),
            subtitle: BilingualText(
                zhCN: "流动性近似水状的极薄酯类油液，肌束膜铺展最快，早期峰浓度显著抬升",
                en: "Near-water fluidity monoester oil; rapid fascicle sheet spreading with elevated early peak"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .ethylOleate,
                concentrationMgMl: 50.0,
                benzylAlcoholFraction: 0.02,
                benzylBenzoateFraction: 0.30
            ),
            cautionBanner: BilingualText(
                zhCN: "油酸乙酯（约 3.9 cP）叠加 30% 苯甲酸苄酯会在前 48 小时产生显著吸收突峰，而助溶剂在 52 小时耗竭后尾段转为纯油过饱和慢释。",
                en: "Ethyl oleate (~3.9 cP) with 30% BB causes rapid 48 h burst absorption followed by neat-oil supersaturation tailing after 52 h co-solvent washout."
            )
        ),
        FormulationPreset(
            id: "inj_aq_microcrystal_commercial",
            category: .injectable,
            supportedCompounds: [.ec, .eb, .e2, .t],
            defaultRoutes: [.injectionIM, .injectionSC],
            appearance: .milkyWhiteSuspension,
            riskTier: .caution,
            evidenceTier: .tierAHumanPk,
            compoundEvidenceTiers: [.ec: .tierAHumanPk, .eb: .tierCIndirectLiterature, .e2: .tierCIndirectLiterature, .t: .tierCIndirectLiterature],
            title: BilingualText(
                zhCN: "药用级微晶水混悬针剂（摇匀呈牛奶状白色悬浊，d50 ≈ 25 μm）",
                en: "Pharmaceutical Microcrystalline Aqueous Suspension (Milky White, d50 ≈ 25 μm)"
            ),
            subtitle: BilingualText(
                zhCN: "静置有白色固体微晶沉淀、摇匀呈乳白不透明（如 Cyclofem EC / Agofollin EB / Aquadiol）",
                en: "Settles into white solid sediment and shakes to opaque milkiness (Cyclofem EC / Agofollin EB)"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .aqueousMicrocrystal,
                crystalParticleUm: 25.0
            ),
            cautionBanner: BilingualText(
                zhCN: "微晶水混悬由晶体熔点与粒径决定：苯甲酸雌二醇（EB，熔点 195 °C）水悬维持 16–21 天（比油剂慢 3–4 倍），切勿套用油剂给药周期。",
                en: "Microcrystalline suspensions follow crystal lattice energy: EB (Tm 195 C) lasts 16-21 days in water (3-4x longer than EB in oil)."
            )
        ),
        FormulationPreset(
            id: "inj_aq_microcrystal_een_compounded",
            category: .injectable,
            supportedCompounds: [.een, .ev],
            defaultRoutes: [.injectionIM, .injectionSC],
            appearance: .milkyWhiteSuspension,
            riskTier: .highVariability,
            evidenceTier: .tierDMechanisticPrior,
            title: BilingualText(
                zhCN: "自配庚酸/戊酸雌二醇微晶水混悬液（低熔点酯类固体悬浊）",
                en: "Compounded EEn / EV Microcrystalline Aqueous Suspension"
            ),
            subtitle: BilingualText(
                zhCN: "摇匀呈白色悬浊液（非透明液体！）；受重结晶粒径（15–80 μm）影响极大",
                en: "Opaque white suspension on shaking (NOT clear water!); highly sensitive to crystal particle size (15-80 μm)"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .aqueousMicrocrystal,
                crystalParticleUm: 30.0
            ),
            cautionBanner: BilingualText(
                zhCN: "高变异性提示：庚酸雌二醇（EEn）熔点仅 94–96 °C，无商业人体水混悬临床参考；细晶（15 μm）峰值几乎是粗晶（80 μm）的两倍，建议结合峰+谷双相血检校准。",
                en: "High variability: EEn has a low melting point (94-96 C) and zero commercial human aqueous trials; 15 μm crystals peak nearly 2x higher than 80 μm crystals."
            )
        ),
        FormulationPreset(
            id: "inj_aq_micellar_tween80",
            category: .injectable,
            supportedCompounds: [.een, .ev, .ec, .e2],
            defaultRoutes: [.injectionIM, .injectionSC],
            appearance: .opalescentMicellar,
            riskTier: .highVariability,
            evidenceTier: .tierDMechanisticPrior,
            title: BilingualText(
                zhCN: "表面活性剂/胶束水分散针剂（吐温-80 / 丙二醇增溶水剂）",
                en: "Surfactant / Micellar Aqueous Dispersion (Polysorbate-80 / PG)"
            ),
            subtitle: BilingualText(
                zhCN: "半透明泛蓝光或轻摇易起细腻泡沫的水基分散液，兼具首日高突释与析出拖尾",
                en: "Translucent opalescent/foaming surfactant liquid; sharp Day-1 micellar breakup burst + precipitated tail"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .aqueousMicellarEmulsion
            ),
            cautionBanner: BilingualText(
                zhCN: "吐温-80/助溶剂胶束注射后被组织液稀释破乳，约 55% 剂量在首日突释达峰，仅余约 45% 原位析出形成慢尾，不能按油剂 7–10 天平缓曲线推算。",
                en: "Interstitial dilution breaks surfactant micelles on Day 1 (~55% rapid burst, ~45% precipitated tail); curves are far spikier than oil depots."
            )
        ),
        FormulationPreset(
            id: "inj_aq_cyclodextrin_hpbcd",
            category: .injectable,
            supportedCompounds: [.e2, .een, .ev, .ec, .p4, .t],
            defaultRoutes: [.injectionSC, .injectionIM],
            appearance: .waterClearAqueous,
            riskTier: .criticalSpike,
            evidenceTier: .tierCIndirectLiterature,
            compoundEvidenceTiers: [.p4: .tierAHumanPk, .e2: .tierCIndirectLiterature, .een: .tierCIndirectLiterature, .ev: .tierCIndirectLiterature, .ec: .tierCIndirectLiterature, .t: .tierCIndirectLiterature],
            title: BilingualText(
                zhCN: "环糊精包合澄清真水溶液（HPβCD / SBEβCD，完全透明无沉淀）",
                en: "Cyclodextrin Inclusion Aqueous Solution (HPβCD / SBEβCD, Water-Clear)"
            ),
            subtitle: BilingualText(
                zhCN: "外观如纯净水般完全澄清透明、静置无任何沉淀（无长效储库！1–2.5 小时暴冲达峰）",
                en: "100% water-clear solution with zero sediment (FORMS NO DEPOT! Spikes in 1-2.5 h and clears in <36 h)"
            ),
            defaults: FormulationPresetDefaults(
                vehicle: .aqueousCyclodextrin
            ),
            cautionBanner: BilingualText(
                zhCN: "严重暴冲风险：环糊精包合水溶液不形成任何油滴或微晶储库！注射整周剂量（如 4–5 mg）将在 1–2.5 小时内引发破万 pg/mL 的类静脉推注峰值并在 24–36 小时跌回基线。若你的水剂静置分层或摇匀变白，请改选“微晶水混悬液”。",
                en: "CRITICAL SPIKE WARNING: Cyclodextrin solutions form ZERO depot! Injecting a weekly 4-5 mg dose causes a >10,000 pg/mL spike within hours and crashes in 24-36 h. If your vial shakes cloudy/white, select Microcrystalline Suspension instead."
            )
        ),

        // 2. Transdermal Gels, Creams & Metered Sprays
        FormulationPreset(
            id: "gel_comm_carbomer_006",
            category: .transdermal,
            supportedCompounds: [.e2, .t],
            defaultRoutes: [.transdermalGel],
            appearance: .clearAlcoholGel,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "商业标准 0.06% 水醇卡波姆凝胶（如爱斯妥 Oestrogel / EstroGel）",
                en: "Standard 0.06% Hydroalcoholic Carbomer Gel (Oestrogel / EstroGel)"
            ),
            subtitle: BilingualText(
                zhCN: "透明水醇凝胶（每泵 1.25 g 含 0.75 mg E2），建议单次涂抹面积 200–400 cm²",
                en: "Clear hydroalcoholic gel (0.75 mg E2 per 1.25 g actuation); optimal spread 200-400 cm²"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .hydroalcoholicCarbomer,
                gelConcentrationPct: 0.06,
                areaCm2: 300.0
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "gel_comm_pg_010",
            category: .transdermal,
            supportedCompounds: [.e2, .t],
            defaultRoutes: [.transdermalGel],
            appearance: .clearAlcoholGel,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "商业 0.1% 丙二醇促渗凝胶（如 Divigel / Sandrena / Estreva）",
                en: "0.1% Propylene Glycol Enhanced Gel (Divigel / Sandrena / Estreva)"
            ),
            subtitle: BilingualText(
                zhCN: "含丙二醇抗结晶共溶剂，推荐涂抹于约 200 cm²（约一个手掌至前臂面积）",
                en: "Contains propylene glycol co-solvent; recommended spread ~200 cm²"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .propyleneGlycolGel,
                gelConcentrationPct: 0.10,
                areaCm2: 200.0
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "gel_comp_high_conc_no_enhancer_060",
            category: .transdermal,
            supportedCompounds: [.e2, .t],
            defaultRoutes: [.transdermalGel],
            appearance: .clearAlcoholGel,
            riskTier: .highVariability,
            evidenceTier: .tierDMechanisticPrior,
            compoundEvidenceTiers: [.e2: .tierDMechanisticPrior, .t: .tierAHumanPk],
            title: BilingualText(
                zhCN: "自配高浓度纯醇卡波姆凝胶（0.5%–1.0%，无 IPM / 丙二醇助溶剂）",
                en: "Compounded High-Strength Pure Hydroalcoholic Gel (0.5%-1.0%, No Enhancer)"
            ),
            subtitle: BilingualText(
                zhCN: "免洗洗手液或纯乙醇+卡波姆基底，干后皮肤偶见微量白霜状药物微晶析出",
                en: "Hand-sanitizer / plain ethanol-carbomer base; prone to white microcrystal crusting as ethanol flashes off"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .hydroalcoholicCarbomer,
                gelConcentrationPct: 0.60,
                areaCm2: 120.0
            ),
            cautionBanner: BilingualText(
                zhCN: "闪蒸结晶折损：>0.2% 的高浓纯乙醇凝胶在涂抹后 90 秒内乙醇挥发，跨越临界过饱和度析出惰性微晶结壳，每毫克有效吸收度较商业 0.06% 凝胶下降 35%–58%。",
                en: "Flash-crystallization loss: >0.2% pure-alcohol gels nucleate an inert crystal crust on skin as ethanol evaporates in <90 s, losing 35%-58% per-mg bioavailability."
            )
        ),
        FormulationPreset(
            id: "gel_comp_ipm_enhanced_060",
            category: .transdermal,
            supportedCompounds: [.e2, .t],
            defaultRoutes: [.transdermalGel],
            appearance: .clearAlcoholGel,
            riskTier: .standard,
            evidenceTier: .tierCIndirectLiterature,
            compoundEvidenceTiers: [.e2: .tierCIndirectLiterature, .t: .tierBAnimalOrIvpt],
            title: BilingualText(
                zhCN: "自配高浓度 IPM / 促渗醇凝胶（0.5%–1.0%，含肉豆蔻酸异丙酯）",
                en: "Compounded High-Strength IPM-Enhanced Gel (0.5%-1.0% + Isopropyl Myristate)"
            ),
            subtitle: BilingualText(
                zhCN: "含 1%–5% 非挥发性 IPM 或丙二醇共溶剂，挥发后保留液态微膜防止结晶",
                en: "Contains non-volatile IPM/PG co-solvent preventing crystal collapse and fluidizing stratum corneum lipids"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .ipmEnhancedGel,
                gelConcentrationPct: 0.60,
                areaCm2: 150.0
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "cream_emulsion_compounded",
            category: .transdermal,
            supportedCompounds: [.e2, .t, .p4],
            defaultRoutes: [.transdermalGel],
            appearance: .opaqueWhiteCream,
            riskTier: .caution,
            evidenceTier: .tierBAnimalOrIvpt,
            title: BilingualText(
                zhCN: "药房调配水包油乳膏基质（VersaBase / Pentravan 白色乳霜）",
                en: "Compounded Oil-in-Water Cream Base (VersaBase / Pentravan)"
            ),
            subtitle: BilingualText(
                zhCN: "不透明白色护肤霜状质地，油滴分配缓释，达峰慢且峰值约为水醇凝胶的 1/7",
                en: "Opaque white cosmetic cream; slow partition from emulsion oil droplets with flatter, lower flux than alcohol gel"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .creamEmulsion,
                gelConcentrationPct: 0.25,
                areaCm2: 150.0
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "spray_octisalate_lenzetto",
            category: .transdermal,
            supportedCompounds: [.e2],
            defaultRoutes: [.transdermalGel],
            appearance: .meteredMistSpray,
            riskTier: .caution,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "定量水杨酸辛酯透皮喷雾（Lenzetto / Evamist，1.53 mg/喷）",
                en: "Metered Octisalate Transdermal Spray (Lenzetto / Evamist, 1.53 mg/spray)"
            ),
            subtitle: BilingualText(
                zhCN: "1.7% E2 + 8.5% 水杨酸辛酯定容喷雾，前臂内侧互不重叠喷涂（20 cm²/喷）",
                en: "1.7% E2 + 8.5% octisalate spray on inner forearm in non-overlapping 20 cm² zones"
            ),
            defaults: FormulationPresetDefaults(
                transdermalBase: .octisalateSpray,
                gelConcentrationPct: 1.70,
                areaCm2: 40.0
            ),
            cautionBanner: BilingualText(
                zhCN: "勿按凝胶毫克数直接换算：Lenzetto 说明书实测 1/2/3 喷（1.53/3.06/4.59 mg）稳态均值为 35.5/48.7/54.8 pg/mL，每毫克血药浓度仅约为丙二醇凝胶的 1/3。",
                en: "Do NOT equate mg-for-mg with gel: Lenzetto SmPC Day-14 Cavg is 35.5/48.7/54.8 pg/mL for 1/2/3 sprays (~0.36x per-mg exposure vs PG gel)."
            )
        ),

        // 3. Rectal & Vaginal / Mucosal Suppositories
        FormulationPreset(
            id: "supp_witepsol_rectal_lower",
            category: .suppository,
            supportedCompounds: [.e2, .p4],
            defaultRoutes: [.rectal, .vaginal],
            appearance: .waxyTorpedoPessary,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "半合成硬脂/可可脂成型栓（Witepsol / Cyclogest，下中段浅置）",
                en: "Molded Hard-Fat / Witepsol Suppository (Cyclogest Class, Lower-Middle Placement)"
            ),
            subtitle: BilingualText(
                zhCN: "乳白蜡质鱼雷形栓剂（34–36 °C 体温融化），置入直肠下中段（括约肌内 2–4 cm）绕过肝首过",
                en: "Waxy molded torpedo pessary melting at body temperature; lower/middle rectal placement bypasses liver"
            ),
            defaults: FormulationPresetDefaults(
                suppositoryBase: .hardFatWitepsol,
                rectalDepth: .lowerMiddle,
                mucosalLining: .nativeMucosa
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "supp_cocoa_butter_compounded",
            category: .suppository,
            supportedCompounds: [.e2, .p4],
            defaultRoutes: [.rectal, .vaginal],
            appearance: .waxyTorpedoPessary,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            title: BilingualText(
                zhCN: "自制/药房可可脂模具栓（Cocoa Butter，缓释脂膜分配）",
                en: "Compounded Cocoa Butter Suppository (Butyrum Cacao Molded)"
            ),
            subtitle: BilingualText(
                zhCN: "天然淡黄可可脂基底，融化快但亲脂截留明显，>100 mg P4 或 >0.5 mg E2 呈次线性饱和",
                en: "Natural cocoa-butter base; rapid melt with lipid-film partitioning and sub-linear mucosal saturation"
            ),
            defaults: FormulationPresetDefaults(
                suppositoryBase: .cocoaButter,
                rectalDepth: .lowerMiddle,
                mucosalLining: .nativeMucosa
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "supp_oil_softgel_punctured",
            category: .suppository,
            supportedCompounds: [.p4, .e2],
            defaultRoutes: [.rectal, .vaginal],
            appearance: .puncturedOilSoftgel,
            riskTier: .standard,
            evidenceTier: .tierAHumanPk,
            compoundEvidenceTiers: [.p4: .tierAHumanPk, .e2: .tierCIndirectLiterature],
            title: BilingualText(
                zhCN: "微粉化油悬软胶囊直肠/黏膜给药（如安琪坦 Utrogestan / Prometrium 润湿或刺破）",
                en: "Micronized Oil Softgel Capsule Used Rectally/Vaginally (Utrogestan / Prometrium)"
            ),
            subtitle: BilingualText(
                zhCN: "明胶外壳吸水软化破裂后释放花生油/葵花籽油微粉混悬液，避免口服 98% 首过灭活与嗜睡",
                en: "Gelatin shell ruptures to release oil-suspended micronized steroid, bypassing 98% oral first-pass metabolism"
            ),
            defaults: FormulationPresetDefaults(
                suppositoryBase: .oilSoftgelCapsule,
                rectalDepth: .lowerMiddle,
                mucosalLining: .nativeMucosa
            ),
            cautionBanner: nil
        ),
        FormulationPreset(
            id: "supp_peg_macrogol_hydrophilic",
            category: .suppository,
            supportedCompounds: [.e2, .p4],
            defaultRoutes: [.rectal, .vaginal],
            appearance: .translucentPegPessary,
            riskTier: .caution,
            evidenceTier: .tierCIndirectLiterature,
            title: BilingualText(
                zhCN: "水溶性聚乙二醇基质栓（PEG 1000/4000，无油脂截留快峰）",
                en: "Hydrophilic PEG / Macrogol Suppository (Rapid Aqueous Dissolution)"
            ),
            subtitle: BilingualText(
                zhCN: "半透明偏硬水溶栓，直接溶解于黏液层无油相分配延迟，达峰更快更高（2–2.5 h）",
                en: "Translucent firm water-soluble base dissolving directly in mucus; faster, sharper 2-2.5 h peak"
            ),
            defaults: FormulationPresetDefaults(
                suppositoryBase: .pegMacrogol,
                rectalDepth: .lowerMiddle,
                mucosalLining: .nativeMucosa
            ),
            cautionBanner: BilingualText(
                zhCN: "高渗 PEG 基质会向肠腔吸取水分刺激蠕动：若在置入后 1–2 小时内诱发排便排出，请在记录中填写实际留存小时数（retentionHours）以截断未吸收剂量。",
                en: "Hyperosmolar PEG bases draw water and may trigger early expulsion; set retentionHours if expelled within 1-3 hours."
            )
        ),
    ]

    private static let byId: [String: FormulationPreset] = Dictionary(
        uniqueKeysWithValues: all.map { ($0.id, $0) }
    )

    public static func preset(id: String) -> FormulationPreset? {
        byId[id]
    }

    public static func resolveEvidenceTier(id: String, compound: CompoundId? = nil) -> EvidenceTier? {
        byId[id]?.evidenceTier(for: compound)
    }

    public static func list(
        category: FormulationCategory? = nil,
        compound: CompoundId? = nil,
        route: AdministrationRoute? = nil
    ) -> [FormulationPreset] {
        all.filter { p in
            if let category, p.category != category { return false }
            if let compound, !p.supportedCompounds.contains(compound) { return false }
            if let route, !p.defaultRoutes.contains(route) { return false }
            return true
        }
    }

    /// Non-destructively merges a preset's biopharmaceutic defaults onto `event`, preserving explicit user overrides.
    public static func apply(_ presetId: String, to event: DoseEvent) -> DoseEvent? {
        guard let p = byId[presetId] else { return nil }
        let d = p.defaults
        var copy = event
        copy.vehicle = copy.vehicle ?? d.vehicle
        copy.concentrationMgMl = copy.concentrationMgMl ?? d.concentrationMgMl
        copy.benzylAlcoholFraction = copy.benzylAlcoholFraction ?? d.benzylAlcoholFraction
        copy.benzylBenzoateFraction = copy.benzylBenzoateFraction ?? d.benzylBenzoateFraction
        copy.crystalParticleUm = copy.crystalParticleUm ?? d.crystalParticleUm
        copy.transdermalBase = copy.transdermalBase ?? d.transdermalBase
        copy.gelConcentrationPct = copy.gelConcentrationPct ?? d.gelConcentrationPct
        copy.areaCm2 = copy.areaCm2 ?? d.areaCm2
        copy.suppositoryBase = copy.suppositoryBase ?? d.suppositoryBase
        copy.rectalDepth = copy.rectalDepth ?? d.rectalDepth
        copy.mucosalLining = copy.mucosalLining ?? d.mucosalLining
        return copy
    }

    /// Evaluates 9 pre-submit bilingual (`zh-CN` / `en`) biopharmaceutic safety guardrails on `event`.
    public static func inspectGuardrails(for event: DoseEvent) -> [DoseGuardrailDiagnostic] {
        var out: [DoseGuardrailDiagnostic] = []
        let isInj = event.route == .injectionIM || event.route == .injectionSC

        if isInj && event.vehicle == .aqueousCyclodextrin {
            let doseStr = String(format: "%.2g", event.doseMg)
            out.append(DoseGuardrailDiagnostic(
                code: .cyclodextrinNoDepotSpike,
                severity: .highRisk,
                title: BilingualText(
                    zhCN: "环糊精水剂无长效储库（防误选核对）",
                    en: "Cyclodextrin Aqueous Solution Forms No Depot (Verify Appearance)"
                ),
                message: BilingualText(
                    zhCN: "当前选择了完全透明的环糊精包合水溶液（\(doseStr) mg）：药物将在 1–2.5 小时内类静脉暴冲达峰并在 24–36 小时排空。若药液静置有白色沉淀、摇匀呈牛奶状悬浊，请切换为“微晶水混悬液”。",
                    en: "Water-clear cyclodextrin solution (\(doseStr) mg) releases in an IV-like 1-2.5 h spike and washes out in 24-36 h. If your vial shakes cloudy/milky white, switch to Microcrystalline Suspension."
                ),
                suggestedPresetId: "inj_aq_microcrystal_commercial"
            ))
        }

        if isInj && event.compound == .een && (event.vehicle == .aqueousMicrocrystal || event.vehicle == .aqueousMicellarEmulsion) {
            out.append(DoseGuardrailDiagnostic(
                code: .eenAqueousLowMeltingPoint,
                severity: .highRisk,
                title: BilingualText(
                    zhCN: "庚酸雌二醇（EEn）水基混悬/胶束高变异性提示",
                    en: "High Variability on Aqueous Estradiol Enanthate (EEn)"
                ),
                message: BilingualText(
                    zhCN: "EEn 晶体熔点仅 94–96 °C，无商业人体水悬针剂临床基准，吸收速度高度依赖重结晶粒径（15–80 μm）与吐温表面活性剂比例，峰值波动远大于油剂，建议在给药后第 2 天与周期末双点验血校准。",
                    en: "EEn has a low crystal melting point (94-96 C) and zero commercial human aqueous suspension trials; release varies strongly with particle size (15-80 μm) and surfactant burst. Calibrate with both Day-2 peak and trough labs."
                ),
                suggestedPresetId: nil
            ))
        }

        if isInj && event.compound == .eb && event.vehicle == .aqueousMicrocrystal {
            out.append(DoseGuardrailDiagnostic(
                code: .ebAqueousLongLatticeTail,
                severity: .caution,
                title: BilingualText(
                    zhCN: "苯甲酸雌二醇（EB）微晶水悬比油剂慢 3–4 倍",
                    en: "Aqueous Microcrystalline EB Outlasts EB Oil by 3-4x"
                ),
                message: BilingualText(
                    zhCN: "EB 晶体熔点高达 195 °C（Agofollin Depot 机制），微晶水悬作用长达 16–21 天，若按油剂每 3–4 天高频注射会导致显著蓄积。",
                    en: "With a 195 C crystal melting point (Agofollin Depot), microcrystalline aqueous EB lasts 16-21 days; dosing every 3-4 days like EB oil will cause substantial accumulation."
                ),
                suggestedPresetId: nil
            ))
        }

        if isInj, let conc = event.concentrationMgMl, conc >= 35.0 {
            let volStr = String(format: "%.3f", event.doseMg / conc)
            let concStr = String(format: "%.0f", conc)
            out.append(DoseGuardrailDiagnostic(
                code: .highConcOilMicroVolume,
                severity: .caution,
                title: BilingualText(
                    zhCN: "高浓度微体积注射（\(concStr) mg/mL → \(volStr) mL）",
                    en: "High-Concentration Micro-Volume Depot (\(concStr) mg/mL -> \(volStr) mL)"
                ),
                message: BilingualText(
                    zhCN: "注射体积仅 \(volStr) mL：储库比表面积增大加速早期吸收，且普通留置死腔（~0.05–0.07 mL）针头易造成显著剂量误差，建议使用低死腔一体式注射器刻度核对。",
                    en: "Depot volume is only \(volStr) mL: higher surface-to-volume ratio accelerates early release, and standard hub dead space (~0.05-0.07 mL) can skew delivered dose unless low-dead-space syringes are used."
                ),
                suggestedPresetId: nil
            ))
        }

        if event.route == .transdermalGel,
           let pct = event.gelConcentrationPct,
           pct > 0.20,
           (event.transdermalBase == nil || event.transdermalBase == .hydroalcoholicCarbomer) {
            let pctStr = String(format: "%.2g", pct)
            out.append(DoseGuardrailDiagnostic(
                code: .highConcGelCrystalCrust,
                severity: .caution,
                title: BilingualText(
                    zhCN: "高浓度无促渗纯醇凝胶存在闪蒸结晶折损",
                    en: "Flash-Evaporation Crystallization Loss on Unenhanced High-% Gel"
                ),
                message: BilingualText(
                    zhCN: "当前浓度 \(pctStr)% 超过纯水醇卡波姆抗结晶上限（~0.15%），乙醇挥发后易在皮肤表面析出惰性白霜微晶。若配方含肉豆蔻酸异丙酯（IPM）或丙二醇，请将基质切换为对应促渗类型以获得准确曲线。",
                    en: "At \(pctStr)%, plain hydroalcoholic carbomer gels nucleate an inert crystal crust on skin as ethanol evaporates. If your gel contains IPM or PG, select the matching enhanced base."
                ),
                suggestedPresetId: "gel_comp_ipm_enhanced_060"
            ))
        }

        if event.route == .transdermalGel,
           let area = event.areaCm2,
           area > 0.0,
           (event.doseMg / area) > 0.025,
           event.transdermalBase != .octisalateSpray {
            let densStr = String(format: "%.3f", event.doseMg / area)
            out.append(DoseGuardrailDiagnostic(
                code: .gelExcessiveSurfaceDensity,
                severity: .info,
                title: BilingualText(
                    zhCN: "涂抹面积过小触发角质层储库饱和",
                    en: "Small Spread Area Triggers Stratum Corneum Saturation"
                ),
                message: BilingualText(
                    zhCN: "当前面密度（\(densStr) mg/cm²）远高于 Järvinen 1997 最优透皮面密度（~0.005 mg/cm²），适当扩大涂抹面积可提升单位剂量生物利用度。",
                    en: "Surface density (\(densStr) mg/cm²) exceeds optimal ~0.005 mg/cm² (Järvinen 1997); spreading slightly wider improves per-mg absorption."
                ),
                suggestedPresetId: nil
            ))
        }

        if event.route == .transdermalGel && event.transdermalBase == .octisalateSpray {
            out.append(DoseGuardrailDiagnostic(
                code: .sprayLowerPerMgExposure,
                severity: .info,
                title: BilingualText(
                    zhCN: "水杨酸辛酯喷雾每毫克血药低于传统凝胶",
                    en: "Octisalate Spray Yields ~0.36x Per-mg Exposure vs Gel"
                ),
                message: BilingualText(
                    zhCN: "已启用 Lenzetto 喷雾动力学（每喷 1.53 mg 对应约 11.6 pg/mL/mg 稳态均值，且喷后 1 小时涂防晒霜会降低约 10% 吸收）。",
                    en: "Using Lenzetto spray kinetics (~11.6 pg/mL/mg Cavg at 1.53 mg/spray; sunscreen 1 h post-spray reduces absorption by ~10%)."
                ),
                suggestedPresetId: nil
            ))
        }

        if event.route == .rectal && event.rectalDepth == .upperPortal {
            out.append(DoseGuardrailDiagnostic(
                code: .rectalUpperPortalFirstPass,
                severity: .caution,
                title: BilingualText(
                    zhCN: "直肠上段过深置入触发门静脉首过灭活",
                    en: "Deep Upper-Rectal Placement Drains to Hepatic Portal Vein"
                ),
                message: BilingualText(
                    zhCN: "直肠上静脉汇入肠系膜下静脉进入肝脏，系统雌二醇/黄体酮峰值较下中段（括约肌内 2–4 cm 下腔静脉直通）下降超 50%，并显著升高雌酮（E1）或四氢孕酮嗜睡代谢物。",
                    en: "Superior rectal veins drain into the portal system, cutting systemic E2/P4 by >50% vs lower/middle (2-4 cm) placement and elevating estrone (E1) or sedative allopregnanolone."
                ),
                suggestedPresetId: nil
            ))
        }

        if (event.route == .rectal || event.route == .vaginal) &&
           ((event.compound == .e2 && event.doseMg > 1.0) || (event.compound == .p4 && event.doseMg > 200.0)) {
            out.append(DoseGuardrailDiagnostic(
                code: .suppositoryMucosalSaturation,
                severity: .info,
                title: BilingualText(
                    zhCN: "单次高剂量栓剂存在黏膜溶出饱和效应",
                    en: "Sub-Linear Mucosal Saturation at High Single Suppository Dose"
                ),
                message: BilingualText(
                    zhCN: "受限于 1–3 mL 局部黏液液体积与油-水界面面积，大剂量单粒栓剂呈次线性吸收（如可可脂黄体酮 200 mg 较 100 mg AUC 仅增至 1.38 倍，分次 q12h 给药利用率更高）。",
                    en: "Limited mucosal fluid (1-3 mL) causes sub-linear saturation at high single doses (200 mg vs 100 mg P4 yields ~1.38x AUC; split q12h dosing achieves higher systemic exposure)."
                ),
                suggestedPresetId: nil
            ))
        }

        return out
    }
}

public extension DoseEvent {
    func applyingPreset(_ presetId: String) -> DoseEvent {
        FormulationPresets.apply(presetId, to: self) ?? self
    }

    func guardrailDiagnostics() -> [DoseGuardrailDiagnostic] {
        FormulationPresets.inspectGuardrails(for: self)
    }
}
