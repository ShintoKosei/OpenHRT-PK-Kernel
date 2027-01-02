import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import { applyFormulationPreset, getFormulationPreset } from '../presets/index.js';
import {
  normalizeEstradiolToPgMl,
  normalizeFractionOrPercent,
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

export interface OyamaPayload {
  weight?: number;
  events?: Array<{
    id?: string;
    timeH?: number;
    timeHours?: number;
    route?: string;
    ester?: string;
    compound?: string;
    doseMG?: number;
    doseMg?: number;
    note?: string;
    notes?: string;
    label?: string;
    formulation?: string;
    presetId?: string;
    vehicle?: string;
    injectionSite?: string;
    skinSite?: string;
    concentrationMgMl?: number;
    injectionVolumeMl?: number;
    benzylAlcoholFraction?: number;
    benzylBenzoateFraction?: number;
    crystalParticleUm?: number;
    transdermalBase?: string;
    gelConcentrationPct?: number;
    suppositoryBase?: string;
    rectalDepth?: string;
    retentionHours?: number;
    mucosalLining?: string;
    extras?: {
      sublingualTier?: number;
      releaseRateUGPerDay?: number;
      areaCm2?: number;
      vehicle?: string;
      concentrationMgMl?: number;
      injectionVolumeMl?: number;
      benzylAlcoholPct?: number;
      benzylBenzoatePct?: number;
      crystalParticleUm?: number;
      transdermalBase?: string;
      gelConcentrationPct?: number;
      suppositoryBase?: string;
      rectalDepth?: string;
      retentionHours?: number;
      mucosalLining?: string;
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
  }>;
}

export function importOyamaJson(payload: string | OyamaPayload): ImportedDataset {
  const root: OyamaPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const warnings: string[] = [];
  const events: DoseEvent[] = [];

  (root.events ?? []).forEach((item, i) => {
    const compoundStr = item.ester ?? item.compound ?? 'E2';
    const compound = parseCompound(compoundStr);
    if (!compound) {
      warnings.push(`Unknown Oyama compound '${compoundStr}' skipped`);
      return;
    }
    const extras = item.extras;
    const baseRoute = parseRoute(item.route);
    const freeText = [item.formulation, item.label, item.note, item.notes, extras?.note]
      .filter(Boolean)
      .join(' ');
    const hints = parseCompoundedHintsFromText(freeText, baseRoute);
    const route = hints.routeOverride ?? baseRoute;

    if (hints.ambiguousBareAqueous) {
      warnings.push(
        `Event '${item.id ?? `oyama_ev_${i}`}': generic 'water/水剂' note mapped to 'aqueous_microcrystal'; verify it is a milky suspension rather than clear cyclodextrin ('aqueous_cyclodextrin').`,
      );
    }

    let ev: DoseEvent = {
      id: item.id ?? `oyama_ev_${i}`,
      timeHours: item.timeH ?? item.timeHours ?? 0,
      compound,
      route,
      doseMg: item.doseMG ?? item.doseMg ?? 0,
      vehicle: parseVehicle(item.vehicle ?? extras?.vehicle) ?? hints.vehicle,
      injectionSite: parseInjectionSite(item.injectionSite),
      skinSite: parseSkinSite(item.skinSite),
      concentrationMgMl: item.concentrationMgMl ?? extras?.concentrationMgMl ?? hints.concentrationMgMl,
      injectionVolumeMl: item.injectionVolumeMl ?? extras?.injectionVolumeMl ?? hints.injectionVolumeMl,
      benzylAlcoholFraction:
        normalizeFractionOrPercent(item.benzylAlcoholFraction ?? extras?.benzylAlcoholPct) ??
        hints.benzylAlcoholFraction,
      benzylBenzoateFraction:
        normalizeFractionOrPercent(item.benzylBenzoateFraction ?? extras?.benzylBenzoatePct) ??
        hints.benzylBenzoateFraction,
      crystalParticleUm: item.crystalParticleUm ?? extras?.crystalParticleUm ?? hints.crystalParticleUm,
      transdermalBase:
        parseTransdermalBase(item.transdermalBase ?? extras?.transdermalBase) ?? hints.transdermalBase,
      gelConcentrationPct:
        item.gelConcentrationPct ?? extras?.gelConcentrationPct ?? hints.gelConcentrationPct,
      suppositoryBase:
        parseSuppositoryBase(item.suppositoryBase ?? extras?.suppositoryBase) ?? hints.suppositoryBase,
      rectalDepth: parseRectalDepth(item.rectalDepth ?? extras?.rectalDepth) ?? hints.rectalDepth,
      retentionHours: item.retentionHours ?? extras?.retentionHours ?? hints.retentionHours,
      mucosalLining:
        parseMucosalLining(item.mucosalLining ?? extras?.mucosalLining) ?? hints.mucosalLining,
      patchReleaseUgPerDay: extras?.releaseRateUGPerDay,
      areaCm2: extras?.areaCm2,
      sublingualHoldMinutes:
        extras?.sublingualTier !== undefined
          ? Math.max(2, Math.min(20, extras.sublingualTier * 5))
          : undefined,
    };

    const presetId = item.presetId ?? extras?.presetId;
    if (presetId && getFormulationPreset(presetId)) {
      ev = applyFormulationPreset(ev, presetId);
    }

    events.push(ev);
  });

  const labs: LabObservation[] = (root.labResults ?? []).map((item, i) => ({
    id: item.id ?? `oyama_lab_${i}`,
    timeHours: item.timeH ?? item.timeHours ?? 0,
    analyte: 'estradiol_pg_ml',
    measuredValue: normalizeEstradiolToPgMl(item.concValue ?? item.value ?? 0, item.unit),
    assay: 'unknown_immunoassay',
    biotinWithin48h: false,
  }));

  return {
    sourceFormat: 'oyama',
    events,
    labs,
    profile: root.weight !== undefined ? { bodyWeightKg: root.weight } : undefined,
    warnings,
  };
}
