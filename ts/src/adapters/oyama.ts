import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import {
  normalizeEstradiolToPgMl,
  parseCompound,
  parseRoute,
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
    extras?: {
      sublingualTier?: number;
      releaseRateUGPerDay?: number;
      areaCm2?: number;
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
    events.push({
      id: item.id ?? `oyama_ev_${i}`,
      timeHours: item.timeH ?? item.timeHours ?? 0,
      compound,
      route: parseRoute(item.route),
      doseMg: item.doseMG ?? item.doseMg ?? 0,
      patchReleaseUgPerDay: extras?.releaseRateUGPerDay,
      areaCm2: extras?.areaCm2,
      sublingualHoldMinutes:
        extras?.sublingualTier !== undefined
          ? Math.max(2, Math.min(20, extras.sublingualTier * 5))
          : undefined,
    });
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
