import type { DoseEvent, LabObservation } from '../openhrt_pk_kernel.js';
import {
  normalizeEstradiolToPgMl,
  parseAssay,
  parseCoApplication,
  parseCompound,
  parseInjectionSite,
  parseRoute,
  parseSkinSite,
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
    withFood?: boolean;
    washAfterHours?: number;
    coApplication?: string;
    releaseRateUGPerDay?: number;
    gelModel?: {
      areaCm2?: number;
      skinSite?: string;
      gelSite?: string;
      washAfterHours?: number;
    };
    extras?: {
      releaseRateUGPerDay?: number;
      areaCm2?: number;
      isAqueous?: boolean;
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
    const vehicle =
      item.isAqueous || item.extras?.isAqueous
        ? 'aqueous_microcrystal'
        : parseVehicle(item.vehicle);
    events.push({
      id: item.id ?? `kira_ev_${i}`,
      timeHours: item.timeH ?? item.timeHours ?? 0,
      compound,
      route: parseRoute(item.route),
      doseMg: item.doseMG ?? item.doseMg ?? 0,
      vehicle,
      injectionSite: parseInjectionSite(item.injectionSite),
      withFood: item.withFood,
      skinSite: parseSkinSite(item.gelModel?.skinSite ?? item.gelModel?.gelSite),
      areaCm2: item.gelModel?.areaCm2 ?? item.extras?.areaCm2,
      washAfterHours: item.gelModel?.washAfterHours ?? item.washAfterHours,
      coApplication: parseCoApplication(item.coApplication),
      patchReleaseUgPerDay: item.releaseRateUGPerDay ?? item.extras?.releaseRateUGPerDay,
    });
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
