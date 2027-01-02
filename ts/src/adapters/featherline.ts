import type { DoseEvent, LabObservation, PatientProfile } from '../openhrt_pk_kernel.js';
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

export interface FeatherlinePayload {
  format?: string;
  version?: string | number;
  profile?: Partial<PatientProfile>;
  doseRecords?: FeatherlineDose[];
  events?: FeatherlineDose[];
  labRecords?: FeatherlineLab[];
  labs?: FeatherlineLab[];
}

interface FeatherlineDose {
  id?: string;
  timeHours?: number;
  timestampMs?: number;
  compound?: string;
  route?: string;
  doseMg?: number;
  vehicle?: string;
  injectionSite?: string;
  concentrationMgMl?: number;
  injectionVolumeMl?: number;
  benzylAlcoholFraction?: number;
  benzylBenzoateFraction?: number;
  crystalParticleUm?: number;
  skinSite?: string;
  areaCm2?: number;
  washAfterHours?: number;
  coApplication?: string;
  transdermalBase?: string;
  gelConcentrationPct?: number;
  suppositoryBase?: string;
  rectalDepth?: string;
  retentionHours?: number;
  mucosalLining?: string;
  patchReleaseUgPerDay?: number;
  patchId?: string;
  withFood?: boolean;
  presetId?: string;
  note?: string;
  notes?: string;
  comment?: string;
  formulation?: string;
}

interface FeatherlineLab {
  id?: string;
  timeHours?: number;
  timestampMs?: number;
  value?: number;
  measuredValue?: number;
  unit?: string;
  assay?: string;
  drawTimeUncertaintyHours?: number;
  biotinWithin48h?: boolean;
}

export function importFeatherlineJson(payload: string | FeatherlinePayload): ImportedDataset {
  const root: FeatherlinePayload = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const warnings: string[] = [];

  const doseArr = root.doseRecords ?? root.events ?? [];
  const minDoseTs = doseArr.reduce(
    (m, d) => (d.timestampMs !== undefined && d.timestampMs < m ? d.timestampMs : m),
    Infinity,
  );

  const events: DoseEvent[] = [];
  doseArr.forEach((item, i) => {
    const compoundStr = item.compound ?? 'E2';
    const compound = parseCompound(compoundStr);
    if (!compound) {
      warnings.push(`Unknown Featherline compound '${compoundStr}' skipped`);
      return;
    }
    const timeHours =
      item.timeHours ?? (Number.isFinite(minDoseTs) && item.timestampMs !== undefined
        ? (item.timestampMs - minDoseTs) / 3_600_000
        : 0);

    const baseRoute = parseRoute(item.route);
    const freeText = [item.formulation, item.note, item.notes, item.comment].filter(Boolean).join(' ');
    const hints = parseCompoundedHintsFromText(freeText, baseRoute);
    const route = hints.routeOverride ?? baseRoute;

    if (hints.ambiguousBareAqueous) {
      warnings.push(
        `Event '${item.id ?? `fl_ev_${i}`}': generic 'water/水剂' note mapped to 'aqueous_microcrystal'; verify it is not clear cyclodextrin ('aqueous_cyclodextrin').`,
      );
    }

    let ev: DoseEvent = {
      id: item.id ?? `fl_ev_${i}`,
      timeHours,
      compound,
      route,
      doseMg: item.doseMg ?? 0,
      vehicle: parseVehicle(item.vehicle) ?? hints.vehicle,
      injectionSite: parseInjectionSite(item.injectionSite),
      concentrationMgMl: item.concentrationMgMl ?? hints.concentrationMgMl,
      injectionVolumeMl: item.injectionVolumeMl ?? hints.injectionVolumeMl,
      benzylAlcoholFraction:
        normalizeFractionOrPercent(item.benzylAlcoholFraction) ?? hints.benzylAlcoholFraction,
      benzylBenzoateFraction:
        normalizeFractionOrPercent(item.benzylBenzoateFraction) ?? hints.benzylBenzoateFraction,
      crystalParticleUm: item.crystalParticleUm ?? hints.crystalParticleUm,
      skinSite: parseSkinSite(item.skinSite),
      areaCm2: item.areaCm2,
      washAfterHours: item.washAfterHours,
      coApplication: parseCoApplication(item.coApplication),
      transdermalBase: parseTransdermalBase(item.transdermalBase) ?? hints.transdermalBase,
      gelConcentrationPct: item.gelConcentrationPct ?? hints.gelConcentrationPct,
      suppositoryBase: parseSuppositoryBase(item.suppositoryBase) ?? hints.suppositoryBase,
      rectalDepth: parseRectalDepth(item.rectalDepth) ?? hints.rectalDepth,
      retentionHours: item.retentionHours ?? hints.retentionHours,
      mucosalLining: parseMucosalLining(item.mucosalLining) ?? hints.mucosalLining,
      patchReleaseUgPerDay: item.patchReleaseUgPerDay,
      patchId: item.patchId,
      withFood: item.withFood,
    };

    if (item.presetId && getFormulationPreset(item.presetId)) {
      ev = applyFormulationPreset(ev, item.presetId);
    }

    events.push(ev);
  });

  const labArr = root.labRecords ?? root.labs ?? [];
  const minLabTs = labArr.reduce(
    (m, l) => (l.timestampMs !== undefined && l.timestampMs < m ? l.timestampMs : m),
    Infinity,
  );

  const labs: LabObservation[] = labArr.map((item, i) => ({
    id: item.id ?? `fl_lab_${i}`,
    timeHours:
      item.timeHours ?? (Number.isFinite(minLabTs) && item.timestampMs !== undefined
        ? (item.timestampMs - minLabTs) / 3_600_000
        : 0),
    analyte: 'estradiol_pg_ml',
    measuredValue: normalizeEstradiolToPgMl(item.value ?? item.measuredValue ?? 0, item.unit),
    assay: parseAssay(item.assay),
    drawTimeUncertaintyHours: item.drawTimeUncertaintyHours,
    biotinWithin48h: item.biotinWithin48h,
  }));

  return {
    sourceFormat: 'featherline',
    events,
    labs,
    profile: root.profile,
    warnings,
  };
}
