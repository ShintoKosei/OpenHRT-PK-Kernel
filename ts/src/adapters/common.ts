import {
  activeMassFactor,
  type AdministrationRoute,
  type AssayPlatform,
  type CompoundId,
  type DepotVehicle,
  type DoseEvent,
  type InjectionSite,
  type LabObservation,
  type MucosalLiningType,
  type PatientProfile,
  type RectalPlacementDepth,
  type SkinApplicationSite,
  type SuppositoryBase,
  type TopicalCoApplication,
  type TransdermalVehicleBase,
} from '../openhrt_pk_kernel.js';

export type EcosystemFormat = 'oyama' | 'kira' | 'featherline' | 'hrt_recorder';

export interface ImportedDataset {
  readonly sourceFormat: EcosystemFormat;
  readonly events: readonly DoseEvent[];
  readonly labs: readonly LabObservation[];
  readonly profile?: Partial<PatientProfile>;
  readonly warnings: readonly string[];
}

export interface CompoundedFormulationHints {
  readonly routeOverride?: AdministrationRoute;
  readonly vehicle?: DepotVehicle;
  readonly concentrationMgMl?: number;
  readonly injectionVolumeMl?: number;
  readonly benzylAlcoholFraction?: number;
  readonly benzylBenzoateFraction?: number;
  readonly crystalParticleUm?: number;
  readonly transdermalBase?: TransdermalVehicleBase;
  readonly gelConcentrationPct?: number;
  readonly suppositoryBase?: SuppositoryBase;
  readonly rectalDepth?: RectalPlacementDepth;
  readonly retentionHours?: number;
  readonly mucosalLining?: MucosalLiningType;
  readonly ambiguousBareAqueous?: boolean;
}

export function normalizeEstradiolToPgMl(value: number, unit = 'pg/mL'): number {
  switch (unit.trim().toLowerCase()) {
    case 'pmol/l':
    case 'pmol':
      return value * (272.38 / 1000.0);
    case 'pg/ml':
    case 'ng/l':
    case '':
      return value;
    default:
      return value;
  }
}

export function normalizeTestosteroneToNgDl(value: number, unit = 'ng/dL'): number {
  switch (unit.trim().toLowerCase()) {
    case 'nmol/l':
    case 'nmol':
      return value * 28.842;
    case 'ng/ml':
      return value * 100.0;
    case 'ng/dl':
    case '':
      return value;
    default:
      return value;
  }
}

export function activeEquivalentToRawEsterMg(activeMg: number, compound: CompoundId): number {
  return activeMg / activeMassFactor(compound);
}

export function rawEsterToActiveEquivalentMg(rawMg: number, compound: CompoundId): number {
  return rawMg * activeMassFactor(compound);
}

export function parseCompound(raw: string | undefined): CompoundId | null {
  switch ((raw ?? '').trim()) {
    case 'E2':
    case 'e2':
    case 'estradiol':
    case '雌二醇':
      return 'E2';
    case 'EB':
    case 'eb':
    case 'estradiol_benzoate':
    case '苯甲酸雌二醇':
      return 'EB';
    case 'EV':
    case 'ev':
    case 'estradiol_valerate':
    case '戊酸雌二醇':
      return 'EV';
    case 'EC':
    case 'ec':
    case 'estradiol_cypionate':
    case '环戊丙酸雌二醇':
      return 'EC';
    case 'EEn':
    case 'een':
    case 'EEN':
    case 'estradiol_enanthate':
    case '庚酸雌二醇':
      return 'EEn';
    case 'EU':
    case 'eu':
    case 'estradiol_undecylate':
    case '十一酸雌二醇':
      return 'EU';
    case 'T':
    case 't':
    case 'testosterone':
    case '睾酮':
      return 'T';
    case 'TC':
    case 'tc':
      return 'TC';
    case 'TE':
    case 'te':
      return 'TE';
    case 'TU':
    case 'tu':
      return 'TU';
    case 'CPA':
    case 'cpa':
    case '色普龙':
    case '醋酸环丙孕酮':
      return 'CPA';
    case 'BICA':
    case 'bica':
    case 'bicalutamide':
    case '比卡鲁胺':
      return 'BICA';
    case 'SPIRO':
    case 'spiro':
    case 'spironolactone':
    case '螺内酯':
      return 'SPIRO';
    case 'P4':
    case 'p4':
    case 'progesterone':
    case '黄体酮':
    case '孕酮':
      return 'P4';
    case 'FIN':
    case 'fin':
    case 'finasteride':
    case '非那雄胺':
      return 'FIN';
    case 'DUT':
    case 'dut':
    case 'dutasteride':
    case '度他雄胺':
      return 'DUT';
    case 'LEUP':
    case 'leup':
    case 'leuprorelin':
    case '亮丙瑞林':
      return 'LEUP';
    case 'TRIP':
    case 'trip':
    case 'triptorelin':
    case '曲普瑞林':
      return 'TRIP';
    default:
      return null;
  }
}

