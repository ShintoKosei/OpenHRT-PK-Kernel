import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import {
  activeEquivalentToRawEsterMg,
  normalizeEstradiolToPgMl,
  parseAssay,
  parseCompound,
  parseRoute,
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
  patchReleaseUgPerDay?: number;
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

    events.push({
      id: item.id ?? `hrtr_ev_${i}`,
      timeHours: item.timeHours ?? item.timeH ?? 0,
      compound,
      route: parseRoute(item.route ?? 'injection_im'),
      doseMg,
      vehicle: parseVehicle(item.vehicle),
      patchReleaseUgPerDay: item.patchReleaseUgPerDay,
    });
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
