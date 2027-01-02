import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import { applyFormulationPreset, getFormulationPreset } from '../presets/index.js';
import {
  normalizeEstradiolToPgMl,
  normalizeFractionOrPercent,
  parseAssay,
  parseCoApplication,
  parseCompoundedHintsFromText,
  parseCompound,
  parseInjectionSite,
  parseMucosalLining,
  parseRectalDepth,
  parseRoute,
  parseSkinSite,
  parseSuppositoryBase,
  parseTransdermalBase,
  parseVehicle,
  type ImportedDataset,
} from './common.js';

export interface KiraPayload {
  weight?: number;
  profile?: { bodyWeightKg?: number };
  events?: Array<{
    id?: string;
    timeH?: number;
    timeHours?: number;
    route?: string;
    ester?: string;
    compound?: string;
    doseMG?: number;
    doseMg?: number;
    vehicle?: string;
    isAqueous?: boolean;
    injectionSite?: string;
    concentrationMgMl?: number;
    injectionVolumeMl?: number;
    benzylAlcoholFraction?: number;
    benzylBenzoateFraction?: number;
    crystalParticleUm?: number;
    withFood?: boolean;
    washAfterHours?: number;
    coApplication?: string;
    releaseRateUGPerDay?: number;
    transdermalBase?: string;
    gelConcentrationPct?: number;
    suppositoryBase?: string;
    rectalDepth?: string;
    retentionHours?: number;
    mucosalLining?: string;
    presetId?: string;
    note?: string;
    notes?: string;
    memo?: string;
    formulation?: string;
    gelModel?: {
      areaCm2?: number;
      skinSite?: string;
      gelSite?: string;
      washAfterHours?: number;
      transdermalBase?: string;
      gelConcentrationPct?: number;
    };
    suppositoryModel?: {
      suppositoryBase?: string;
      rectalDepth?: string;
      retentionHours?: number;
      mucosalLining?: string;
    };
    extras?: {
      releaseRateUGPerDay?: number;
      areaCm2?: number;
      isAqueous?: boolean;
      concentrationMgMl?: number;
      crystalParticleUm?: number;
      benzylAlcoholPct?: number;
      benzylBenzoatePct?: number;
      presetId?: string;
      note?: string;
    };
  }>;
  labResults?: Array<{
    id?: string;
    timeH?: number;
    timeHours?: number;
    concValue?: number;
    value?: number;
    unit?: string;
    assay?: string;
    drawTimeUncertaintyHours?: number;
    biotinWithin48h?: boolean;
  }>;
}

export function importKiraJson(payload: string | KiraPayload): ImportedDataset {
  const root: KiraPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const warnings: string[] = [];
  const events: DoseEvent[] = [];

  (root.events ?? []).forEach((item, i) => {
    const compoundStr = item.ester ?? item.compound ?? 'E2';
    const compound = parseCompound(compoundStr);
    if (!compound) {
      warnings.push(`Unknown Kira compound '${compoundStr}' skipped`);
      return;
    }
    const baseRoute = parseRoute(item.route);
    const freeText = [item.formulation, item.note, item.notes, item.memo, item.extras?.note]
      .filter(Boolean)
      .join(' ');
    const hints = parseCompoundedHintsFromText(freeText, baseRoute);
    const route = hints.routeOverride ?? baseRoute;

    if (hints.ambiguousBareAqueous) {
      warnings.push(
        `Event '${item.id ?? `kira_ev_${i}`}': generic 'water/水剂' note mapped to 'aqueous_microcrystal'; verify it is not clear cyclodextrin ('aqueous_cyclodextrin').`,
      );
    }

    const explicitVehicle = parseVehicle(item.vehicle);
    const vehicle =
      explicitVehicle ??
      (item.isAqueous || item.extras?.isAqueous
        ? (hints.vehicle === 'aqueous_cyclodextrin' || hints.vehicle === 'aqueous_micellar_emulsion'
          ? hints.vehicle
          : 'aqueous_microcrystal')
        : hints.vehicle);

    let ev: DoseEvent = {
      id: item.id ?? `kira_ev_${i}`,
      timeHours: item.timeH ?? item.timeHours ?? 0,
      compound,
      route,
      doseMg: item.doseMG ?? item.doseMg ?? 0,
      vehicle,
      injectionSite: parseInjectionSite(item.injectionSite),
      concentrationMgMl: item.concentrationMgMl ?? item.extras?.concentrationMgMl ?? hints.concentrationMgMl,
      injectionVolumeMl: item.injectionVolumeMl ?? hints.injectionVolumeMl,
      benzylAlcoholFraction:
        normalizeFractionOrPercent(item.benzylAlcoholFraction ?? item.extras?.benzylAlcoholPct) ??
        hints.benzylAlcoholFraction,
      benzylBenzoateFraction:
        normalizeFractionOrPercent(item.benzylBenzoateFraction ?? item.extras?.benzylBenzoatePct) ??
        hints.benzylBenzoateFraction,
      crystalParticleUm: item.crystalParticleUm ?? item.extras?.crystalParticleUm ?? hints.crystalParticleUm,
      withFood: item.withFood,
      skinSite: parseSkinSite(item.gelModel?.skinSite ?? item.gelModel?.gelSite),
      areaCm2: item.gelModel?.areaCm2 ?? item.extras?.areaCm2,
      washAfterHours: item.gelModel?.washAfterHours ?? item.washAfterHours,
      coApplication: parseCoApplication(item.coApplication),
      transdermalBase:
        parseTransdermalBase(item.gelModel?.transdermalBase ?? item.transdermalBase) ?? hints.transdermalBase,
      gelConcentrationPct:
        item.gelModel?.gelConcentrationPct ?? item.gelConcentrationPct ?? hints.gelConcentrationPct,
      suppositoryBase:
        parseSuppositoryBase(item.suppositoryModel?.suppositoryBase ?? item.suppositoryBase) ??
        hints.suppositoryBase,
      rectalDepth:
        parseRectalDepth(item.suppositoryModel?.rectalDepth ?? item.rectalDepth) ?? hints.rectalDepth,
      retentionHours:
        item.suppositoryModel?.retentionHours ?? item.retentionHours ?? hints.retentionHours,
      mucosalLining:
        parseMucosalLining(item.suppositoryModel?.mucosalLining ?? item.mucosalLining) ??
        hints.mucosalLining,
      patchReleaseUgPerDay: item.releaseRateUGPerDay ?? item.extras?.releaseRateUGPerDay,
    };

    const presetId = item.presetId ?? item.extras?.presetId;
    if (presetId && getFormulationPreset(presetId)) {
      ev = applyFormulationPreset(ev, presetId);
    }

    events.push(ev);
  });

  const labs: LabObservation[] = (root.labResults ?? []).map((item, i) => ({
    id: item.id ?? `kira_lab_${i}`,
    timeHours: item.timeH ?? item.timeHours ?? 0,
    analyte: 'estradiol_pg_ml',
    measuredValue: normalizeEstradiolToPgMl(item.concValue ?? item.value ?? 0, item.unit),
    assay: parseAssay(item.assay),
    drawTimeUncertaintyHours: item.drawTimeUncertaintyHours,
    biotinWithin48h: item.biotinWithin48h,
  }));

  const weight = root.weight ?? root.profile?.bodyWeightKg;
  return {
    sourceFormat: 'kira',
    events,
    labs,
    profile: weight !== undefined ? { bodyWeightKg: weight } : undefined,
    warnings,
  };
}
