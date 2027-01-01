import {
  activeMassFactor,
  type AdministrationRoute,
  type AssayPlatform,
  type CompoundId,
  type DepotVehicle,
  type DoseEvent,
  type InjectionSite,
  type LabObservation,
  type PatientProfile,
  type SkinApplicationSite,
  type TopicalCoApplication,
} from '../openhrt_pk_kernel.js';

export type EcosystemFormat = 'oyama' | 'kira' | 'featherline' | 'hrt_recorder';

export interface ImportedDataset {
  readonly sourceFormat: EcosystemFormat;
  readonly events: readonly DoseEvent[];
  readonly labs: readonly LabObservation[];
  readonly profile?: Partial<PatientProfile>;
  readonly warnings: readonly string[];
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
      return 'E2';
    case 'EB':
    case 'eb':
      return 'EB';
    case 'EV':
    case 'ev':
      return 'EV';
    case 'EC':
    case 'ec':
      return 'EC';
    case 'EEn':
    case 'een':
    case 'EEN':
      return 'EEn';
    case 'EU':
    case 'eu':
      return 'EU';
    case 'T':
    case 't':
    case 'testosterone':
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
      return 'CPA';
    case 'BICA':
    case 'bica':
    case 'bicalutamide':
      return 'BICA';
    case 'SPIRO':
    case 'spiro':
    case 'spironolactone':
      return 'SPIRO';
    case 'P4':
    case 'p4':
    case 'progesterone':
      return 'P4';
    case 'FIN':
    case 'fin':
    case 'finasteride':
      return 'FIN';
    case 'DUT':
    case 'dut':
    case 'dutasteride':
      return 'DUT';
    case 'LEUP':
    case 'leup':
    case 'leuprorelin':
      return 'LEUP';
    case 'TRIP':
    case 'trip':
    case 'triptorelin':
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
      return 'injection_im';
    case 'injection_sc':
    case 'subq':
    case 'sc':
      return 'injection_sc';
    case 'oral':
      return 'oral';
    case 'sublingual':
      return 'sublingual';
    case 'buccal':
      return 'buccal';
    case 'gel':
    case 'transdermal_gel':
      return 'transdermal_gel';
    case 'patch':
    case 'patchapply':
    case 'transdermal_patch':
      return 'transdermal_patch';
    case 'patchremove':
    case 'patch_remove':
      return 'patch_remove';
    case 'pellet':
    case 'subcutaneous_pellet':
      return 'subcutaneous_pellet';
    case 'rectal':
      return 'rectal';
    case 'vaginal':
      return 'vaginal';
    case 'nasal':
      return 'nasal';
    default:
      return 'oral';
  }
}

export function parseVehicle(raw: string | undefined): DepotVehicle | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'sesame_oil':
    case 'sesame':
      return 'sesame_oil';
    case 'cottonseed_oil':
    case 'cottonseed':
      return 'cottonseed_oil';
    case 'castor_oil':
    case 'castor':
      return 'castor_oil';
    case 'peanut_sunflower_oil':
    case 'peanut':
    case 'sunflower':
      return 'peanut_sunflower_oil';
    case 'mct_oil':
    case 'mct':
      return 'mct_oil';
    case 'aqueous_microcrystal':
    case 'aqueous':
    case 'suspension':
      return 'aqueous_microcrystal';
    default:
      return undefined;
  }
}

export function parseInjectionSite(raw: string | undefined): InjectionSite | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'gluteal':
      return 'gluteal';
    case 'vastus_lateralis':
    case 'thigh':
      return 'vastus_lateralis';
    case 'deltoid':
      return 'deltoid';
    case 'abdominal_sc':
    case 'abdomen':
      return 'abdominal_sc';
    default:
      return undefined;
  }
}

export function parseSkinSite(raw: string | undefined): SkinApplicationSite | undefined {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'forearm':
    case 'arm':
      return 'forearm';
    case 'abdomen':
      return 'abdomen';
    case 'thigh':
      return 'thigh';
    case 'axilla':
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
