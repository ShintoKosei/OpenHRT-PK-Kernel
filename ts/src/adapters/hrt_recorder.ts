import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import { applyFormulationPreset, getFormulationPreset } from '../presets/index.js';
import {
  activeEquivalentToRawEsterMg,
  normalizeEstradiolToPgMl,
  normalizeFractionOrPercent,
  parseAssay,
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

export interface HrtRecorderPayload {
  bodyWeightKg?: number;
  profile?: { bodyWeightKg?: number };
  doses?: HrtRecorderDose[];
  events?: HrtRecorderDose[];
  labs?: Array<{
    id?: string;
    timeHours?: number;
    timeH?: number;
    value?: number;
    measuredValue?: number;
    unit?: string;
    assay?: string;
    drawTimeUncertaintyHours?: number;
    biotinWithin48h?: boolean;
  }>;
}

interface HrtRecorderDose {
  id?: string;
  timeHours?: number;
  timeH?: number;
  compound?: string;
  ester?: string;
  route?: string;
  doseMg?: number;
  activeEquivalentMg?: number;
  doseKind?: string;
  vehicle?: string;
  injectionSite?: string;
  skinSite?: string;
  areaCm2?: number;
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
  patchReleaseUgPerDay?: number;
  presetId?: string;
  customName?: string;
  formulation?: string;
  note?: string;
  notes?: string;
}

export function importHrtRecorderJson(payload: string | HrtRecorderPayload): ImportedDataset {
  const root: HrtRecorderPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const warnings: string[] = [];
  const events: DoseEvent[] = [];

  (root.doses ?? root.events ?? []).forEach((item, i) => {
    const compoundStr = item.compound ?? item.ester ?? 'E2';
    const compound = parseCompound(compoundStr);
    if (!compound) {
      warnings.push(`Unknown HRT-Recorder compound '${compoundStr}' skipped`);
      return;
    }
    const doseMg =
      item.activeEquivalentMg !== undefined
        ? activeEquivalentToRawEsterMg(item.activeEquivalentMg, compound)
        : item.doseKind === 'active_equivalent_mg'
          ? activeEquivalentToRawEsterMg(item.doseMg ?? 0, compound)
          : (item.doseMg ?? 0);

    const baseRoute = parseRoute(item.route ?? 'injection_im');
    const freeText = [item.customName, item.formulation, item.note, item.notes]
      .filter(Boolean)
      .join(' ');
    const hints = parseCompoundedHintsFromText(freeText, baseRoute);
    const route = hints.routeOverride ?? baseRoute;

    if (hints.ambiguousBareAqueous) {
      warnings.push(
        `Event '${item.id ?? `hrtr_ev_${i}`}': generic 'water/水剂' note mapped to 'aqueous_microcrystal'; verify it is not clear cyclodextrin ('aqueous_cyclodextrin').`,
      );
    }

    let ev: DoseEvent = {
      id: item.id ?? `hrtr_ev_${i}`,
      timeHours: item.timeHours ?? item.timeH ?? 0,
      compound,
      route,
      doseMg,
      vehicle: parseVehicle(item.vehicle) ?? hints.vehicle,
      injectionSite: parseInjectionSite(item.injectionSite),
      skinSite: parseSkinSite(item.skinSite),
      areaCm2: item.areaCm2,
      concentrationMgMl: item.concentrationMgMl ?? hints.concentrationMgMl,
      injectionVolumeMl: item.injectionVolumeMl ?? hints.injectionVolumeMl,
      benzylAlcoholFraction:
        normalizeFractionOrPercent(item.benzylAlcoholFraction) ?? hints.benzylAlcoholFraction,
      benzylBenzoateFraction:
        normalizeFractionOrPercent(item.benzylBenzoateFraction) ?? hints.benzylBenzoateFraction,
      crystalParticleUm: item.crystalParticleUm ?? hints.crystalParticleUm,
      transdermalBase: parseTransdermalBase(item.transdermalBase) ?? hints.transdermalBase,
      gelConcentrationPct: item.gelConcentrationPct ?? hints.gelConcentrationPct,
      suppositoryBase: parseSuppositoryBase(item.suppositoryBase) ?? hints.suppositoryBase,
      rectalDepth: parseRectalDepth(item.rectalDepth) ?? hints.rectalDepth,
      retentionHours: item.retentionHours ?? hints.retentionHours,
      mucosalLining: parseMucosalLining(item.mucosalLining) ?? hints.mucosalLining,
      patchReleaseUgPerDay: item.patchReleaseUgPerDay,
    };

    if (item.presetId && getFormulationPreset(item.presetId)) {
      ev = applyFormulationPreset(ev, item.presetId);
    }

    events.push(ev);
  });

  const labs: LabObservation[] = (root.labs ?? []).map((item, i) => ({
    id: item.id ?? `hrtr_lab_${i}`,
    timeHours: item.timeHours ?? item.timeH ?? 0,
    analyte: 'estradiol_pg_ml',
    measuredValue: normalizeEstradiolToPgMl(item.value ?? item.measuredValue ?? 0, item.unit),
    assay: parseAssay(item.assay),
    drawTimeUncertaintyHours: item.drawTimeUncertaintyHours,
    biotinWithin48h: item.biotinWithin48h,
  }));

  const weight = root.profile?.bodyWeightKg ?? root.bodyWeightKg;
  return {
    sourceFormat: 'hrt_recorder',
    events,
    labs,
    profile: weight !== undefined ? { bodyWeightKg: weight } : undefined,
    warnings,
  };
}