export function parseRoute(raw: string | undefined): AdministrationRoute {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'injection':
    case 'injection_im':
    case 'im':
    case '肌注':
    case '肌肉注射':
      return 'injection_im';
    case 'injection_sc':
    case 'subq':
    case 'sc':
    case '皮下':
    case '皮下注射':
      return 'injection_sc';
    case 'oral':
    case '口服':
      return 'oral';
    case 'sublingual':
    case 'sl':
    case '舌下':
      return 'sublingual';
    case 'buccal':
    case '颊含':
      return 'buccal';
    case 'gel':
    case 'cream':
    case 'spray':
    case 'transdermal':
    case 'transdermal_gel':
    case '凝胶':
    case '乳膏':
    case '喷雾':
      return 'transdermal_gel';
    case 'patch':
    case 'patchapply':
    case 'transdermal_patch':
    case '贴片':
      return 'transdermal_patch';
    case 'patchremove':
    case 'patch_remove':
    case '移除贴片':
      return 'patch_remove';
    case 'pellet':
    case 'subcutaneous_pellet':
    case '皮下埋植':
      return 'subcutaneous_pellet';
    case 'rectal':
    case 'suppository':
    case '直肠':
    case '栓剂':
    case '塞药':
      return 'rectal';
    case 'vaginal':
    case 'pessary':
    case '阴道':
      return 'vaginal';
    case 'nasal':
    case '鼻喷':
      return 'nasal';
    default:
      return 'oral';
  }
}

export function parseVehicle(raw: string | undefined): DepotVehicle | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'sesame_oil':
    case 'sesame':
    case '芝麻油':
      return 'sesame_oil';
    case 'cottonseed_oil':
    case 'cottonseed':
    case '棉籽油':
      return 'cottonseed_oil';
    case 'castor_oil':
    case 'castor':
    case '蓖麻油':
      return 'castor_oil';
    case 'peanut_sunflower_oil':
    case 'peanut':
    case 'sunflower':
    case 'arachis':
    case '花生油':
    case '葵花籽油':
      return 'peanut_sunflower_oil';
    case 'grapeseed_oil':
    case 'grapeseed':
    case 'gso':
    case '葡萄籽油':
      return 'grapeseed_oil';
    case 'olive_oil':
    case 'olive':
    case '橄榄油':
      return 'olive_oil';
    case 'mct_oil':
    case 'mct':
    case 'miglyol':
    case 'viscoleo':
    case '中链甘油三酯':
      return 'mct_oil';
    case 'ethyl_oleate':
    case 'eo':
    case '油酸乙酯':
      return 'ethyl_oleate';
    case 'aqueous_microcrystal':
    case 'aqueous':
    case 'suspension':
    case 'microcrystal':
    case '微晶':
    case '微晶水混悬':
    case '水混悬液':
      return 'aqueous_microcrystal';
    case 'aqueous_cyclodextrin':
    case 'cyclodextrin':
    case 'hpbcd':
    case 'hpβcd':
    case 'hp-beta-cd':
    case 'sbebcd':
    case '环糊精':
      return 'aqueous_cyclodextrin';
    case 'aqueous_micellar_emulsion':
    case 'micellar':
    case 'tween80':
    case 'tween-80':
    case 'polysorbate':
    case '吐温80':
    case '胶束水剂':
      return 'aqueous_micellar_emulsion';
    default:
      return undefined;
  }
}

export function parseTransdermalBase(raw: string | undefined): TransdermalVehicleBase | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'hydroalcoholic_carbomer':
    case 'carbomer':
    case 'oestrogel':
    case 'estrogel':
      return 'hydroalcoholic_carbomer';
    case 'propylene_glycol_gel':
    case 'pg_gel':
    case 'divigel':
    case 'sandrena':
    case 'estreva':
      return 'propylene_glycol_gel';
    case 'ipm_enhanced_gel':
    case 'ipm':
    case 'isopropyl_myristate':
      return 'ipm_enhanced_gel';
    case 'terpene_oleic_gel':
    case 'terpene':
    case 'limonene':
    case 'oleic':
      return 'terpene_oleic_gel';
    case 'transcutol_gel':
    case 'transcutol':
    case 'degee':
      return 'transcutol_gel';
    case 'cream_emulsion':
    case 'cream':
    case 'versabase':
    case 'pentravan':
      return 'cream_emulsion';
    case 'octisalate_spray':
    case 'spray':
    case 'lenzetto':
    case 'evamist':
      return 'octisalate_spray';
    default:
      return undefined;
  }
}

export function parseSuppositoryBase(raw: string | undefined): SuppositoryBase | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'hard_fat_witepsol':
    case 'witepsol':
    case 'hard_fat':
    case 'cyclogest':
      return 'hard_fat_witepsol';
    case 'cocoa_butter':
    case 'butyrum_cacao':
    case '可可脂':
      return 'cocoa_butter';
    case 'emulsifying_fat':
    case 'massa_estarinum':
      return 'emulsifying_fat';
    case 'oil_softgel_capsule':
    case 'softgel':
    case 'utrogestan':
    case 'prometrium':
      return 'oil_softgel_capsule';
    case 'peg_macrogol':
    case 'peg':
    case 'macrogol':
      return 'peg_macrogol';
    default:
      return undefined;
  }
}

export function parseRectalDepth(raw: string | undefined): RectalPlacementDepth | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'lower_middle':
    case 'lower':
    case 'middle':
    case 'shallow':
      return 'lower_middle';
    case 'upper_portal':
    case 'upper':
    case 'deep':
    case 'portal':
      return 'upper_portal';
    default:
      return undefined;
  }
}

export function parseMucosalLining(raw: string | undefined): MucosalLiningType | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'native_mucosa':
    case 'mucosa':
      return 'native_mucosa';
    case 'keratinized_lining':
    case 'keratinized':
    case 'skin_lined':
      return 'keratinized_lining';
    case 'colonic_lining':
    case 'colonic':
      return 'colonic_lining';
    default:
      return undefined;
  }
}

export function parseInjectionSite(raw: string | undefined): InjectionSite | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'gluteal':
    case '臀部':
    case '臀大肌':
      return 'gluteal';
    case 'vastus_lateralis':
    case 'thigh':
    case '大腿':
    case '股外侧肌':
      return 'vastus_lateralis';
    case 'deltoid':
    case '三角肌':
      return 'deltoid';
    case 'abdominal_sc':
    case 'abdomen':
    case '腹部':
      return 'abdominal_sc';
    default:
      return undefined;
  }
}

export function parseSkinSite(raw: string | undefined): SkinApplicationSite | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'forearm':
    case 'arm':
    case '前臂':
      return 'forearm';
    case 'abdomen':
    case '腹部':
      return 'abdomen';
    case 'thigh':
    case '大腿':
      return 'thigh';
    case 'axilla':
    case '腋下':
      return 'axilla';
    case 'scrotal_genital':
    case 'scrotal':
      return 'scrotal_genital';
    default:
      return undefined;
  }
}

export function parseCoApplication(raw: string | undefined): TopicalCoApplication | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'chemical_sunscreen':
    case 'sunscreen':
      return 'chemical_sunscreen';
    case 'occlusive_moisturizer':
    case 'moisturizer':
      return 'occlusive_moisturizer';
    case 'none':
      return 'none';
    default:
      return undefined;
  }
}

export function parseAssay(raw: string | undefined): AssayPlatform {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'lc_ms_ms':
    case 'lcms':
    case 'lc-ms/ms':
      return 'lc_ms_ms';
    case 'roche_elecsys_iii':
      return 'roche_elecsys_iii';
    case 'beckman_access_sensitive':
      return 'beckman_access_sensitive';
    case 'beckman_access_legacy':
      return 'beckman_access_legacy';
    default:
      return 'unknown_immunoassay';
  }
}

export function normalizeFractionOrPercent(val: number | undefined): number | undefined {
  if (val === undefined || !Number.isFinite(val) || val < 0) return undefined;
  return val > 1.0 ? Math.min(1.0, val / 100.0) : val;
}

/**
 * Deterministically extracts compounded biopharmaceutic parameters from free-text
 * note / memo / formulation / customName strings exported by legacy trackers.
 * Explicit JSON fields ALWAYS take precedence over inferred note hints.
 */
export function parseCompoundedHintsFromText(
  rawText: string | undefined,
  currentRoute: AdministrationRoute,
): CompoundedFormulationHints {
  const text = (rawText ?? '').trim();
  if (!text) return {};

  let routeOverride: AdministrationRoute | undefined;
  if (currentRoute === 'oral') {
    if (/(?:直肠|栓剂|塞药|\brectal\b|\bsuppository\b)/i.test(text)) {
      routeOverride = 'rectal';
    } else if (/(?:阴道|\bvaginal\b|\bpessary\b)/i.test(text)) {
      routeOverride = 'vaginal';
    }
  }
  const effectiveRoute = routeOverride ?? currentRoute;
  const isInj = effectiveRoute === 'injection_im' || effectiveRoute === 'injection_sc';
  const isTd = effectiveRoute === 'transdermal_gel';
  const isSupp = effectiveRoute === 'rectal' || effectiveRoute === 'vaginal';

  let vehicle: DepotVehicle | undefined;
  let ambiguousBareAqueous = false;
  let concentrationMgMl: number | undefined;
  let injectionVolumeMl: number | undefined;
  let benzylAlcoholFraction: number | undefined;
  let benzylBenzoateFraction: number | undefined;
  let crystalParticleUm: number | undefined;

  if (isInj) {
    if (/(?:hp[βb-]?cd|sbe[βb-]?cd|cyclodextrin|环糊精|包合|prolutex|lubion)/i.test(text)) {
      vehicle = 'aqueous_cyclodextrin';
    } else if (/(?:tween[\s-]*80|polysorbate|吐温|胶束|micellar)/i.test(text)) {
      vehicle = 'aqueous_micellar_emulsion';
    } else if (/(?:microcrystal|微晶|水混悬|水悬|suspension|cyclofem|agofollin|aquadiol)/i.test(text)) {
      vehicle = 'aqueous_microcrystal';
    } else if (/(?:水剂|水针|\baqueous\b|water[- ]based)/i.test(text)) {
      vehicle = 'aqueous_microcrystal';
      ambiguousBareAqueous = true;
    } else if (/(?:ethyl\s*oleate|\beo\b|油酸乙酯)/i.test(text)) {
      vehicle = 'ethyl_oleate';
    } else if (/(?:\bmct\b|miglyol|viscoleo|中链)/i.test(text)) {
      vehicle = 'mct_oil';
    } else if (/(?:castor|蓖麻油|progynon)/i.test(text)) {
      vehicle = 'castor_oil';
    } else if (/(?:grapeseed|\bgso\b|葡萄籽油)/i.test(text)) {
      vehicle = 'grapeseed_oil';
    } else if (/(?:olive|橄榄油)/i.test(text)) {
      vehicle = 'olive_oil';
    } else if (/(?:cottonseed|棉籽油)/i.test(text)) {
      vehicle = 'cottonseed_oil';
    } else if (/(?:peanut|sunflower|arachis|花生油|葵花籽油)/i.test(text)) {
      vehicle = 'peanut_sunflower_oil';
    } else if (/(?:sesame|芝麻油)/i.test(text)) {
      vehicle = 'sesame_oil';
    }

    const concMatch = text.match(/(\d+(?:\.\d+)?)\s*mg\s*\/\s*m[lL]\b/i);
    if (concMatch) {
      const c = Number(concMatch[1]);
      if (c >= 1.0 && c <= 350.0) concentrationMgMl = c;
    }

    const volMatch = text.match(/(?:^|[^/a-zA-Z])(\d+(?:\.\d+)?)\s*m[lL]\b/);
    if (volMatch) {
      const v = Number(volMatch[1]);
      if (v >= 0.02 && v <= 5.0) injectionVolumeMl = v;
    }

    const bbPre = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:BB\b|苯甲酸苄酯|benzyl\s*benzoate)/i);
    const bbPost = text.match(/(?:\bBB|苯甲酸苄酯|benzyl\s*benzoate)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i);
    const bbRaw = bbPre?.[1] ?? bbPost?.[1];
    if (bbRaw !== undefined) {
      const pct = Number(bbRaw);
      if (pct >= 0 && pct <= 60) benzylBenzoateFraction = pct / 100.0;
    }

    const baPre = text.match(/(\d+(?:\.\d+)?)\s*%\s*(?:BA\b|苯甲醇|benzyl\s*alcohol)/i);
    const baPost = text.match(/(?:\bBA|苯甲醇|benzyl\s*alcohol)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*%/i);
    const baRaw = baPre?.[1] ?? baPost?.[1];
    if (baRaw !== undefined) {
      const pct = Number(baRaw);
      if (pct >= 0 && pct <= 25) benzylAlcoholFraction = pct / 100.0;
    }

    const umMatch = text.match(/(?:d50\s*[:=]?\s*)?(\d+(?:\.\d+)?)\s*(?:um|μm|µm|微米)\b/i);
    if (umMatch) {
      const d = Number(umMatch[1]);
      if (d >= 3.0 && d <= 250.0) crystalParticleUm = d;
    }
  }

  let transdermalBase: TransdermalVehicleBase | undefined;
  let gelConcentrationPct: number | undefined;
  if (isTd) {
    if (/(?:lenzetto|evamist|octisalate|水杨酸辛酯|喷雾|\bspray\b)/i.test(text)) {
      transdermalBase = 'octisalate_spray';
    } else if (/(?:versabase|pentravan|乳膏|面霜|\bcream\b)/i.test(text)) {
      transdermalBase = 'cream_emulsion';
    } else if (/(?:\bipm\b|isopropyl\s*myristate|肉豆蔻酸异丙酯)/i.test(text)) {
      transdermalBase = 'ipm_enhanced_gel';
    } else if (/(?:limonene|cineole|niaouli|terpene|oleic|柠檬烯|桉叶|绿花白千层|油酸|萜)/i.test(text)) {
      transdermalBase = 'terpene_oleic_gel';
    } else if (/(?:transcutol|\bdegee\b|二乙二醇单乙醚)/i.test(text)) {
      transdermalBase = 'transcutol_gel';
    } else if (/(?:divigel|sandrena|estreva|propylene\s*glycol|丙二醇)/i.test(text)) {
      transdermalBase = 'propylene_glycol_gel';
    } else if (/(?:oestrogel|estrogel|爱斯妥|卡波姆|carbomer)/i.test(text)) {
      transdermalBase = 'hydroalcoholic_carbomer';
    }

    // Match drug strength (0.05% .. 2.5%) when NOT immediately followed by enhancer labels (IPM/PG/EtOH)
    const pctRegex = /(?:^|[\s(（@])(0\.\d+|[12](?:\.\d+)?)\s*%(?!\s*(?:ipm|pg|etoh|乙醇|酒精|丙二醇))/gi;
    const pctMatch = pctRegex.exec(text);
    if (pctMatch?.[1]) {
      const p = Number(pctMatch[1]);
      if (p >= 0.02 && p <= 2.5) gelConcentrationPct = p;
    }
  }

  let suppositoryBase: SuppositoryBase | undefined;
  let rectalDepth: RectalPlacementDepth | undefined;
  let retentionHours: number | undefined;
  let mucosalLining: MucosalLiningType | undefined;

  if (isSupp) {
    if (/(?:\bpeg\b|macrogol|聚乙二醇|水溶基质)/i.test(text)) {
      suppositoryBase = 'peg_macrogol';
    } else if (/(?:cocoa\s*butter|butyrum\s*cacao|可可脂)/i.test(text)) {
      suppositoryBase = 'cocoa_butter';
    } else if (/(?:massa\s*estarinum|emulsifying\s*fat|乳化脂肪)/i.test(text)) {
      suppositoryBase = 'emulsifying_fat';
    } else if (/(?:softgel|utrogestan|prometrium|安琪坦|软胶囊|刺破)/i.test(text)) {
      suppositoryBase = 'oil_softgel_capsule';
    } else if (/(?:witepsol|hard\s*fat|cyclogest|半合成硬脂|硬脂)/i.test(text)) {
      suppositoryBase = 'hard_fat_witepsol';
    }

    if (/(?:upper[\s_-]*rect|upper[\s_-]*portal|\bportal\b|上段|深塞|过深|门脉)/i.test(text)) {
      rectalDepth = 'upper_portal';
    } else if (/(?:lower[\s_-]*middle|下段|中段|浅塞|浅置)/i.test(text)) {
      rectalDepth = 'lower_middle';
    }

    if (/(?:keratinized|skin[- ]lined|皮瓣|角质化)/i.test(text)) {
      mucosalLining = 'keratinized_lining';
    } else if (/(?:colonic|结肠)/i.test(text)) {
      mucosalLining = 'colonic_lining';
    }

    const retMatch = text.match(
      /(?:retained|retention|expelled\s*after|留存|保留|提前排出)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|小时)/i,
    );
    if (retMatch?.[1]) {
      const r = Number(retMatch[1]);
      if (r > 0 && r <= 48) retentionHours = r;
    }
  }

  return {
    routeOverride,
    vehicle,
    concentrationMgMl,
    injectionVolumeMl,
    benzylAlcoholFraction,
    benzylBenzoateFraction,
    crystalParticleUm,
    transdermalBase,
    gelConcentrationPct,
    suppositoryBase,
    rectalDepth,
    retentionHours,
    mucosalLining,
    ambiguousBareAqueous,
  };
}
