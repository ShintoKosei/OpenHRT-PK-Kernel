/**
 * OpenHRT-PK-Kernel v1.2.0 (Experimental / Research Pharmacokinetic Modeling Core)
 *
 * Zero-dependency, multi-drug & multi-route pharmacokinetic (PK), pharmacodynamic (PD),
 * 4-tier evidence provenance, multi-ligand SHBG equilibrium, and prior-regularized 8-route
 * coordinate-MAP E2 calibration kernel (with 1D sensitivity-variance phase gating).
 * Not clinically validated for autonomous dosing or prescription decisions.
 *
 * Designed to resolve structural defects identified across legacy open-source engines:
 * 1. Unit-area hypoexponential transit kernel g_n(tau | k_1..k_n) parameterized by
 *    physiological (CL, F in [0, 1]) — eliminating the unphysical 10x kClearInjection
 *    hack and >100% ester mass-conservation violations.
 * 2. Singularity-free divided-difference solver (sinhc + Hermite-Genocchi simplex
 *    homogeneous polynomial Taylor series) up to 4 sequential compartments (zero 1e-9 branches).
 * 3. Vehicle-decoupled oil depot physics (Sesame/Cottonseed, Castor, Peanut, MCT,
 *    Aqueous microcrystals), Kalicharan 2016 52h co-solvent washout, site perfusion,
 *    and Minto 1997 A/V ~ V^(-0.22) depot volume scaling.
 * 4. Clinically verified anti-androgen & progestogen models:
 *    - CPA: Central + adipose bi-exponential disposition + bile-micelle solubility-adaptive ka + IM depot.
 *    - Bicalutamide: 50:50 racemic split into active (R) [CL/F=0.32 L/h, t1/2=5.8d] & inactive (S)
 *      with Cockshott saturable GI absorption above 50 mg.
 *    - Spironolactone: CES1 branched prodrug (74.1% 7alpha-TMS + 25.9% Canrenone) + 1.95x food effect.
 *    - Micronized Progesterone: LC-MS/MS grounded (fixing 6x-8x legacy RIA inflation) across
 *      oral (fasted/fed + first-pass allopregnanolone neurosteroid index), rectal, vaginal, and IM.
 *    - Finasteride: Plasma PK coupled via RK4 to Type-II-selective irreversible 5alpha-reductase turnover (~70% DHT drop).
 *    - Dutasteride: RK4 parallel linear + nonlinear Michaelis-Menten saturable elimination (3d -> 35d t1/2, >90% DHT drop).
 *    - GnRH Agonists (Leuprorelin / Triptorelin): Triphasic PLGA microsphere burst-lag-erosion + HPG flare/suppression PD.
 * 5. Simultaneous 3-ligand (E2 + T + DHT) competitive binding to SHBG + Albumin (Vermeulen 1999).
 * 6. 8-route isolated Student-t (nu=4) coordinate-MAP E2 calibrator with Cirrincione 2022 assay bias,
 *    biotin interference rejection, draw-time slope variance propagation, and 1D sensitivity-variance gate
 *    preventing the single-point trough fast-absorber (-70% Cmax) calibration trap.
 *
 * SPDX-License-Identifier: MIT OR Apache-2.0
 */

import {
  evaluateDoseEventProvenance,
  evaluateRegimenProvenance,
  evidenceTierRank,
  type EvidenceTier,
  type RegimenProvenanceReport,
} from './provenance/index.js';

// ============================================================================
// 1. Core Domain Types & Enumerations
// ============================================================================

export type CompoundId =
  | 'E2'    // 17beta-estradiol / estradiol hemihydrate
  | 'EB'    // Estradiol benzoate
  | 'EV'    // Estradiol valerate
  | 'EC'    // Estradiol cypionate
  | 'EEn'   // Estradiol enanthate
  | 'EU'    // Estradiol undecylate
  | 'T'     // Unesterified testosterone
  | 'TC'    // Testosterone cypionate
  | 'TE'    // Testosterone enanthate
  | 'TU'    // Testosterone undecanoate
  | 'CPA'   // Cyproterone acetate
  | 'BICA'  // Racemic bicalutamide (50% R + 50% S)
  | 'SPIRO' // Spironolactone
  | 'P4'    // Micronized bioidentical progesterone
  | 'FIN'   // Finasteride
  | 'DUT'   // Dutasteride
  | 'LEUP'  // Leuprorelin (PLGA depot)
  | 'TRIP'; // Triptorelin (PLGA depot)

export type AdministrationRoute =
  | 'injection_im'
  | 'injection_sc'
  | 'oral'
  | 'sublingual'
  | 'buccal'
  | 'transdermal_gel'
  | 'transdermal_patch'
  | 'patch_remove'
  | 'subcutaneous_pellet'
  | 'rectal'
  | 'vaginal'
  | 'nasal';

export type DepotVehicle =
  | 'sesame_oil'                // USP reference LCT (~35 cP @ 37C, 23d depot clearance)
  | 'cottonseed_oil'            // USP Depo-Estradiol (~36 cP @ 37C)
  | 'castor_oil'                // Progynon Depot / Nebido (~218 cP @ 40C, H-bond retention)
  | 'peanut_sunflower_oil'      // Oriowo 1980 arachis / sunflower LCT (~35 cP @ 37C)
  | 'grapeseed_oil'             // Compounded LCT (~32 cP @ 37C)
  | 'olive_oil'                 // Compounded LCT (~40 cP @ 38C)
  | 'mct_oil'                   // Viscoleo / Miglyol 812 (~18 cP @ 37C, 14d rapid depot clearance)
  | 'ethyl_oleate'              // Ultra-low viscosity monoester (~3.9 cP, rapid sheet spreading)
  | 'aqueous_microcrystal'      // Solid crystal suspension (Noyes-Whitney lattice dissolution: EC/EB/E2/EV/EEn)
  | 'aqueous_cyclodextrin'      // Water-soluble HPbetaCD/SBEbetaCD inclusion complex (1h IV-like spike, NO depot!)
  | 'aqueous_micellar_emulsion';// Tween-80 / PG surfactant aqueous dispersion (high burst + precipitated tail)

export type InjectionSite =
  | 'gluteal'
  | 'vastus_lateralis'
  | 'deltoid'
  | 'abdominal_sc';

export type SkinApplicationSite =
  | 'forearm'
  | 'abdomen'
  | 'thigh'
  | 'axilla'
  | 'scrotal_genital';

export type TopicalCoApplication =
  | 'none'
  | 'chemical_sunscreen'    // FDA Divigel NDA 022038: +15% to +35% penetration boost
  | 'occlusive_moisturizer';

export type TransdermalVehicleBase =
  | 'hydroalcoholic_carbomer' // Oestrogel/EstroGel 0.06% (EtOH + Carbomer, no lipophilic enhancer)
  | 'propylene_glycol_gel'    // Divigel/Sandrena/Estreva 0.1% (EtOH + PG)
  | 'ipm_enhanced_gel'        // Compounded EtOH + Isopropyl Myristate (1-5% IPM non-volatile enhancer)
  | 'terpene_oleic_gel'       // Compounded d-limonene / cineole / niaouli / oleic acid + PG/EtOH
  | 'transcutol_gel'          // DEGEE (Transcutol P) high-solubility SC-depot gel
  | 'cream_emulsion'          // Oil-in-water cream (VersaBase/Pentravan: 7x lower peak flux, slower Tmax)
  | 'octisalate_spray';       // Metered-dose spray (Lenzetto/Evamist 1.7% E2 + octisalate: lower Cavg/mg)

export type SuppositoryBase =
  | 'hard_fat_witepsol'       // Semi-synthetic hard fat (Witepsol H15/W35, Cyclogest: Tmax ~3.1h)
  | 'cocoa_butter'            // Butyrum cacao (Mircioiu 1998: Tmax ~4-5h, t1/2 ~9.5h, sub-linear >100mg)
  | 'emulsifying_fat'         // Massa estarinum (Mircioiu 1998: slower t1/2 ~14h, lower Cmax)
  | 'oil_softgel_capsule'     // Micronized steroid in oil softgel (Prometrium/Utrogestan / punctured oral cap)
  | 'peg_macrogol';           // Hydrophilic PEG 1000/4000 water-soluble base (rapid aqueous dissolution)

export type RectalPlacementDepth =
  | 'lower_middle'            // Inferior/middle rectal veins -> IVC systemic bypass (f_sys ~ 0.68)
  | 'upper_portal';           // Superior rectal vein -> inferior mesenteric -> hepatic portal vein (f_sys ~ 0.28)

export type MucosalLiningType =
  | 'native_mucosa'           // Non-keratinized stratified squamous mucosa (high rapid permeability)
  | 'keratinized_lining'      // Skin-lined surface (behaves as thin-SC high-permeability transdermal barrier)
  | 'colonic_lining';         // Columnar colonic epithelium with partial mesenteric portal venous drainage

export type AssayPlatform =
  | 'lc_ms_ms'                  // Liquid chromatography-tandem mass spectrometry (gold standard)
  | 'roche_elecsys_iii'         // Cirrincione 2022: -14% oral, -13% patch, -3% injection
  | 'beckman_access_sensitive'  // Cirrincione 2022: -40% oral, -22% patch, -10% injection
  | 'beckman_access_legacy'     // Cirrincione 2022: +23% oral, -17% patch, +8% injection
  | 'unknown_immunoassay';

export type CalibrationRouteBucket =
  | 'e2_injection_oil'
  | 'e2_injection_aqueous'
  | 'e2_pellet'
  | 'e2_patch'
  | 'e2_gel'
  | 'e2_oral'
  | 'e2_sublingual'
  | 'e2_suppository';

export interface PatientProfile {
  readonly bodyWeightKg: number;
  readonly ageYears?: number;
  readonly albuminGL?: number;            // Default 43.0 g/L
  readonly baselineShbgNmolL?: number;    // Default 45.0 nmol/L
  readonly endogenousE2PgMl?: number;     // Optional pre-HRT or residual baseline E2 (pg/mL)
  readonly endogenousTNgDl?: number;      // Optional intact gonadal baseline T prior to suppression (ng/dL)
  readonly hepaticImpairment?: 'none' | 'mild_moderate' | 'severe';
}

export interface DoseEvent {
  readonly id: string;
  readonly timeHours: number;
  readonly compound: CompoundId;
  readonly route: AdministrationRoute;
  /** Raw administered compound mass in mg (esters are converted automatically via exact MW ratios). */
  readonly doseMg: number;

  // Injectable options
  readonly vehicle?: DepotVehicle;
  readonly injectionSite?: InjectionSite;
  readonly injectionVolumeMl?: number;
  /** Co-solvent percentage (0..1, e.g. 0.10 for 10% benzyl alcohol, 0.20 for 20% benzyl benzoate). */
  readonly benzylAlcoholFraction?: number;
  readonly benzylBenzoateFraction?: number;
  /** Vial concentration in mg/mL (e.g. 5, 10, 20, 40, 50); auto-computes injectionVolumeMl = doseMg / concentrationMgMl. */
  readonly concentrationMgMl?: number;
  /** Median solid crystal diameter d50 in um for aqueous_microcrystal suspensions (default 25 um; coarse DIY 60-100 um). */
  readonly crystalParticleUm?: number;

  // Oral / Sublingual / Rectal options
  readonly withFood?: boolean;
  /** Sublingual/buccal hold duration in minutes (continuous dissolution model, default 10 min). */
  readonly sublingualHoldMinutes?: number;
  readonly salivaFlow?: 'low' | 'normal' | 'high';

  // Transdermal gel & patch options
  readonly skinSite?: SkinApplicationSite;
  /** Spread surface area in cm^2 (active Jarvinen 1997 optimal density saturation model). */
  readonly areaCm2?: number;
  /** Optional time in hours after gel application when skin was washed (FDA NDA 022038 wash-off). */
  readonly washAfterHours?: number;
  readonly coApplication?: TopicalCoApplication;
  /** Gel / cream / spray vehicle base & enhancer system (default 'hydroalcoholic_carbomer'). */
  readonly transdermalBase?: TransdermalVehicleBase;
  /** Formulation strength in % w/w (e.g. 0.06 Oestrogel, 0.1 Divigel, 0.5-1.0 high-strength compounded gel). */
  readonly gelConcentrationPct?: number;
  /** Nominal patch delivery rate in ug/day (e.g. 100 for 100 ug/day Climara/Vivelle). */
  readonly patchReleaseUgPerDay?: number;
  /** Explicit patch instance identifier for pairing patch_remove events cleanly. */
  readonly patchId?: string;

  // Suppository / Mucosal options (E2 & P4)
  readonly suppositoryBase?: SuppositoryBase;
  readonly rectalDepth?: RectalPlacementDepth;
  /** Hours retained before expulsion/defecation (truncates remaining unabsorbed depot via 1 - exp(-ka * t_ret)). */
  readonly retentionHours?: number;
  readonly mucosalLining?: MucosalLiningType;
}

export interface LabObservation {
  readonly id: string;
  readonly timeHours: number;
  readonly analyte: 'estradiol_pg_ml';
  readonly measuredValue: number;
  readonly assay: AssayPlatform;
  /** Standard deviation of recorded draw timestamp in hours (default 0.35 h). */
  readonly drawTimeUncertaintyHours?: number;
  /** High-dose biotin (>=10 mg) within 48h corrupts streptavidin competitive immunoassays. */
  readonly biotinWithin48h?: boolean;
}

export interface RouteCalibrationEstimate {
  readonly bucket: CalibrationRouteBucket;
  readonly amplitudeScale: number;          // exp(beta_r) scaling F/CL
  readonly absorptionRateScale: number;     // exp(alpha_r) scaling depot k1 (unlocked only when phase-identifiable)
  readonly logAmplitudeSd: number;
  readonly phaseIdentifiable: boolean;
  readonly effectiveLabCount: number;
  /** Conservative [slow-k1 Cmax multiplier, fast-k1 Cmax multiplier] when trough-only sampling cannot identify k1. */
  readonly unidentifiablePeakMultiplierBounds: readonly [number, number];
}

export interface CalibrationResult {
  readonly estimates: Readonly<Record<CalibrationRouteBucket, RouteCalibrationEstimate>>;
  readonly warnings: readonly string[];
  readonly logMarginalPenalty: number;
}

export interface TimePointState {
  readonly timeHours: number;
  // Estrogens
  readonly estradiolPgMl: number;
  readonly freeEstradiolPgMl: number;
  readonly freeEstradiolPct: number;
  readonly estronePgMl: number;
  // Androgens
  readonly testosteroneNgDl: number;
  readonly freeTestosteroneNgDl: number;
  readonly dhtSuppressionPct: number;       // Combined 5alpha-R enzyme suppression % (Finasteride / Dutasteride)
  // Binding proteins
  readonly shbgNmolL: number;
  // Anti-androgens, progestogens & GnRHa
  readonly cpaNgMl: number;
  readonly bicalutamideActiveRNgMl: number;
  readonly bicalutamideInactiveSNgMl: number;
  readonly spiroParentNgMl: number;
  readonly spiro7AlphaTmsNgMl: number;
  readonly spiroCanrenoneNgMl: number;
  readonly spiroActiveEqNgMl: number;       // Potency-weighted (7alpha-TMS + Canrenone + Parent)
  readonly progesteroneNgMl: number;
  readonly allopregnanoloneIndex: number;   // Relative first-pass neurosteroid exposure index
  readonly finasterideNgMl: number;
  readonly dutasterideNgMl: number;
  readonly gnrhPeptideNgMl: number;
  readonly gnrhHpgFactor: number;           // >1.0 during initial flare (Days 1-9), -> 0.04 under desensitization
}

export interface SimulationSummary {
  readonly timeline: readonly TimePointState[];
  readonly cumulativeCpaGrams: number;
  readonly cpaMeningiomaRiskTier: 'none' | 'moderate_3g' | 'elevated_10g';
  readonly warnings: readonly string[];
  readonly provenance: RegimenProvenanceReport;
}

// ============================================================================
// 2. Molecular Weights & Stoichiometric Active-Moiety Factors
// ============================================================================

export const MOLECULAR_WEIGHTS: Readonly<Record<CompoundId, number>> = {
  E2: 272.38,
  EB: 376.50,
  EV: 356.50,
  EC: 396.58,
  EEn: 384.56,
  EU: 440.66,
  T: 288.42,
  TC: 412.61,
  TE: 400.59,
  TU: 456.70,
  CPA: 416.94,
  BICA: 430.37,
  SPIRO: 416.57,
  P4: 314.46,
  FIN: 372.55,
  DUT: 528.53,
  LEUP: 1209.40,
  TRIP: 1311.45,
};

export function activeMassFactor(compound: CompoundId): number {
  switch (compound) {
    case 'E2':
    case 'EB':
    case 'EV':
    case 'EC':
    case 'EEn':
    case 'EU':
      return MOLECULAR_WEIGHTS.E2 / MOLECULAR_WEIGHTS[compound];
    case 'T':
    case 'TC':
    case 'TE':
    case 'TU':
      return MOLECULAR_WEIGHTS.T / MOLECULAR_WEIGHTS[compound];
    default:
      return 1.0;
  }
}

// ============================================================================
// 3. Singularity-Free Divided-Difference & Hypoexponential Transit Kernels
// ============================================================================

const FACTORIALS: readonly number[] = (() => {
  const f = [1];
  for (let i = 1; i <= 26; i++) f.push(f[i - 1]! * i);
  return f;
})();

/** Smooth C^1 cubic Hermite floor clamping body weight smoothly across [floorKg, floorKg + blendWidth]. */
export function smoothWeightFloorKg(weightKg: number, floorKg = 45.0, blendWidth = 3.0): number {
  if (weightKg <= floorKg) return floorKg;
  const upper = floorKg + blendWidth;
  if (weightKg >= upper) return weightKg;
  const u = (weightKg - floorKg) / blendWidth;
  return floorKg + blendWidth * (u * u * (2.0 - u));
}

/**
 * First divided difference D_1(a, b; tau) = (e^{-a*tau} - e^{-b*tau}) / (b - a) >= 0.
 * Uses symmetrized sinhc expansion when |(b - a)*tau / 2| < 0.5 to eliminate catastrophic cancellation.
 */
export function expDivDiff1(a: number, b: number, tau: number): number {
  if (tau <= 0) return 0.0;
  const mean = 0.5 * (a + b);
  const halfDiff = 0.5 * (b - a) * tau;
  const absZ = Math.abs(halfDiff);
  if (absZ >= 0.5) {
    return (Math.exp(-a * tau) - Math.exp(-b * tau)) / (b - a);
  }
  const z2 = halfDiff * halfDiff;
  let sinhc = 1.0;
  let term = 1.0;
  for (let k = 1; k <= 8; k++) {
    term *= z2 / ((2 * k) * (2 * k + 1));
    sinhc += term;
  }
  return tau * Math.exp(-mean * tau) * sinhc;
}

function homogeneousSymmetricPoly(v: readonly number[], maxDegree: number): number[] {
  const h = new Array<number>(maxDegree + 1).fill(0.0);
  h[0] = 1.0;
  for (let idx = 0; idx < v.length; idx++) {
    const vi = v[idx]!;
    for (let deg = 1; deg <= maxDegree; deg++) {
      h[deg] = h[deg]! + vi * h[deg - 1]!;
    }
  }
  return h;
}

/**
 * Second divided difference D_2(a, b, c; tau) >= 0 for 3-stage sequential transit chains.
 * Smoothly switches to a 20-term Hermite-Genocchi simplex series when spread*tau < 0.65.
 */
export function expDivDiff2(k1: number, k2: number, k3: number, tau: number): number {
  if (tau <= 0) return 0.0;
  let a = k1;
  let b = k2;
  let c = k3;
  if (a > b) { const t = a; a = b; b = t; }
  if (b > c) { const t = b; b = c; c = t; }
  if (a > b) { const t = a; a = b; b = t; }

  const spreadTau = (c - a) * tau;
  if (spreadTau >= 0.65) {
    return (expDivDiff1(a, b, tau) - expDivDiff1(b, c, tau)) / (c - a);
  }
  const mu = (a + b + c) / 3.0;
  const v = [(mu - a) * tau, (mu - b) * tau, (mu - c) * tau];
  const h = homogeneousSymmetricPoly(v, 20);
  let sum = 0.0;
  for (let m = 0; m <= 20; m++) {
    sum += h[m]! / FACTORIALS[m + 2]!;
  }
  return tau * tau * Math.exp(-mu * tau) * Math.max(0.0, sum);
}

/**
 * Third divided difference D_3(k1, k2, k3, k4; tau) >= 0 for 4-stage physical cascades
 * (e.g. Oil Depot -> Lymphatic Transit -> Esterase Cleavage -> Systemic Plasma Clearance).
 */
export function expDivDiff3(k1: number, k2: number, k3: number, k4: number, tau: number): number {
  if (tau <= 0) return 0.0;
  const arr = [k1, k2, k3, k4].sort((x, y) => x - y);
  const a = arr[0]!;
  const b = arr[1]!;
  const c = arr[2]!;
  const d = arr[3]!;
  const spreadTau = (d - a) * tau;
  if (spreadTau >= 0.85) {
    return (expDivDiff2(a, b, c, tau) - expDivDiff2(b, c, d, tau)) / (d - a);
  }
  const mu = 0.25 * (a + b + c + d);
  const v = [(mu - a) * tau, (mu - b) * tau, (mu - c) * tau, (mu - d) * tau];
  const h = homogeneousSymmetricPoly(v, 20);
  let sum = 0.0;
  for (let m = 0; m <= 20; m++) {
    sum += h[m]! / FACTORIALS[m + 3]!;
  }
  return tau * tau * tau * Math.exp(-mu * tau) * Math.max(0.0, sum);
}

/**
 * Unit-area hypoexponential transit PDF g_n(tau | rates) >= 0.
 * Satisfies integral_0^infinity g_n(tau) d(tau) === 1.0 for ALL positive rate vectors of length 1..4!
 * Consequently, C(tau) = (ActiveDoseMg * F / CL_Lh) * g_n(tau) guarantees exact physical mass conservation
 * for all F in [0, 1] without any artificial clearance rescaling.
 */
export function unitHypoexponentialKernel(ratesPerHour: readonly number[], tauHours: number): number {
  if (tauHours <= 0 || ratesPerHour.length === 0) return 0.0;
  switch (ratesPerHour.length) {
    case 1: {
      const k1 = ratesPerHour[0]!;
      return k1 * Math.exp(-k1 * tauHours);
    }
    case 2: {
      const k1 = ratesPerHour[0]!;
      const k2 = ratesPerHour[1]!;
      return k1 * k2 * expDivDiff1(k1, k2, tauHours);
    }
    case 3: {
      const k1 = ratesPerHour[0]!;
      const k2 = ratesPerHour[1]!;
      const k3 = ratesPerHour[2]!;
      return k1 * k2 * k3 * expDivDiff2(k1, k2, k3, tauHours);
    }
    case 4: {
      const k1 = ratesPerHour[0]!;
      const k2 = ratesPerHour[1]!;
      const k3 = ratesPerHour[2]!;
      const k4 = ratesPerHour[3]!;
      return k1 * k2 * k3 * k4 * expDivDiff3(k1, k2, k3, k4, tauHours);
    }
    default:
      throw new Error(`Unsupported cascade length: ${ratesPerHour.length}`);
  }
}

// ============================================================================
// 4. Physiologically Grounded Parameter Tables & Modifiers
// ============================================================================

interface InjectableEsterSpec {
  readonly bioavailability: number; // Strictly in (0, 1] — never > 1.0!
  readonly fastFraction: number;
  readonly kDepotFast: number;
  readonly kDepotSlow: number;
  readonly kLymphatic: number;
  readonly kHydrolysis: number;
  readonly defaultVehicle: DepotVehicle;
}

const E2_INJECTABLE_SPECS: Readonly<Record<'EB' | 'EV' | 'EC' | 'EEn' | 'EU', InjectableEsterSpec>> = {
  EB: {
    bioavailability: 0.84,
    fastFraction: 0.88,
    kDepotFast: 0.140,
    kDepotSlow: 0.095,
    kLymphatic: 0.044,
    kHydrolysis: 0.110,
    defaultVehicle: 'sesame_oil',
  },
  EV: {
    bioavailability: 0.76,
    fastFraction: 0.34,
    kDepotFast: 0.0195,
    kDepotSlow: 0.0096,
    kLymphatic: 0.041,
    kHydrolysis: 0.068,
    defaultVehicle: 'sesame_oil',
  },
  EC: {
    bioavailability: 0.80,
    fastFraction: 0.23,
    kDepotFast: 0.0051,
    kDepotSlow: 0.0045,
    kLymphatic: 0.041,
    kHydrolysis: 0.045,
    defaultVehicle: 'cottonseed_oil',
  },
  EEn: {
    bioavailability: 0.80,
    fastFraction: 0.95,
    kDepotFast: 0.0050,
    kDepotSlow: 0.0010,
    kLymphatic: 0.041,
    kHydrolysis: 0.015,
    defaultVehicle: 'sesame_oil',
  },
  EU: {
    bioavailability: 0.72,
    fastFraction: 0.12,
    kDepotFast: 0.0038,
    kDepotSlow: 0.00135,
    kLymphatic: 0.038,
    kHydrolysis: 0.012,
    defaultVehicle: 'castor_oil',
  },
};

const T_INJECTABLE_SPECS: Readonly<Record<'TC' | 'TE' | 'TU', InjectableEsterSpec>> = {
  TC: {
    bioavailability: 0.82,
    fastFraction: 0.35,
    kDepotFast: 0.024,
    kDepotSlow: 0.0052,
    kLymphatic: 0.036,
    kHydrolysis: 0.18,
    defaultVehicle: 'cottonseed_oil',
  },
  TE: {
    bioavailability: 0.82,
    fastFraction: 0.40,
    kDepotFast: 0.032,
    kDepotSlow: 0.0078,
    kLymphatic: 0.036,
    kHydrolysis: 0.20,
    defaultVehicle: 'sesame_oil',
  },
  TU: {
    bioavailability: 0.78,
    fastFraction: 0.10,
    kDepotFast: 0.0042,
    kDepotSlow: 0.00062,
    kLymphatic: 0.035,
    kHydrolysis: 0.038,
    defaultVehicle: 'castor_oil',
  },
};

/**
 * Oil-depot disappearance & partition release multiplier relative to reference oil.
 * Grounded in Larsen et al. 2001 / Larsen & Larsen 2009 (AAPS J., PMC2782087): oil disappearance
 * half-life (Viscoleo/MCT 14d vs Castor 20d / Sesame 23d) + interfacial spreading govern k1,
 * rather than naive 1/viscosity Stokes-Einstein scaling.
 */
function vehicleRateFactor(actual: DepotVehicle, reference: DepotVehicle): number {
  const table: Readonly<Record<DepotVehicle, number>> = {
    castor_oil: 0.74,                // Ricinoleic hydroxyl H-bonding + slow tissue clearance
    olive_oil: 0.95,
    cottonseed_oil: 0.98,
    sesame_oil: 1.00,
    grapeseed_oil: 1.10,
    peanut_sunflower_oil: 1.16,      // Oriowo 1980 arachis / commercial sunflower
    mct_oil: 1.58,                   // Miglyol 812 / Viscoleo (14d depot clearance, spikier curve)
    ethyl_oleate: 1.88,              // Ultra-low viscosity (3.9 cP) monoester -> wide fascicle sheet spreading
    aqueous_microcrystal: 1.00,      // Handled by dedicated Noyes-Whitney crystal lattice table
    aqueous_cyclodextrin: 1.00,      // Handled by dedicated HPbetaCD rapid dissociation branch
    aqueous_micellar_emulsion: 1.00, // Handled by dedicated Tween-80/PG micellar burst branch
  };
  return table[actual] / table[reference];
}

/**
 * Aqueous microcrystalline suspension parameters governed by crystal lattice melting point (Tm),
 * aqueous saturation solubility (Cs), and Noyes-Whitney specific surface area (1 / d50):
 * - EB (Tm ~195 C, Cs = 0.4 mg/L, Agofollin Depot): dense crystal lattice dissolves MUCH slower than EB in oil
 *   (duration 16-21 days vs 4-6 days in oil; Kuhl 2005 / TFS Aqueous Suspensions)!
 * - E2 unesterified (Tm ~178 C, Cs = 3.9 mg/L, Aquadiol): 2-7 day micropellet depot vs <1d in oil.
 * - EC (Tm ~152 C, Cyclofem/Lunelle): Tmax ~1.2-1.6 d, terminal t1/2 = 5.1 d.
 * - EV (Tm ~144 C): intermediate crystalline stability.
 * - EEn (Tm ~94-96 C): low melting point -> weaker crystal lattice, faster/more variable dissolution & oiling-out risk.
 */
interface AqueousCrystalSpec {
  readonly bioavailability: number;
  readonly fastFraction: number;
  readonly kDissFast: number; // h^-1 at reference d50 = 25 um
  readonly kDissSlow: number; // h^-1 at reference d50 = 25 um
  readonly kHydrolysis: number;
}

const E2_AQUEOUS_CRYSTAL_SPECS: Readonly<Record<'E2' | 'EB' | 'EV' | 'EC' | 'EEn' | 'EU', AqueousCrystalSpec>> = {
  E2:  { bioavailability: 0.84, fastFraction: 0.38, kDissFast: 0.085, kDissSlow: 0.0240, kHydrolysis: 4.50 },
  EB:  { bioavailability: 0.82, fastFraction: 0.16, kDissFast: 0.032, kDissSlow: 0.0056, kHydrolysis: 0.11 }, // t1/2 ~5.1d (16-21d duration!)
  EV:  { bioavailability: 0.80, fastFraction: 0.24, kDissFast: 0.055, kDissSlow: 0.0095, kHydrolysis: 0.07 },
  EC:  { bioavailability: 0.80, fastFraction: 0.22, kDissFast: 0.068, kDissSlow: 0.0058, kHydrolysis: 0.055 }, // Cyclofem anchor
  EEn: { bioavailability: 0.78, fastFraction: 0.30, kDissFast: 0.048, kDissSlow: 0.0078, kHydrolysis: 0.022 }, // Low MP 95C -> faster burst than EEn oil!
  EU:  { bioavailability: 0.70, fastFraction: 0.35, kDissFast: 0.035, kDissSlow: 0.0045, kHydrolysis: 0.015 },
};

function sitePerfusionFactor(site: InjectionSite | undefined, route: AdministrationRoute): number {
  const effectiveSite = site ?? (route === 'injection_sc' ? 'abdominal_sc' : 'gluteal');
  switch (effectiveSite) {
    case 'deltoid':
      return 1.22;
    case 'vastus_lateralis':
      return 1.08;
    case 'gluteal':
      return 1.00;
    case 'abdominal_sc':
      return 0.86;
  }
}

function depotVolumeFactor(volumeMl: number | undefined, refVolumeMl = 0.5): number {
  if (!volumeMl || volumeMl <= 0) return 1.0;
  const raw = Math.pow(volumeMl / refVolumeMl, -0.22);
  return Math.min(1.35, Math.max(0.70, raw));
}

export function transdermalGelBioavailability(
  baseBioavailability: number,
  activeDoseMg: number,
  event: DoseEvent,
): { readonly effectiveF: number; readonly kAbsPerHour: number } {
  const site = event.skinSite ?? 'forearm';
  const baseType: TransdermalVehicleBase = event.transdermalBase ?? 'hydroalcoholic_carbomer';

  const siteMultiplier: Readonly<Record<SkinApplicationSite, number>> = {
    forearm: 1.00,
    abdomen: 0.90,
    thigh: 0.96,
    axilla: 1.75,
    scrotal_genital: 4.80,
  };

  // Vehicle & penetration enhancer multipliers grounded in human clinical & IVPT studies:
  // - PG gel (Divigel/Estreva 0.1%): ~1.18x over plain Carbomer gel
  // - IPM (AndroGel / compounded IPM+EtOH): persistent non-volatile SC lipid fluidizer (~1.55x)
  // - Terpenes/Oleic acid (d-limonene / niaouli / cineole / Fortesta): strong SC lamellar disruptor (~1.85x in vivo)
  // - Transcutol P (DEGEE): high solvency prevents crystallization + builds intracutaneous SC depot (~1.12x, slower ka)
  // - Cream emulsion (VersaBase/Pentravan o/w): 7x lower peak flux in IVPT (PMC12030386), delayed Tmax, ~0.68x F
  // - Octisalate spray (Lenzetto 1.7% SmPC): ~0.35x F per mg vs Divigel (Cavg 11.6 vs 39 pg/mL/mg), slow 18h Tmax
  const baseEnhancerMult: Readonly<Record<TransdermalVehicleBase, number>> = {
    hydroalcoholic_carbomer: 1.00,
    propylene_glycol_gel: 1.18,
    ipm_enhanced_gel: 1.55,
    terpene_oleic_gel: 1.85,
    transcutol_gel: 1.12,
    cream_emulsion: 0.68,
    octisalate_spray: 0.36,
  };

  const baseKaMap: Readonly<Record<TransdermalVehicleBase, number>> = {
    hydroalcoholic_carbomer: 0.040,
    propylene_glycol_gel: 0.046,
    ipm_enhanced_gel: 0.052,
    terpene_oleic_gel: 0.060,
    transcutol_gel: 0.032,
    cream_emulsion: 0.021,   // Slow partition out of emulsion oil droplets (Tmax ~6-10h)
    octisalate_spray: 0.026, // Deep SC octisalate depot (Lenzetto Tmax ~18-20h, >7d washout)
  };

  // Higuchi flash-evaporation crystallization penalty (PMC6311647):
  // High-strength custom gels (>0.2% w/w, e.g. 0.5-1.0% DIY hand-sanitizer gels) without a non-volatile
  // solubilizer (IPM, Transcutol, or PG) nucleate an inert white microcrystal crust as ethanol flashes off in <90s!
  let crystalPenalty = 1.0;
  if (event.gelConcentrationPct && event.gelConcentrationPct > 0.15) {
    const excessRatio = event.gelConcentrationPct / 0.15;
    if (baseType === 'hydroalcoholic_carbomer') {
      crystalPenalty = Math.max(0.42, Math.pow(excessRatio, -0.45));
    } else if (baseType === 'propylene_glycol_gel') {
      crystalPenalty = Math.max(0.62, Math.pow(excessRatio, -0.22));
    } else if (baseType === 'ipm_enhanced_gel' || baseType === 'terpene_oleic_gel' || baseType === 'transcutol_gel') {
      crystalPenalty = Math.max(0.80, Math.pow(excessRatio, -0.10));
    }
  }

  let areaFactor = 1.0;
  if (event.areaCm2 && event.areaCm2 > 0 && activeDoseMg > 0) {
    const densityMgPerCm2 = activeDoseMg / event.areaCm2;
    const optDensity = 0.005;
    if (densityMgPerCm2 > optDensity) {
      areaFactor = 1.0 / (1.0 + 0.45 * Math.log1p((densityMgPerCm2 - optDensity) / optDensity));
    } else {
      const spreadRatio = optDensity / Math.max(densityMgPerCm2, 1e-5);
      areaFactor = Math.max(0.50, Math.pow(spreadRatio, -0.42));
    }
  }

  let washFactor = 1.0;
  if (event.washAfterHours !== undefined && event.washAfterHours >= 0) {
    washFactor = 1.0 - Math.exp(-2.52 * event.washAfterHours);
  }

  let coAppFactor = 1.0;
  if (event.coApplication === 'chemical_sunscreen') {
    // Divigel NDA: +25% on gel; Lenzetto SmPC notes -10% when applied 1h post octisalate spray
    coAppFactor = baseType === 'octisalate_spray' ? 0.90 : 1.25;
  } else if (event.coApplication === 'occlusive_moisturizer') {
    coAppFactor = 1.30;
  }

  const effectiveF = Math.min(
    0.78,
    baseBioavailability *
      baseEnhancerMult[baseType] *
      crystalPenalty *
      siteMultiplier[site] *
      areaFactor *
      washFactor *
      coAppFactor,
  );
  const kAbsPerHour = baseKaMap[baseType] * (site === 'scrotal_genital' ? 1.45 : 1.0);
  return { effectiveF, kAbsPerHour };
}

export function sublingualMucosalFraction(
  holdMinutes = 10.0,
  salivaFlow: 'low' | 'normal' | 'high' = 'normal',
  isBuccal = false,
): number {
  const clampedMin = Math.max(0.5, Math.min(45.0, holdMinutes));
  const flowSwallowMultiplier = salivaFlow === 'high' ? 1.45 : salivaFlow === 'low' ? 0.75 : 1.0;
  const maxTheta = isBuccal ? 0.145 : 0.125;
  const halfSatMin = (isBuccal ? 14.0 : 9.2) * flowSwallowMultiplier;
  return maxTheta * (1.0 - Math.exp(-Math.LN2 * (clampedMin / halfSatMin)));
}

// ============================================================================
// 5. Simultaneous Multi-Ligand SHBG + Albumin Binding (Vermeulen 1999)
// ============================================================================

export interface MultiLigandBindingResult {
  readonly freeE2PgMl: number;
  readonly freeE2Pct: number;
  readonly nonShbgE2Fraction: number;
  readonly freeTNgDl: number;
  readonly freeTPct: number;
}

export function solveCompetitiveSteroidBinding(
  totalE2PgMl: number,
  totalTNgDl: number,
  shbgNmolL: number,
  albuminGL = 43.0,
  dhtSuppressionPct = 0.0,
): MultiLigandBindingResult {
  const e2TotalMol = (Math.max(0.0, totalE2PgMl) * 1e-9) / MOLECULAR_WEIGHTS.E2;
  const tTotalMol = (Math.max(0.0, totalTNgDl) * 1e-8) / MOLECULAR_WEIGHTS.T;
  const dhtTotalMol = tTotalMol * 0.085 * (1.0 - Math.min(0.98, Math.max(0.0, dhtSuppressionPct / 100.0)));

  const sTotalMol = Math.max(1.0, shbgNmolL) * 1e-9;
  const albMol = Math.max(20.0, albuminGL) / 66500.0;

  const kSE2 = 0.68e9;
  const kST = 1.60e9;
  const kSDht = 5.50e9;

  const cAlbE2 = 1.0 + 4.21e4 * albMol;
  const cAlbT = 1.0 + 4.06e4 * albMol;
  const cAlbDht = 1.0 + 3.60e4 * albMol;

  let lo = 0.0;
  let hi = sTotalMol;
  let s = 0.5 * sTotalMol;

  for (let iter = 0; iter < 32; iter++) {
    const dE2 = cAlbE2 + kSE2 * s;
    const dT = cAlbT + kST * s;
    const dDht = cAlbDht + kSDht * s;

    const occE2 = (kSE2 * e2TotalMol) / dE2;
    const occT = (kST * tTotalMol) / dT;
    const occDht = (kSDht * dhtTotalMol) / dDht;

    const fVal = s * (1.0 + occE2 + occT + occDht) - sTotalMol;
    if (Math.abs(fVal) <= 1e-15 * sTotalMol) break;

    if (fVal < 0) lo = s;
    else hi = s;

    const dfVal =
      1.0 +
      (cAlbE2 * occE2) / dE2 +
      (cAlbT * occT) / dT +
      (cAlbDht * occDht) / dDht;

    const nextS = s - fVal / dfVal;
    if (nextS > lo && nextS < hi) {
      s = nextS;
    } else {
      s = 0.5 * (lo + hi);
    }
  }

  const freeE2Fraction = 1.0 / (cAlbE2 + kSE2 * s);
  const nonShbgE2Fraction = cAlbE2 * freeE2Fraction;
  const freeTFraction = 1.0 / (cAlbT + kST * s);

  return {
    freeE2PgMl: totalE2PgMl * freeE2Fraction,
    freeE2Pct: freeE2Fraction * 100.0,
    nonShbgE2Fraction,
    freeTNgDl: totalTNgDl * freeTFraction,
    freeTPct: freeTFraction * 100.0,
  };
}

// ============================================================================
// 6. Multi-Drug Analytical & Nonlinear RK4 Evaluation Engine
// ============================================================================

interface PatchWindow {
  readonly event: DoseEvent;
  readonly removeTimeHours: number;
}

function pairPatchWindows(events: readonly DoseEvent[]): ReadonlyMap<string, PatchWindow> {
  const applyQueue: DoseEvent[] = [];
  const byExplicitId = new Map<string, DoseEvent>();
  const removeMap = new Map<string, number>();

  const sorted = [...events].sort((a, b) => a.timeHours - b.timeHours);
  for (const ev of sorted) {
    if (ev.route === 'transdermal_patch') {
      applyQueue.push(ev);
      if (ev.patchId) byExplicitId.set(ev.patchId, ev);
    } else if (ev.route === 'patch_remove') {
      if (ev.patchId && byExplicitId.has(ev.patchId)) {
        const target = byExplicitId.get(ev.patchId)!;
        if (!removeMap.has(target.id) && ev.timeHours > target.timeHours) {
          removeMap.set(target.id, ev.timeHours);
          byExplicitId.delete(ev.patchId);
          const idx = applyQueue.findIndex((x) => x.id === target.id);
          if (idx >= 0) applyQueue.splice(idx, 1);
          continue;
        }
      }
      const wantT = ev.compound === 'T' || ev.compound === 'TC' || ev.compound === 'TE' || ev.compound === 'TU';
      const idx = applyQueue.findIndex((cand) => {
        const candT = cand.compound === 'T' || cand.compound === 'TC' || cand.compound === 'TE' || cand.compound === 'TU';
        return candT === wantT && ev.timeHours > cand.timeHours;
      });
      if (idx >= 0) {
        const matched = applyQueue[idx]!;
        removeMap.set(matched.id, ev.timeHours);
        applyQueue.splice(idx, 1);
      }
    }
  }

  const out = new Map<string, PatchWindow>();
  for (const ev of sorted) {
    if (ev.route === 'transdermal_patch') {
      const rem = removeMap.get(ev.id) ?? (ev.timeHours + 192.0);
      out.set(ev.id, { event: ev, removeTimeHours: Math.max(ev.timeHours + 0.5, rem) });
    }
  }
  return out;
}

export function classifyE2RouteBucket(ev: DoseEvent): CalibrationRouteBucket | null {
  const isE2 = ev.compound === 'E2' || ev.compound === 'EB' || ev.compound === 'EV' || ev.compound === 'EC' || ev.compound === 'EEn' || ev.compound === 'EU';
  if (!isE2 || ev.route === 'patch_remove') return null;
  switch (ev.route) {
    case 'injection_im':
    case 'injection_sc':
      return (ev.vehicle === 'aqueous_microcrystal' ||
        ev.vehicle === 'aqueous_cyclodextrin' ||
        ev.vehicle === 'aqueous_micellar_emulsion')
        ? 'e2_injection_aqueous'
        : 'e2_injection_oil';
    case 'subcutaneous_pellet':
      return 'e2_pellet';
    case 'transdermal_patch':
      return 'e2_patch';
    case 'transdermal_gel':
      return 'e2_gel';
    case 'oral':
      return 'e2_oral';
    case 'sublingual':
    case 'buccal':
      return 'e2_sublingual';
    case 'rectal':
    case 'vaginal':
      return 'e2_suppository';
    default:
      return null;
  }
}

export interface E2EventContribution {
  readonly estradiolPgMl: number;
  readonly estronePgMl: number;
  readonly hepaticFirstPassPgMl: number;
}

export function evaluateEstrogenEventAt(
  ev: DoseEvent,
  tHours: number,
  profile: PatientProfile,
  patchWindows: ReadonlyMap<string, PatchWindow>,
  ampScale = 1.0,
  k1Scale = 1.0,
): E2EventContribution {
  const tau = tHours - ev.timeHours;
  if (tau <= 0 || ev.doseMg <= 0 || ev.route === 'patch_remove') {
    return { estradiolPgMl: 0, estronePgMl: 0, hepaticFirstPassPgMl: 0 };
  }

  const effBw = smoothWeightFloorKg(profile.bodyWeightKg);
  const clE2Lh = 64.0 * Math.pow(effBw / 70.0, 0.25);
  const kSys = 4.50;
  const activeDoseMg = ev.doseMg * activeMassFactor(ev.compound);
  const unitScalePgMlHours = ((activeDoseMg * 1e6) / clE2Lh) * ampScale;

  if (ev.route === 'injection_im' || ev.route === 'injection_sc') {
    const eKey = ev.compound as 'E2' | 'EB' | 'EV' | 'EC' | 'EEn' | 'EU';

    // 1. Water-soluble Cyclodextrin Inclusion Complex (HPbetaCD / SBEbetaCD):
    // Zero solid depot! Dissociates rapidly upon interstitial dilution -> IV-like 1h peak & <24-36h crash (Prolutex NDA 208562)
    if (ev.vehicle === 'aqueous_cyclodextrin') {
      // Once free dissolved ester escapes HPbetaCD into blood without an oil/crystal depot, plasma esterases cleave rapidly
      const kHydBlood = eKey === 'E2' ? 4.50 : 0.68;
      const g = unitHypoexponentialKernel([1.65 * k1Scale, kHydBlood, 0.72, kSys], tau);
      const e2 = unitScalePgMlHours * 0.90 * g;
      return { estradiolPgMl: e2, estronePgMl: e2 * 0.35, hepaticFirstPassPgMl: 0 };
    }

    // 2. Surfactant / Micellar / Co-Solvent Aqueous Dispersion (Tween-80 / PG water dispersion of low-MP esters like EEn):
    // Micelle breakup causes a massive 55% rapid burst (Tmax ~4-8h) + 45% precipitated amorphous/oily droplet tail
    if (ev.vehicle === 'aqueous_micellar_emulsion') {
      const cSpec = E2_AQUEOUS_CRYSTAL_SPECS[eKey] ?? E2_AQUEOUS_CRYSTAL_SPECS.EEn;
      const gBurst = unitHypoexponentialKernel([0.32 * k1Scale, cSpec.kHydrolysis, kSys], tau);
      const gTail = unitHypoexponentialKernel([cSpec.kDissSlow * 1.35 * k1Scale, 0.045, cSpec.kHydrolysis, kSys], tau);
      const e2 = unitScalePgMlHours * 0.78 * (0.55 * gBurst + 0.45 * gTail);
      return { estradiolPgMl: e2, estronePgMl: e2 * 0.42, hepaticFirstPassPgMl: 0 };
    }

    // 3. True Microcrystalline Aqueous Suspension (Cyclofem EC, Agofollin Depot EB, Aquadiol E2, micronized EEn):
    // Noyes-Whitney surface dissolution scales inversely with crystal diameter d50 (default 25 um)
    if (ev.vehicle === 'aqueous_microcrystal') {
      const cSpec = E2_AQUEOUS_CRYSTAL_SPECS[eKey];
      if (!cSpec) return { estradiolPgMl: 0, estronePgMl: 0, hepaticFirstPassPgMl: 0 };
      const d50Um = Math.min(200.0, Math.max(5.0, ev.crystalParticleUm ?? 25.0));
      const sizeFactor = Math.pow(25.0 / d50Um, 0.82) * k1Scale;
      const g =
        cSpec.fastFraction * unitHypoexponentialKernel([cSpec.kDissFast * sizeFactor, 0.045, cSpec.kHydrolysis, kSys], tau) +
        (1.0 - cSpec.fastFraction) * unitHypoexponentialKernel([cSpec.kDissSlow * sizeFactor, 0.045, cSpec.kHydrolysis, kSys], tau);
      const e2 = unitScalePgMlHours * cSpec.bioavailability * g;
      return { estradiolPgMl: e2, estronePgMl: e2 * 0.42, hepaticFirstPassPgMl: 0 };
    }

    // 4. Unesterified E2 in oil solution: rapid oil-to-water escape (<24-36h duration, TFS Aqueous Suspensions)
    if (eKey === 'E2') {
      const g = unitHypoexponentialKernel([0.16 * k1Scale, 0.08, kSys], tau);
      const e2 = unitScalePgMlHours * 0.85 * g;
      return { estradiolPgMl: e2, estronePgMl: e2 * 0.40, hepaticFirstPassPgMl: 0 };
    }

    // 5. Esterified Oil Depot (Castor / Sesame / Cottonseed / Grapeseed / Olive / MCT / Ethyl Oleate + BB% / BA%):
    const spec = E2_INJECTABLE_SPECS[eKey];
    if (!spec) return { estradiolPgMl: 0, estronePgMl: 0, hepaticFirstPassPgMl: 0 };

    const veh = ev.vehicle ?? spec.defaultVehicle;
    const derivedVolMl =
      ev.injectionVolumeMl ??
      (ev.concentrationMgMl && ev.concentrationMgMl > 0 ? ev.doseMg / ev.concentrationMgMl : undefined);

    const mod =
      vehicleRateFactor(veh, spec.defaultVehicle) *
      sitePerfusionFactor(ev.injectionSite, ev.route) *
      depotVolumeFactor(derivedVolMl, 0.5) *
      k1Scale;

    const ba = Math.min(0.20, Math.max(0.0, ev.benzylAlcoholFraction ?? 0.02));
    const bb = Math.min(0.50, Math.max(0.0, ev.benzylBenzoateFraction ?? 0.10));
    const cosolventBoost = 1.0 + 1.8 * Math.max(0, ba - 0.02) + 0.55 * Math.max(0, bb - 0.10);
    const fastFrac = Math.min(0.96, spec.fastFraction * Math.min(1.35, cosolventBoost));

    // High-conc (>=35 mg/mL) + high-BB (>=25%) neat-oil supersaturation slowing on slow tail after 52h co-solvent efflux
    const concMgMl = ev.concentrationMgMl ?? (derivedVolMl && derivedVolMl > 0 ? ev.doseMg / derivedVolMl : 10.0);
    const postWashoutPrecipSlowing = (concMgMl >= 35.0 && bb >= 0.25) ? 0.84 : 1.0;

    const k1Fast = spec.kDepotFast * mod * cosolventBoost;
    const k1Slow = spec.kDepotSlow * mod * postWashoutPrecipSlowing;

    const gFast = unitHypoexponentialKernel([k1Fast, spec.kLymphatic, spec.kHydrolysis, kSys], tau);
    const gSlow = unitHypoexponentialKernel([k1Slow, spec.kLymphatic, spec.kHydrolysis, kSys], tau);
    const e2 = unitScalePgMlHours * spec.bioavailability * (fastFrac * gFast + (1.0 - fastFrac) * gSlow);
    return { estradiolPgMl: e2, estronePgMl: e2 * 0.40, hepaticFirstPassPgMl: 0 };
  }

  if (ev.route === 'oral') {
    const fOral = ev.withFood ? 0.044 : 0.038;
    const kGut = ev.compound === 'EV' ? 0.65 : 0.85;
    const kE1sPool = (Math.LN2 / 15.4) * k1Scale;
    const g = unitHypoexponentialKernel([kGut, kE1sPool, kSys], tau);
    const e2 = unitScalePgMlHours * fOral * g;
    return { estradiolPgMl: e2, estronePgMl: e2 * 5.2, hepaticFirstPassPgMl: e2 };
  }

  if (ev.route === 'sublingual' || ev.route === 'buccal') {
    const theta = sublingualMucosalFraction(
      ev.sublingualHoldMinutes ?? 10.0,
      ev.salivaFlow ?? 'normal',
      ev.route === 'buccal',
    );
    const kMucosalAbs = 1.85 * k1Scale;
    const kMucosalDist = 1.15;
    const gMucosal = unitHypoexponentialKernel([kMucosalAbs, kMucosalDist, kSys], tau);

    const fSwallowed = 0.038;
    const gSwallowed = unitHypoexponentialKernel([0.75, 0.045, kSys], tau);

    const e2Mucosal = unitScalePgMlHours * theta * gMucosal;
    const e2Swallowed = unitScalePgMlHours * (1.0 - theta) * fSwallowed * gSwallowed;
    const totalE2 = e2Mucosal + e2Swallowed;
    const totalE1 = e2Mucosal * 0.45 + e2Swallowed * 5.2;
    return { estradiolPgMl: totalE2, estronePgMl: totalE1, hepaticFirstPassPgMl: e2Swallowed };
  }

  if (ev.route === 'transdermal_gel') {
    const { effectiveF, kAbsPerHour } = transdermalGelBioavailability(0.062, activeDoseMg, ev);
    const g = unitHypoexponentialKernel([kAbsPerHour * k1Scale, 0.38, kSys], tau);
    const e2 = unitScalePgMlHours * effectiveF * g;
    return { estradiolPgMl: e2, estronePgMl: e2 * 0.55, hepaticFirstPassPgMl: 0 };
  }

  if (ev.route === 'transdermal_patch') {
    const win = patchWindows.get(ev.id);
    const wearHours = win ? win.removeTimeHours - ev.timeHours : 168.0;
    const kPostRemove = 0.41;
    const siteMult = ev.skinSite === 'scrotal_genital' ? 4.6 : 1.0;

    if (ev.patchReleaseUgPerDay && ev.patchReleaseUgPerDay > 0) {
      const rateMgPerHour = (ev.patchReleaseUgPerDay / 24000.0) * siteMult * ampScale;
      const steadyPgMl = (rateMgPerHour * 1e6) / clE2Lh;
      let e2: number;
      if (tau <= wearHours) {
        e2 = steadyPgMl * (1.0 - Math.exp(-kPostRemove * tau));
      } else {
        const atRemoval = steadyPgMl * (1.0 - Math.exp(-kPostRemove * wearHours));
        e2 = atRemoval * Math.exp(-kPostRemove * (tau - wearHours));
      }
      return { estradiolPgMl: e2, estronePgMl: e2 * 0.50, hepaticFirstPassPgMl: 0 };
    }
    const g = unitHypoexponentialKernel([0.0042 * k1Scale, kPostRemove, kSys], Math.min(tau, wearHours));
    const tail = tau > wearHours ? Math.exp(-kPostRemove * (tau - wearHours)) : 1.0;
    const e2 = unitScalePgMlHours * 0.14 * siteMult * g * tail;
    return { estradiolPgMl: e2, estronePgMl: e2 * 0.50, hepaticFirstPassPgMl: 0 };
  }

  if (ev.route === 'subcutaneous_pellet') {
    const g = unitHypoexponentialKernel([0.00024 * k1Scale, 0.08, kSys], tau);
    const e2 = unitScalePgMlHours * 0.88 * g;
    return { estradiolPgMl: e2, estronePgMl: e2 * 0.45, hepaticFirstPassPgMl: 0 };
  }

  if (ev.route === 'rectal' || ev.route === 'vaginal') {
    // Grounded in Lauritzen 1986 (1 mg rectal E2 -> +620 pg/mL @ 3h, E2:E1 ~ 5:1) & Estrace/Vagifem PK:
    // Suppository base governs melting/dissolution & oil->mucus partitioning; mucosal saturation compresses doses >0.5mg
    const sBase: SuppositoryBase = ev.suppositoryBase ?? 'hard_fat_witepsol';
    const baseSpec: Readonly<Record<SuppositoryBase, { readonly ka: number; readonly ke: number; readonly fa: number }>> = {
      peg_macrogol:        { ka: 1.05, ke: Math.LN2 / 3.4, fa: 0.58 }, // Rapid hydrophilic dissolution
      hard_fat_witepsol:   { ka: 0.68, ke: Math.LN2 / 3.9, fa: 0.55 }, // Standard Witepsol pessary (Lauritzen 1986 Tmax ~3.0h, Cmax ~620 pg/mL)
      cocoa_butter:        { ka: 0.48, ke: Math.LN2 / 5.2, fa: 0.50 }, // Slower lipid-film partition
      oil_softgel_capsule: { ka: 0.44, ke: Math.LN2 / 5.0, fa: 0.48 }, // Capsule rupture + oil-droplet wetting
      emulsifying_fat:     { ka: 0.32, ke: Math.LN2 / 7.5, fa: 0.40 }, // Massa estarinum prolonged release
    };
    const b = baseSpec[sBase];
    const lining: MucosalLiningType = ev.mucosalLining ?? 'native_mucosa';

    // Mucosal surface transport sub-linearity above 0.5 mg (Estrace 0.5 mg vs 1.0 mg saturation; Mircioiu 1998)
    const satExp = ev.route === 'vaginal' ? -0.42 : -0.22;
    const doseSat = activeDoseMg <= 0.5 ? 1.0 : Math.pow(activeDoseMg / 0.5, satExp);

    // de Boer et al. 1982 venous bypass: F_eff = F_a * [f_sys + (1 - f_sys) * F_hepatic]
    const fHepatic = 0.04;
    let fSys = 0.92; // Native vaginal venous plexus drains overwhelmingly to internal iliac -> IVC
    if (ev.route === 'rectal') {
      fSys = ev.rectalDepth === 'upper_portal' ? 0.26 : 0.74;
    } else if (lining === 'colonic_lining') {
      fSys = 0.45; // Mobilized colonic segment retains mesenteric portal drainage
    }

    // Keratinized lining behaves like thin-SC high-permeability transdermal skin rather than raw mucosa
    const kaEff = (lining === 'keratinized_lining' ? 0.14 : b.ka) * k1Scale;
    const keEff = lining === 'keratinized_lining' ? Math.LN2 / 11.0 : b.ke;
    const faEff = (lining === 'keratinized_lining' ? 0.28 : b.fa) * doseSat;

    const systemicShare = faEff * fSys;
    const portalShare = faEff * (1.0 - fSys) * fHepatic;
    const totalF = Math.min(0.85, systemicShare + portalShare);

    // Optional retention truncation (expulsion/defecation at retentionHours)
    let g: number;
    if (ev.retentionHours !== undefined && ev.retentionHours > 0 && tau > ev.retentionHours) {
      const gAtExpulsion = unitHypoexponentialKernel([kaEff, keEff, kSys], ev.retentionHours);
      g = gAtExpulsion * Math.exp(-keEff * (tau - ev.retentionHours));
    } else {
      g = unitHypoexponentialKernel([kaEff, keEff, kSys], tau);
    }

    const e2 = unitScalePgMlHours * totalF * g;
    const hepE2 = unitScalePgMlHours * portalShare * g;
    // Lauritzen 1986: peripheral caval E1/E2 ~ 0.14 + hepatic portal spillover 5.2 -> net rectal E2:E1 ~ 4.8-5.0
    const e1 = (e2 - hepE2) * 0.14 + hepE2 * 5.2;
    return { estradiolPgMl: e2, estronePgMl: e1, hepaticFirstPassPgMl: hepE2 };
  }

  return { estradiolPgMl: 0, estronePgMl: 0, hepaticFirstPassPgMl: 0 };
}

function evaluateTestosteroneEventAt(
  ev: DoseEvent,
  tHours: number,
  profile: PatientProfile,
  patchWindows: ReadonlyMap<string, PatchWindow>,
): number {
  const isT = ev.compound === 'T' || ev.compound === 'TC' || ev.compound === 'TE' || ev.compound === 'TU';
  const tau = tHours - ev.timeHours;
  if (!isT || tau <= 0 || ev.doseMg <= 0 || ev.route === 'patch_remove') return 0.0;

  const effBw = smoothWeightFloorKg(profile.bodyWeightKg);
  const clTLh = 34.0 * Math.pow(effBw / 70.0, 0.75);
  const activeDoseMg = ev.doseMg * activeMassFactor(ev.compound);
  const unitScaleNgDlHours = (activeDoseMg * 1e5) / clTLh;
  const kSys = 3.2;

  if (ev.route === 'injection_im' || ev.route === 'injection_sc') {
    if (ev.vehicle === 'aqueous_cyclodextrin') {
      const kHydT = ev.compound === 'T' ? 4.50 : 0.72;
      return unitScaleNgDlHours * 0.90 * unitHypoexponentialKernel([1.65, kHydT, 0.75, kSys], tau);
    }
    if (ev.vehicle === 'aqueous_microcrystal' || ev.vehicle === 'aqueous_micellar_emulsion' || ev.compound === 'T') {
      // Unesterified T suspension (Aquaviron / Sinkula 1978 crystal size scaling) or aqueous ester crystal dispersion
      const d50Um = Math.min(200.0, Math.max(5.0, ev.crystalParticleUm ?? 35.0));
      const sizeMod = Math.pow(35.0 / d50Um, 0.82);
      const isMicellar = ev.vehicle === 'aqueous_micellar_emulsion';
      const fastF = isMicellar ? 0.55 : 0.28;
      const kFast = (isMicellar ? 0.30 : 0.055) * sizeMod;
      const kSlow = (ev.compound === 'T' ? 0.016 : 0.0085) * sizeMod;
      const g =
        fastF * unitHypoexponentialKernel([kFast, 0.05, 0.35, kSys], tau) +
        (1.0 - fastF) * unitHypoexponentialKernel([kSlow, 0.05, 0.35, kSys], tau);
      return unitScaleNgDlHours * 0.82 * g;
    }
    const spec = T_INJECTABLE_SPECS[ev.compound as 'TC' | 'TE' | 'TU'];
    const veh = ev.vehicle ?? spec.defaultVehicle;
    const derivedVolMl =
      ev.injectionVolumeMl ??
      (ev.concentrationMgMl && ev.concentrationMgMl > 0 ? ev.doseMg / ev.concentrationMgMl : undefined);
    const scFactor = ev.route === 'injection_sc' ? 0.62 : 1.0;
    const ba = Math.min(0.20, Math.max(0.0, ev.benzylAlcoholFraction ?? 0.02));
    const bb = Math.min(0.50, Math.max(0.0, ev.benzylBenzoateFraction ?? 0.15));
    const cosolventBoost = 1.0 + 1.5 * Math.max(0, ba - 0.02) + 0.45 * Math.max(0, bb - 0.15);
    const mod =
      vehicleRateFactor(veh, spec.defaultVehicle) *
      sitePerfusionFactor(ev.injectionSite, ev.route) *
      depotVolumeFactor(derivedVolMl, 1.0) *
      scFactor;
    const fastF = Math.min(0.95, spec.fastFraction * Math.min(1.30, cosolventBoost));
    const g =
      fastF * unitHypoexponentialKernel([spec.kDepotFast * mod * cosolventBoost, spec.kLymphatic, spec.kHydrolysis, kSys], tau) +
      (1.0 - fastF) * unitHypoexponentialKernel([spec.kDepotSlow * mod, spec.kLymphatic, spec.kHydrolysis, kSys], tau);
    return unitScaleNgDlHours * spec.bioavailability * g;
  }

  if (ev.route === 'oral' && ev.compound === 'TU') {
    const tauLag = tau - 2.0;
    if (tauLag <= 0) return 0.0;
    const fTu = ev.withFood !== false ? 0.068 : 0.018;
    const g = unitHypoexponentialKernel([0.55, 0.55, 0.55, 0.44], tauLag);
    return unitScaleNgDlHours * fTu * g;
  }

  if (ev.route === 'transdermal_gel') {
    const { effectiveF, kAbsPerHour } = transdermalGelBioavailability(0.10, activeDoseMg, ev);
    return unitScaleNgDlHours * effectiveF * unitHypoexponentialKernel([kAbsPerHour, 0.45, kSys], tau);
  }

  if (ev.route === 'transdermal_patch') {
    const win = patchWindows.get(ev.id);
    const wearHours = win ? win.removeTimeHours - ev.timeHours : 24.0;
    const kPost = 0.60;
    if (ev.patchReleaseUgPerDay && ev.patchReleaseUgPerDay > 0) {
      const rateMgH = ev.patchReleaseUgPerDay / 24000.0;
      const ss = (rateMgH * 1e5) / clTLh;
      return tau <= wearHours
        ? ss * (1.0 - Math.exp(-kPost * tau))
        : ss * (1.0 - Math.exp(-kPost * wearHours)) * Math.exp(-kPost * (tau - wearHours));
    }
    return 0.0;
  }

  if (ev.route === 'nasal' && ev.compound === 'T') {
    return unitScaleNgDlHours * 0.08 * unitHypoexponentialKernel([2.1, 0.65], tau);
  }

  if (ev.route === 'subcutaneous_pellet') {
    return unitScaleNgDlHours * 0.88 * unitHypoexponentialKernel([0.00030, 0.12, kSys], tau);
  }

  return 0.0;
}

// ============================================================================
// 7. Verified Anti-Androgen, Progestogen & GnRHa Evaluators
// ============================================================================

function evaluateCpaEventNgMl(ev: DoseEvent, tHours: number, bwScale075: number, bwScale100: number): number {
  if (ev.compound !== 'CPA' || ev.doseMg <= 0) return 0.0;
  const tau = tHours - ev.timeHours;
  if (tau <= 0) return 0.0;

  const clLh = 9.74 * bwScale075;

  if (ev.route === 'injection_im' || ev.route === 'injection_sc') {
    const fIm = 0.92;
    const g =
      0.35 * unitHypoexponentialKernel([0.028, Math.LN2 / 96.0], tau) +
      0.65 * unitHypoexponentialKernel([0.016, Math.LN2 / 104.0], tau);
    return ((ev.doseMg * fIm * 1e3) / clLh) * g;
  }

  const fOral = 0.88;
  const ka = 0.42 + 1.45 / (1.0 + ev.doseMg / 8.0);
  const alpha = Math.LN2 / 2.80;
  const beta = Math.LN2 / 43.9;

  const baseFastShare = 0.115 + 0.25 / (1.0 + ev.doseMg / 9.0);
  const aucFastShare = Math.min(0.45, baseFastShare * (bwScale075 / Math.max(0.5, bwScale100)));
  const aucSlowShare = Math.max(0.1, 1.0 - aucFastShare);

  const gBiphasic =
    aucFastShare * unitHypoexponentialKernel([ka, alpha], tau) +
    aucSlowShare * unitHypoexponentialKernel([ka, beta], tau);

  return ((ev.doseMg * fOral * 1e3) / clLh) * gBiphasic;
}

function evaluateBicalutamideEventNgMl(
  ev: DoseEvent,
  tHours: number,
  bwScale075: number,
  hepatic: PatientProfile['hepaticImpairment'],
): { readonly activeRNgMl: number; readonly inactiveSNgMl: number } {
  if (ev.compound !== 'BICA' || ev.doseMg <= 0) return { activeRNgMl: 0, inactiveSNgMl: 0 };
  const tau = tHours - ev.timeHours;
  if (tau <= 0) return { activeRNgMl: 0, inactiveSNgMl: 0 };

  const fRelDose = ev.doseMg <= 50.0 ? 1.0 : 1.0 / (1.0 + Math.pow((ev.doseMg - 50.0) / 190.0, 1.15));
  const enantiomerDoseMg = 0.5 * ev.doseMg * fRelDose;

  const hepaticFactor = hepatic === 'severe' ? (5.8 / 10.4) : hepatic === 'mild_moderate' ? 0.85 : 1.0;
  const clRLh = 0.320 * bwScale075 * hepaticFactor;
  const keR = (Math.LN2 / 139.2) * hepaticFactor;
  const kaR = 0.135;

  const clSLh = 24.0 * bwScale075;
  const keS = Math.LN2 / 22.0;
  const kaS = 0.45;

  const activeRNgMl = ((enantiomerDoseMg * 1e3) / clRLh) * unitHypoexponentialKernel([kaR, keR], tau);
  const inactiveSNgMl = ((enantiomerDoseMg * 1e3) / clSLh) * unitHypoexponentialKernel([kaS, keS], tau);
  return { activeRNgMl, inactiveSNgMl };
}

function evaluateSpironolactoneEventNgMl(
  ev: DoseEvent,
  tHours: number,
  effBwKg: number,
  bwScale075: number,
): { readonly parentNgMl: number; readonly tmsNgMl: number; readonly canrenoneNgMl: number; readonly activeEqNgMl: number } {
  if (ev.compound !== 'SPIRO' || ev.doseMg <= 0) {
    return { parentNgMl: 0, tmsNgMl: 0, canrenoneNgMl: 0, activeEqNgMl: 0 };
  }
  const tau = tHours - ev.timeHours;
  if (tau <= 0) return { parentNgMl: 0, tmsNgMl: 0, canrenoneNgMl: 0, activeEqNgMl: 0 };

  const foodMult = ev.withFood ? 1.95 : 1.00;
  const fBase = 0.62 * foodMult;
  const fAbs = Math.min(0.96, 0.50 * foodMult);

  const ka = 1.15;
  const kParent = Math.LN2 / 1.4;
  const vParentL = 2.81 * effBwKg;
  const clParentLh = kParent * vParentL;

  const parentNgMl = ((ev.doseMg * fAbs * 1e3) / clParentLh) * unitHypoexponentialKernel([ka, kParent], tau);

  const kTms = Math.LN2 / 13.8;
  const clTmsLh = kTms * (2.18 * 70.0) * bwScale075;
  const doseTmsMg = ev.doseMg * fBase * 0.741 * (388.56 / MOLECULAR_WEIGHTS.SPIRO);
  const tmsNgMl = ((doseTmsMg * 1e3) / clTmsLh) * unitHypoexponentialKernel([ka, kParent, kTms], tau);

  const kCan = Math.LN2 / 16.5;
  const clCanLh = kCan * (2.53 * 70.0) * bwScale075;
  const doseCanMg = ev.doseMg * fBase * 0.259 * (340.46 / MOLECULAR_WEIGHTS.SPIRO);
  const canrenoneNgMl = ((doseCanMg * 1e3) / clCanLh) * unitHypoexponentialKernel([ka, kParent, kCan], tau);

  const activeEqNgMl = 0.35 * parentNgMl + 1.00 * tmsNgMl + 0.65 * canrenoneNgMl;
  return { parentNgMl, tmsNgMl, canrenoneNgMl, activeEqNgMl };
}

function evaluateProgesteroneEvent(
  ev: DoseEvent,
  tHours: number,
  bwScale075: number,
): { readonly progesteroneNgMl: number; readonly allopregnanoloneIndex: number } {
  if (ev.compound !== 'P4' || ev.doseMg <= 0) return { progesteroneNgMl: 0, allopregnanoloneIndex: 0 };
  const tau = tHours - ev.timeHours;
  if (tau <= 0) return { progesteroneNgMl: 0, allopregnanoloneIndex: 0 };

  const clSysLh = 95.0 * bwScale075;

  if (ev.route === 'oral' || ev.route === 'sublingual') {
    if (ev.route === 'sublingual') {
      const g = unitHypoexponentialKernel([1.6, Math.LN2 / 6.5], tau);
      return { progesteroneNgMl: ((ev.doseMg * 0.08 * 1e3) / clSysLh) * g, allopregnanoloneIndex: 0.15 * g };
    }
    const foodMult = ev.withFood ? 2.40 : 1.00;
    const fOralTrue = 0.019 * foodMult;
    const gP4 = unitHypoexponentialKernel([1.25, Math.LN2 / 5.8], tau);
    const p4 = ((ev.doseMg * fOralTrue * 1e3) / clSysLh) * gP4;
    const alloIdx = (ev.doseMg / 100.0) * 12.0 * unitHypoexponentialKernel([1.1, Math.LN2 / 4.2], tau);
    return { progesteroneNgMl: p4, allopregnanoloneIndex: alloIdx };
  }

  if (ev.route === 'rectal' || ev.route === 'vaginal') {
    // Mircioiu et al. 1998 (PMID 9842982) + Chakmakjian 1987 (PMID 3612635) + Cyclogest/Utrogestan SmPC:
    // Non-linear mucosal saturation above 100 mg (AUC_200 / AUC_100 = 1.37 -> exponent -0.54 on F above 100 mg!)
    const doseSat = ev.doseMg <= 100.0 ? 1.0 : Math.pow(ev.doseMg / 100.0, -0.54);
    const sBase: SuppositoryBase = ev.suppositoryBase ?? (ev.route === 'rectal' ? 'oil_softgel_capsule' : 'hard_fat_witepsol');

    const p4BaseSpec: Readonly<Record<SuppositoryBase, { readonly ka: number; readonly tHalfH: number; readonly fa: number }>> = {
      peg_macrogol:        { ka: 0.85, tHalfH: 7.5,  fa: 0.30 },
      hard_fat_witepsol:   { ka: 0.62, tHalfH: 9.2,  fa: 0.28 }, // Cyclogest Tmax ~3.1h
      cocoa_butter:        { ka: 0.44, tHalfH: 9.8,  fa: 0.26 }, // Butyrum cacao Tmax ~4-6h, t1/2 9-10h
      oil_softgel_capsule: { ka: 0.52, tHalfH: 9.5,  fa: 0.27 }, // Punctured/wetted Utrogestan/Prometrium softgel
      emulsifying_fat:     { ka: 0.28, tHalfH: 14.0, fa: 0.20 }, // Massa estarinum t1/2 = 14h
    };
    const b = p4BaseSpec[sBase];
    const lining: MucosalLiningType = ev.mucosalLining ?? 'native_mucosa';
    const isVag = ev.route === 'vaginal';

    // Vaginal depot exhibits longer mucosal reservoir retention; rectal lower/middle has ~2x 0-8h AUC (Chakmakjian 1987)
    const kaEff = lining === 'keratinized_lining' ? 0.14 : (isVag ? b.ka * 0.55 : b.ka);
    const keEff = Math.LN2 / (isVag ? Math.max(13.5, b.tHalfH * 1.6) : b.tHalfH);
    const fSys = isVag ? (lining === 'colonic_lining' ? 0.48 : 0.92) : (ev.rectalDepth === 'upper_portal' ? 0.28 : 0.68);
    const fEff = b.fa * doseSat * (fSys + (1.0 - fSys) * 0.025) * (lining === 'keratinized_lining' ? 0.45 : 1.0);

    let g: number;
    if (ev.retentionHours !== undefined && ev.retentionHours > 0 && tau > ev.retentionHours) {
      const gAtRet = unitHypoexponentialKernel([kaEff, keEff], ev.retentionHours);
      g = gAtRet * Math.exp(-keEff * (tau - ev.retentionHours));
    } else {
      g = unitHypoexponentialKernel([kaEff, keEff], tau);
    }

    const p4 = ((ev.doseMg * fEff * 1e3) / clSysLh) * g;
    // Portal-drained fraction converts via hepatic 5alpha-reductase into GABA-A active allopregnanolone!
    const portalFraction = (1.0 - fSys) * b.fa * doseSat;
    const alloIdx = (ev.doseMg / 100.0) * (0.35 + 11.0 * portalFraction) * g;
    return { progesteroneNgMl: p4, allopregnanoloneIndex: alloIdx };
  }

  if (ev.route === 'injection_im' || ev.route === 'injection_sc') {
    if (ev.vehicle === 'aqueous_cyclodextrin') {
      // Prolutex / Lubion 25 mg P4-HPbetaCD SC/IM (FDA NDA 208562): Tmax ~1.0h vs ~7h in oil!
      const gCd = unitHypoexponentialKernel([1.85, Math.LN2 / 7.5], tau);
      return { progesteroneNgMl: ((ev.doseMg * 0.92 * 1e3) / clSysLh) * gCd, allopregnanoloneIndex: 0.6 * gCd };
    }
    const vehMod = ev.vehicle ? vehicleRateFactor(ev.vehicle, 'sesame_oil') : 1.0;
    const g = unitHypoexponentialKernel([0.11 * vehMod, Math.LN2 / 24.0], tau);
    return { progesteroneNgMl: ((ev.doseMg * 0.88 * 1e3) / clSysLh) * g, allopregnanoloneIndex: 0.5 * g };
  }

  return { progesteroneNgMl: 0, allopregnanoloneIndex: 0 };
}

/**
 * 7.5 GnRH Agonists (Leuprorelin & Triptorelin Triphasic PLGA Microsphere Release):
 * Anchored to Zhou et al. 2018 & FDA Lupron Depot 7.5 mg label:
 * - Phase 1 (0-24h): Unencapsulated surface/pore burst (~20 ng/mL Cmax at ~4h).
 * - Phase 2 (Days 2-4): Hydration diffusion lag trough.
 * - Phase 3 (Days 4-28/84/168): Bulk PLGA polymer erosion plateau (~0.36 ng/mL at Week 4).
 */
function evaluateGnrhPeptideEventNgMl(ev: DoseEvent, tHours: number, bwScale075: number): number {
  if ((ev.compound !== 'LEUP' && ev.compound !== 'TRIP') || ev.doseMg <= 0) return 0.0;
  const tau = tHours - ev.timeHours;
  if (tau <= 0) return 0.0;

  const isLeup = ev.compound === 'LEUP';
  const clPeptideLh = (isLeup ? 7.6 : 5.4) * bwScale075;
  const kPeptideElim = isLeup ? Math.LN2 / 3.0 : Math.LN2 / 5.0;

  const depotDays = ev.doseMg >= 28.0 ? 168.0 : ev.doseMg >= 10.5 ? 84.0 : 28.0;
  const depotHours = depotDays * 24.0;

  // Subcutaneous/IM peptidase survival F ~ 0.45: ~23% of bioavailable peptide releases in Day-0 burst
  const burstBioMassMg = ev.doseMg * 0.175 * (28.0 / depotDays);
  const burstNgMl = ((burstBioMassMg * 1e3) / clPeptideLh) * unitHypoexponentialKernel([0.48, kPeptideElim], tau);

  const erosionBioMassMg = ev.doseMg * 0.305;
  const onsetGate = 1.0 / (1.0 + Math.exp(-(tau - 60.0) / 16.0));
  const endGate = 1.0 / (1.0 + Math.exp((tau - depotHours) / 36.0));
  const meanErosionRateMgH = erosionBioMassMg / depotHours;
  const plateauNgMl = ((meanErosionRateMgH * 1e3) / clPeptideLh) * onsetGate * endGate;

  const tailNgMl =
    tau > depotHours
      ? ((meanErosionRateMgH * 1e3) / clPeptideLh) * 0.15 * Math.exp(-(tau - depotHours) / 72.0)
      : 0.0;

  return burstNgMl + plateauNgMl + tailNgMl;
}

// ============================================================================
// 8. RK4 Coupled Nonlinear Integrator (Finasteride, Dutasteride, SHBG, GnRH PD)
// ============================================================================

interface NonlinearGridSeries {
  readonly finasterideNgMl: readonly number[];
  readonly dutasterideNgMl: readonly number[];
  readonly dhtSuppressionPct: readonly number[];
  readonly gnrhHpgFactor: readonly number[];
  readonly shbgNmolL: readonly number[];
}

function integrateNonlinearSubsystems(
  gridHours: readonly number[],
  events: readonly DoseEvent[],
  profile: PatientProfile,
  parenteralE2Series: readonly number[],
  hepaticE2Series: readonly number[],
  exogenousTSeries: readonly number[],
  gnrhPeptideSeries: readonly number[],
): NonlinearGridSeries {
  const n = gridHours.length;
  const finOut = new Array<number>(n).fill(0.0);
  const dutOut = new Array<number>(n).fill(0.0);
  const dhtSuppOut = new Array<number>(n).fill(0.0);
  const hpgOut = new Array<number>(n).fill(1.0);
  const shbgOut = new Array<number>(n).fill(profile.baselineShbgNmolL ?? 45.0);

  if (n === 0) {
    return {
      finasterideNgMl: finOut,
      dutasterideNgMl: dutOut,
      dhtSuppressionPct: dhtSuppOut,
      gnrhHpgFactor: hpgOut,
      shbgNmolL: shbgOut,
    };
  }

  const effBw = smoothWeightFloorKg(profile.bodyWeightKg);
  const bw075 = Math.pow(effBw / 70.0, 0.75);

  const finEvents = events.filter((e) => e.compound === 'FIN' && e.doseMg > 0).sort((a, b) => a.timeHours - b.timeHours);
  const dutEvents = events.filter((e) => e.compound === 'DUT' && e.doseMg > 0).sort((a, b) => a.timeHours - b.timeHours);

  let dutGutMg = 0.0;
  let dutPlasmaNgMl = 0.0;
  const vDutL = 135.0 * (effBw / 70.0);
  const kaDut = 0.65;
  const fDut = 0.60;
  const kLinDut = Math.LN2 / (38.0 * 24.0);
  const kmDutNgMl = 2.2;
  const vmaxDutNgMlPerH = (Math.LN2 / 77.0 - kLinDut) * kmDutNgMl;

  let enzType2Active = 1.0;
  let enzType1Active = 1.0;
  const kSyn2 = Math.LN2 / (21.0 * 24.0);
  const kSyn1 = Math.LN2 / (14.0 * 24.0);

  let gnrhReceptorDensity = 1.0;
  const kRecRecov = Math.LN2 / (12.0 * 24.0);
  const kRecDown = 0.028; // Reaches castrate desensitization (<5% functional receptors) within 21-26 days

  let shbgNmol = profile.baselineShbgNmolL ?? 45.0;
  const baseShbg = shbgNmol;
  const kShbgTurn = Math.LN2 / (7.0 * 24.0);

  let dutIdx = 0;
  while (dutIdx < dutEvents.length && dutEvents[dutIdx]!.timeHours <= gridHours[0]!) {
    if (dutEvents[dutIdx]!.timeHours === gridHours[0]!) {
      dutGutMg += dutEvents[dutIdx]!.doseMg * fDut;
    }
    dutIdx++;
  }

  const evalFinPlasmaAt = (tH: number): number => {
    let c = 0.0;
    const clFinLh = 9.9 * bw075;
    for (const ev of finEvents) {
      if (ev.timeHours > tH) break;
      const tau = tH - ev.timeHours;
      if (tau > 120.0) continue;
      c += ((ev.doseMg * 0.65 * 1e3) / clFinLh) * unitHypoexponentialKernel([1.3, Math.LN2 / 6.0], tau);
    }
    return c;
  };

  for (let i = 0; i < n; i++) {
    const tCurr = gridHours[i]!;
    if (i > 0) {
      const tPrev = gridHours[i - 1]!;
      const span = tCurr - tPrev;
      const subSteps = Math.max(1, Math.ceil(span / 0.5));
      const h = span / subSteps;

      for (let s = 0; s < subSteps; s++) {
        const tSub0 = tPrev + s * h;
        const tSub1 = tSub0 + h;

        while (dutIdx < dutEvents.length && dutEvents[dutIdx]!.timeHours <= tSub1) {
          dutGutMg += dutEvents[dutIdx]!.doseMg * fDut;
          dutIdx++;
        }

        const frac = (s + 0.5) / subSteps;
        const finMid = evalFinPlasmaAt(tSub0 + 0.5 * h);
        const e2ParMid = parenteralE2Series[i - 1]! + frac * (parenteralE2Series[i]! - parenteralE2Series[i - 1]!);
        const e2HepMid = hepaticE2Series[i - 1]! + frac * (hepaticE2Series[i]! - hepaticE2Series[i - 1]!);
        const tExoMid = exogenousTSeries[i - 1]! + frac * (exogenousTSeries[i]! - exogenousTSeries[i - 1]!);
        const gnrhMid = gnrhPeptideSeries[i - 1]! + frac * (gnrhPeptideSeries[i]! - gnrhPeptideSeries[i - 1]!);

        const deriv = (
          gMg: number,
          cDut: number,
          e2Act: number,
          e1Act: number,
          rGnrh: number,
          shbg: number,
        ): [number, number, number, number, number, number] => {
          const cPos = Math.max(0.0, cDut);
          const dGut = -kaDut * gMg;
          const inputNgMlH = (kaDut * gMg * 1e3) / vDutL;
          const mmElim = (vmaxDutNgMlPerH * cPos) / (kmDutNgMl + cPos);
          const dDut = inputNgMlH - kLinDut * cPos - mmElim;

          const kInact2 = 0.0085 * finMid + 0.012 * cPos;
          const kInact1 = 0.0052 * cPos;
          const dE2 = kSyn2 * (1.0 - e2Act) - kInact2 * e2Act;
          const dE1 = kSyn1 * (1.0 - e1Act) - kInact1 * e1Act;

          const occ = gnrhMid > 0 ? gnrhMid / (0.08 + gnrhMid) : 0.0;
          const dRec = kRecRecov * (1.0 - rGnrh) - kRecDown * occ * (rGnrh - 0.035);

          const dHep = e2HepMid / 65.0;
          const dPar = e2ParMid / 420.0;
          const e2Induction = (2.8 * dHep + 1.6 * dPar) / (1.0 + dHep + dPar);
          const tSuppression = 0.38 * (tExoMid / (550.0 + Math.max(0.0, tExoMid)));
          const shbgTarget = baseShbg * (1.0 + e2Induction) * (1.0 - tSuppression);
          const dShbg = kShbgTurn * (shbgTarget - shbg);

          return [dGut, dDut, dE2, dE1, dRec, dShbg];
        };

        const k1 = deriv(dutGutMg, dutPlasmaNgMl, enzType2Active, enzType1Active, gnrhReceptorDensity, shbgNmol);
        const k2 = deriv(
          dutGutMg + 0.5 * h * k1[0],
          dutPlasmaNgMl + 0.5 * h * k1[1],
          enzType2Active + 0.5 * h * k1[2],
          enzType1Active + 0.5 * h * k1[3],
          gnrhReceptorDensity + 0.5 * h * k1[4],
          shbgNmol + 0.5 * h * k1[5],
        );
        const k3 = deriv(
          dutGutMg + 0.5 * h * k2[0],
          dutPlasmaNgMl + 0.5 * h * k2[1],
          enzType2Active + 0.5 * h * k2[2],
          enzType1Active + 0.5 * h * k2[3],
          gnrhReceptorDensity + 0.5 * h * k2[4],
          shbgNmol + 0.5 * h * k2[5],
        );
        const k4 = deriv(
          dutGutMg + h * k3[0],
          dutPlasmaNgMl + h * k3[1],
          enzType2Active + h * k3[2],
          enzType1Active + h * k3[3],
          gnrhReceptorDensity + h * k3[4],
          shbgNmol + h * k3[5],
        );

        dutGutMg = Math.max(0.0, dutGutMg + (h / 6.0) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]));
        dutPlasmaNgMl = Math.max(0.0, dutPlasmaNgMl + (h / 6.0) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]));
        enzType2Active = Math.min(1.0, Math.max(0.0, enzType2Active + (h / 6.0) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])));
        enzType1Active = Math.min(1.0, Math.max(0.0, enzType1Active + (h / 6.0) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])));
        gnrhReceptorDensity = Math.min(1.0, Math.max(0.035, gnrhReceptorDensity + (h / 6.0) * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4])));
        shbgNmol = Math.max(8.0, shbgNmol + (h / 6.0) * (k1[5] + 2 * k2[5] + 2 * k3[5] + k4[5]));
      }
    }

    finOut[i] = evalFinPlasmaAt(tCurr);
    dutOut[i] = dutPlasmaNgMl;
    const residualDhtFraction = 0.70 * enzType2Active + 0.30 * enzType1Active;
    dhtSuppOut[i] = Math.max(0.0, Math.min(98.5, (1.0 - residualDhtFraction) * 100.0));

    const gnrhNow = gnrhPeptideSeries[i]!;
    const occNow = gnrhNow > 0 ? gnrhNow / (0.08 + gnrhNow) : 0.0;
    const basalDrive = gnrhReceptorDensity * (1.0 - 0.90 * occNow);
    const agonistFlareDrive = 1.65 * gnrhReceptorDensity * gnrhReceptorDensity * occNow;
    hpgOut[i] = gnrhNow > 1e-4 ? Math.max(0.035, basalDrive + agonistFlareDrive) : gnrhReceptorDensity;

    shbgOut[i] = shbgNmol;
  }

  return {
    finasterideNgMl: finOut,
    dutasterideNgMl: dutOut,
    dhtSuppressionPct: dhtSuppOut,
    gnrhHpgFactor: hpgOut,
    shbgNmolL: shbgOut,
  };
}

// ============================================================================
// 9. Assay-Aware, Fisher-Phase-Gated 7-Route Bayesian MAP Calibrator
// ============================================================================

const ALL_BUCKETS: readonly CalibrationRouteBucket[] = [
  'e2_injection_oil',
  'e2_injection_aqueous',
  'e2_pellet',
  'e2_patch',
  'e2_gel',
  'e2_oral',
  'e2_sublingual',
  'e2_suppository',
];

export function assayBiasAndFloor(
  assay: AssayPlatform,
  dominantBucket: CalibrationRouteBucket | null,
): { readonly multiplicativeBias: number; readonly floorPgMl: number; readonly baseLogSd: number } {
  const isOralOrSl = dominantBucket === 'e2_oral' || dominantBucket === 'e2_sublingual';
  const isTransdermal = dominantBucket === 'e2_patch' || dominantBucket === 'e2_gel';

  switch (assay) {
    case 'lc_ms_ms':
      return { multiplicativeBias: 1.00, floorPgMl: 2.0, baseLogSd: 0.10 };
    case 'roche_elecsys_iii':
      return {
        multiplicativeBias: isOralOrSl ? 0.86 : isTransdermal ? 0.87 : 0.97,
        floorPgMl: 5.0,
        baseLogSd: 0.13,
      };
    case 'beckman_access_sensitive':
      return {
        multiplicativeBias: isOralOrSl ? 0.60 : isTransdermal ? 0.78 : 0.90,
        floorPgMl: 6.0,
        baseLogSd: 0.15,
      };
    case 'beckman_access_legacy':
      return {
        multiplicativeBias: isOralOrSl ? 1.23 : isTransdermal ? 0.83 : 1.08,
        floorPgMl: 8.0,
        baseLogSd: 0.17,
      };
    case 'unknown_immunoassay':
      return { multiplicativeBias: 1.00, floorPgMl: 6.5, baseLogSd: 0.18 };
  }
}

export function calibratePersonalPK(
  events: readonly DoseEvent[],
  labs: readonly LabObservation[],
  profile: PatientProfile,
): CalibrationResult {
  const warnings: string[] = [];
  const patchWindows = pairPatchWindows(events);
  const baseEndogenous = Math.max(0.0, profile.endogenousE2PgMl ?? 0.0);

  const defaultEstimates = {} as Record<CalibrationRouteBucket, RouteCalibrationEstimate>;
  for (const b of ALL_BUCKETS) {
    defaultEstimates[b] = {
      bucket: b,
      amplitudeScale: 1.0,
      absorptionRateScale: 1.0,
      logAmplitudeSd: 0.35,
      phaseIdentifiable: false,
      effectiveLabCount: 0,
      unidentifiablePeakMultiplierBounds: [1.0, 1.0],
    };
  }

  const usableLabs = labs.filter((l) => {
    if (l.measuredValue <= 0) return false;
    if (l.biotinWithin48h && l.assay !== 'lc_ms_ms') {
      warnings.push(
        `Lab ${l.id} excluded from MAP fit: high-dose biotin within 48h causes false elevation on streptavidin immunoassays.`,
      );
      return false;
    }
    return true;
  });

  if (usableLabs.length === 0) {
    return { estimates: defaultEstimates, warnings, logMarginalPenalty: 0 };
  }

  const eventsByBucket = new Map<CalibrationRouteBucket, DoseEvent[]>();
  for (const b of ALL_BUCKETS) eventsByBucket.set(b, []);
  for (const ev of events) {
    const b = classifyE2RouteBucket(ev);
    if (b) eventsByBucket.get(b)!.push(ev);
  }

  // Pre-evaluate baseline SHBG-MCR protection multiplier at each lab timestamp so the calibrator's
  // forward model is 100% consistent with simulateMultiDrugPK's dynamic SHBG feedback loop.
  const baseSim = simulateMultiDrugPK(events, profile, {
    startTimeHours: Math.min(...usableLabs.map((l) => l.timeHours)) - 1.0,
    endTimeHours: Math.max(...usableLabs.map((l) => l.timeHours)) + 1.0,
    maxGridSteps: 600,
  });
  const shbgMcrAt = (tH: number): number => {
    let raw = baseEndogenous;
    for (const ev of events) {
      const b = classifyE2RouteBucket(ev);
      if (b && ev.timeHours < tH) {
        raw += evaluateEstrogenEventAt(ev, tH, profile, patchWindows, 1.0, 1.0).estradiolPgMl;
      }
    }
    if (raw < 1.0 || baseSim.timeline.length === 0) return 1.0;
    let nearest = baseSim.timeline[0]!;
    let bestDist = Math.abs(nearest.timeHours - tH);
    for (const pt of baseSim.timeline) {
      const d = Math.abs(pt.timeHours - tH);
      if (d < bestDist) {
        bestDist = d;
        nearest = pt;
      }
    }
    return Math.max(0.7, Math.min(1.45, nearest.estradiolPgMl / raw));
  };
  const labMcrMap = new Map<number, number>();
  for (const lab of usableLabs) {
    labMcrMap.set(lab.timeHours, shbgMcrAt(lab.timeHours));
    labMcrMap.set(lab.timeHours + 0.25, shbgMcrAt(lab.timeHours + 0.25));
  }

  const evalBucketAt = (b: CalibrationRouteBucket, tH: number, k1Scale: number): number => {
    let sum = 0.0;
    for (const ev of eventsByBucket.get(b)!) {
      if (ev.timeHours >= tH) continue;
      sum += evaluateEstrogenEventAt(ev, tH, profile, patchWindows, 1.0, k1Scale).estradiolPgMl;
    }
    return sum * (labMcrMap.get(tH) ?? 1.0);
  };

  const supportedBuckets = new Set<CalibrationRouteBucket>();
  const labDominantBucket: Array<CalibrationRouteBucket | null> = [];

  for (const lab of usableLabs) {
    let totalPred = baseEndogenous;
    let bestB: CalibrationRouteBucket | null = null;
    let bestVal = 0.0;
    const perB = new Map<CalibrationRouteBucket, number>();
    for (const b of ALL_BUCKETS) {
      const val = evalBucketAt(b, lab.timeHours, 1.0);
      perB.set(b, val);
      totalPred += val;
      if (val > bestVal) {
        bestVal = val;
        bestB = b;
      }
    }
    labDominantBucket.push(bestB);
    if (totalPred >= 8.0) {
      for (const b of ALL_BUCKETS) {
        if ((perB.get(b)! / totalPred) >= 0.25) supportedBuckets.add(b);
      }
    }
  }

  const alphaUnlocked = new Map<CalibrationRouteBucket, boolean>();
  const bucketLabCounts = new Map<CalibrationRouteBucket, number>();
  for (const b of ALL_BUCKETS) {
    alphaUnlocked.set(b, false);
    bucketLabCounts.set(b, 0);
  }

  for (const b of supportedBuckets) {
    const sensitivities: number[] = [];
    const labTimes: number[] = [];
    for (let i = 0; i < usableLabs.length; i++) {
      const lab = usableLabs[i]!;
      const c0 = evalBucketAt(b, lab.timeHours, 1.0);
      if (c0 < 8.0) continue;
      const isClusterDup = labTimes.some((prevT) => Math.abs(lab.timeHours - prevT) < 10.0);
      if (isClusterDup) continue;
      labTimes.push(lab.timeHours);

      const cPlus = evalBucketAt(b, lab.timeHours, 1.08);
      const cMinus = evalBucketAt(b, lab.timeHours, 0.92);
      const dLnCdLnK1 = (Math.log(Math.max(1e-6, cPlus)) - Math.log(Math.max(1e-6, cMinus))) / Math.log(1.08 / 0.92);
      sensitivities.push(dLnCdLnK1);
    }
    bucketLabCounts.set(b, labTimes.length);

    if ((b === 'e2_injection_oil' || b === 'e2_injection_aqueous') && sensitivities.length >= 2) {
      const meanS = sensitivities.reduce((a, x) => a + x, 0) / sensitivities.length;
      const varS = sensitivities.reduce((a, x) => a + (x - meanS) * (x - meanS), 0) / sensitivities.length;
      if (varS >= 0.08) {
        alphaUnlocked.set(b, true);
      }
    }
  }

  const beta = new Map<CalibrationRouteBucket, number>();
  const alpha = new Map<CalibrationRouteBucket, number>();
  for (const b of ALL_BUCKETS) {
    beta.set(b, 0.0);
    alpha.set(b, 0.0);
  }

  const nu = 4.0;
  const priorSdBeta = 0.42;
  const priorSdAlpha = 0.35;

  const computeTotalObjective = (): number => {
    let obj = 0.0;
    for (const b of supportedBuckets) {
      const br = beta.get(b)!;
      obj += 0.5 * (br * br) / (priorSdBeta * priorSdBeta);
      if (alphaUnlocked.get(b)) {
        const ar = alpha.get(b)!;
        obj += 0.5 * (ar * ar) / (priorSdAlpha * priorSdAlpha);
      }
    }
    for (let i = 0; i < usableLabs.length; i++) {
      const lab = usableLabs[i]!;
      const dom = labDominantBucket[i]!;
      const { multiplicativeBias, floorPgMl, baseLogSd } = assayBiasAndFloor(lab.assay, dom);

      let cSys = baseEndogenous;
      let cPlusDt = baseEndogenous;
      const dt = 0.25;
      for (const b of ALL_BUCKETS) {
        const scale = supportedBuckets.has(b) ? Math.exp(beta.get(b)!) : 1.0;
        const kScale = alphaUnlocked.get(b) ? Math.exp(alpha.get(b)!) : 1.0;
        cSys += scale * evalBucketAt(b, lab.timeHours, kScale);
        cPlusDt += scale * evalBucketAt(b, lab.timeHours + dt, kScale);
      }
      const predAssay = Math.max(1.0, multiplicativeBias * cSys);
      const dLnCDt = (Math.log(Math.max(1.0, multiplicativeBias * cPlusDt)) - Math.log(predAssay)) / dt;
      const sigmaTime = lab.drawTimeUncertaintyHours ?? 0.35;

      const varLog =
        baseLogSd * baseLogSd +
        Math.pow(floorPgMl / predAssay, 2) +
        Math.min(1.8, Math.pow(sigmaTime * dLnCDt, 2));

      const resid = Math.log(lab.measuredValue) - Math.log(predAssay);
      obj += 0.5 * (nu + 1.0) * Math.log(1.0 + (resid * resid) / (nu * varLog));
    }
    return obj;
  };

  for (let pass = 0; pass < 18; pass++) {
    for (const b of supportedBuckets) {
      const curB = beta.get(b)!;
      const h = 1e-3;
      const f0 = computeTotalObjective();
      beta.set(b, curB + h);
      const fp = computeTotalObjective();
      beta.set(b, curB - h);
      const fm = computeTotalObjective();
      beta.set(b, curB);

      const grad = (fp - fm) / (2 * h);
      const hess = Math.max(1.0 / (priorSdBeta * priorSdBeta), (fp - 2 * f0 + fm) / (h * h));
      let step = Math.max(-0.5, Math.min(0.5, -grad / hess));

      let accepted = false;
      for (let ls = 0; ls < 6; ls++) {
        const cand = Math.max(-1.6, Math.min(1.6, curB + step));
        beta.set(b, cand);
        if (computeTotalObjective() <= f0 + 1e-12) {
          accepted = true;
          break;
        }
        step *= 0.5;
      }
      if (!accepted) beta.set(b, curB);

      if (alphaUnlocked.get(b)) {
        const curA = alpha.get(b)!;
        const f0A = computeTotalObjective();
        alpha.set(b, curA + h);
        const fpA = computeTotalObjective();
        alpha.set(b, curA - h);
        const fmA = computeTotalObjective();
        alpha.set(b, curA);

        const gradA = (fpA - fmA) / (2 * h);
        const hessA = Math.max(1.0 / (priorSdAlpha * priorSdAlpha), (fpA - 2 * f0A + fmA) / (h * h));
        let stepA = Math.max(-0.35, Math.min(0.35, -gradA / hessA));

        let okA = false;
        for (let ls = 0; ls < 6; ls++) {
          const candA = Math.max(-0.85, Math.min(0.95, curA + stepA));
          alpha.set(b, candA);
          if (computeTotalObjective() <= f0A + 1e-12) {
            okA = true;
            break;
          }
          stepA *= 0.5;
        }
        if (!okA) alpha.set(b, curA);
      }
    }
  }

  const finalObj = computeTotalObjective();
  for (const b of supportedBuckets) {
    const br = beta.get(b)!;
    const ar = alpha.get(b)!;
    const h = 1e-3;
    beta.set(b, br + h);
    const fp = computeTotalObjective();
    beta.set(b, br - h);
    const fm = computeTotalObjective();
    beta.set(b, br);
    const hess = Math.max(1.0 / (priorSdBeta * priorSdBeta), (fp - 2 * finalObj + fm) / (h * h));
    const postSd = 1.0 / Math.sqrt(hess);

    const ampScale = Math.exp(br);
    const k1Scale = alphaUnlocked.get(b) ? Math.exp(ar) : 1.0;
    const identifiable = alphaUnlocked.get(b)!;

    let peakBounds: readonly [number, number] = [0.85, 1.25];
    if (!identifiable && (b === 'e2_injection_oil' || b === 'e2_injection_aqueous')) {
      peakBounds = ampScale < 0.68 ? [0.82, Math.min(3.4, 1.35 / Math.max(0.35, ampScale))] : [0.80, 1.55];
      if (ampScale < 0.68) {
        warnings.push(
          `Route ${b}: low calibrated amplitude (${ampScale.toFixed(2)}x) from single-phase/trough sampling cannot distinguish low systemic bioavailability from a fast-absorbing depot (e.g. MCT oil / high muscle blood flow). True Cmax may be up to ${peakBounds[1].toFixed(1)}x higher than the scaled curve. Draw a mid-cycle peak lab (Day 2-3) before increasing dose.`,
        );
      }
    }

    defaultEstimates[b] = {
      bucket: b,
      amplitudeScale: ampScale,
      absorptionRateScale: k1Scale,
      logAmplitudeSd: postSd,
      phaseIdentifiable: identifiable,
      effectiveLabCount: bucketLabCounts.get(b) ?? 0,
      unidentifiablePeakMultiplierBounds: peakBounds,
    };
  }

  return {
    estimates: defaultEstimates,
    warnings,
    logMarginalPenalty: finalObj,
  };
}

// ============================================================================
// 10. Top-Level Multi-Drug, Multi-Route Simulation Entrypoint
// ============================================================================

export interface SimulationOptions {
  readonly startTimeHours?: number;
  readonly endTimeHours?: number;
  readonly maxGridSteps?: number;
  readonly calibration?: CalibrationResult;
}

function buildAdaptiveTimeGrid(
  events: readonly DoseEvent[],
  startH: number,
  endH: number,
  maxSteps: number,
): number[] {
  const pts = new Set<number>();
  const span = Math.max(1.0, endH - startH);
  const baseCount = Math.min(maxSteps, Math.max(240, Math.ceil(span)));
  for (let i = 0; i <= baseCount; i++) {
    pts.add(Number((startH + (span * i) / baseCount).toFixed(4)));
  }
  const offsets = [0.0, 0.25, 0.5, 0.7, 1.0, 1.5, 2.0, 2.8, 4.0, 6.0, 12.0, 24.0, 48.0];
  for (const ev of events) {
    for (const off of offsets) {
      const t = Number((ev.timeHours + off).toFixed(4));
      if (t >= startH && t <= endH) pts.add(t);
    }
  }
  return [...pts].sort((a, b) => a - b);
}

export function simulateMultiDrugPK(
  events: readonly DoseEvent[],
  profile: PatientProfile,
  options: SimulationOptions = {},
): SimulationSummary {
  const warnings: string[] = [];
  const provenance = evaluateRegimenProvenance(events);
  if (events.length === 0) {
    return { timeline: [], cumulativeCpaGrams: 0, cpaMeningiomaRiskTier: 'none', warnings, provenance };
  }
  if (provenance.outOfValidatedBoundsCount > 0) {
    warnings.push(
      `${provenance.outOfValidatedBoundsCount} dose event(s) exceed validated clinical parameter bounds and were automatically downgraded to tier_c_indirect_literature.`,
    );
  }

  const sorted = [...events].sort((a, b) => a.timeHours - b.timeHours);
  const requestedStartH = options.startTimeHours ?? (sorted[0]!.timeHours - 12.0);
  const internalStartH = Math.min(requestedStartH, sorted[0]!.timeHours);
  const endH = options.endTimeHours ?? (sorted[sorted.length - 1]!.timeHours + 168.0);
  const grid = buildAdaptiveTimeGrid(sorted, internalStartH, endH, options.maxGridSteps ?? 3000);
  const patchWindows = pairPatchWindows(sorted);

  const effBw = smoothWeightFloorKg(profile.bodyWeightKg);
  const bw075 = Math.pow(effBw / 70.0, 0.75);
  const bw100 = effBw / 70.0;

  let cumulativeCpaMg = 0.0;
  let warnedCd = false;
  let warnedEEnAq = false;
  let warnedGelCrust = false;
  for (const ev of sorted) {
    if (ev.compound === 'CPA' && ev.doseMg > 0) cumulativeCpaMg += ev.doseMg;
    if (!warnedCd && ev.vehicle === 'aqueous_cyclodextrin') {
      warnedCd = true;
      warnings.push(
        'Cyclodextrin aqueous solution (HPbetaCD/SBEbetaCD) forms NO solid or oily depot: steroid releases in an IV-like ~1h spike and washes out within 24-36h.',
      );
    }
    if (!warnedEEnAq && ev.compound === 'EEn' && (ev.vehicle === 'aqueous_microcrystal' || ev.vehicle === 'aqueous_micellar_emulsion')) {
      warnedEEnAq = true;
      warnings.push(
        'Estradiol enanthate (EEn, melting point 94-96 C) has no commercial human aqueous suspension reference and exhibits high crystal-size/surfactant burst variability compared to oil depots.',
      );
    }
    if (!warnedGelCrust && ev.route === 'transdermal_gel' && (ev.gelConcentrationPct ?? 0) > 0.2 && (!ev.transdermalBase || ev.transdermalBase === 'hydroalcoholic_carbomer')) {
      warnedGelCrust = true;
      warnings.push(
        'High-concentration hydroalcoholic gel (>0.2% w/w) without non-volatile co-solvent/enhancer undergoes ethanol flash-evaporation crystallization on skin, reducing per-mg bioavailability.',
      );
    }
  }
  const cumulativeCpaGrams = cumulativeCpaMg / 1000.0;
  const cpaMeningiomaRiskTier =
    cumulativeCpaGrams >= 10.0 ? 'elevated_10g' : cumulativeCpaGrams >= 3.0 ? 'moderate_3g' : 'none';
  if (cpaMeningiomaRiskTier !== 'none') {
    warnings.push(
      `Cumulative CPA dose (${cumulativeCpaGrams.toFixed(2)} g) exceeds EMA pharmacovigilance threshold (${cpaMeningiomaRiskTier === 'elevated_10g' ? '10 g' : '3 g'}).`,
    );
  }

  const n = grid.length;
  const rawE2Series = new Array<number>(n).fill(0.0);
  const e1Series = new Array<number>(n).fill(0.0);
  const hepE2Series = new Array<number>(n).fill(0.0);
  const exoTSeries = new Array<number>(n).fill(0.0);
  const gnrhSeries = new Array<number>(n).fill(0.0);

  for (let i = 0; i < n; i++) {
    const tH = grid[i]!;
    let e2 = profile.endogenousE2PgMl ?? 0.0;
    let e1 = e2 * 0.6;
    let hepE2 = 0.0;
    let exoT = 0.0;
    let gnrh = 0.0;

    for (const ev of sorted) {
      if (ev.timeHours > tH) break;
      const b = classifyE2RouteBucket(ev);
      if (b) {
        const est = options.calibration?.estimates[b];
        const amp = est ? est.amplitudeScale : 1.0;
        const k1s = est ? est.absorptionRateScale : 1.0;
        const contrib = evaluateEstrogenEventAt(ev, tH, profile, patchWindows, amp, k1s);
        e2 += contrib.estradiolPgMl;
        e1 += contrib.estronePgMl;
        hepE2 += contrib.hepaticFirstPassPgMl;
      } else {
        exoT += evaluateTestosteroneEventAt(ev, tH, profile, patchWindows);
        gnrh += evaluateGnrhPeptideEventNgMl(ev, tH, bw075);
      }
    }
    rawE2Series[i] = e2;
    e1Series[i] = e1;
    hepE2Series[i] = hepE2;
    exoTSeries[i] = exoT;
    gnrhSeries[i] = gnrh;
  }

  const parE2Series = rawE2Series.map((tot, idx) => Math.max(0.0, tot - hepE2Series[idx]!));
  const nl = integrateNonlinearSubsystems(grid, sorted, profile, parE2Series, hepE2Series, exoTSeries, gnrhSeries);

  const refBinding = solveCompetitiveSteroidBinding(100.0, 30.0, profile.baselineShbgNmolL ?? 45.0, profile.albuminGL ?? 43.0, 0.0);
  const timeline: TimePointState[] = new Array<TimePointState>(n);

  for (let i = 0; i < n; i++) {
    const tH = grid[i]!;
    const shbg = nl.shbgNmolL[i]!;
    const dhtSupp = nl.dhtSuppressionPct[i]!;
    const hpgFactor = nl.gnrhHpgFactor[i]!;

    let cpa = 0.0;
    let bicaR = 0.0;
    let bicaS = 0.0;
    let spParent = 0.0;
    let spTms = 0.0;
    let spCan = 0.0;
    let spEq = 0.0;
    let p4 = 0.0;
    let allo = 0.0;

    for (const ev of sorted) {
      if (ev.timeHours > tH) break;
      if (ev.compound === 'CPA') {
        cpa += evaluateCpaEventNgMl(ev, tH, bw075, bw100);
      } else if (ev.compound === 'BICA') {
        const b = evaluateBicalutamideEventNgMl(ev, tH, bw075, profile.hepaticImpairment);
        bicaR += b.activeRNgMl;
        bicaS += b.inactiveSNgMl;
      } else if (ev.compound === 'SPIRO') {
        const s = evaluateSpironolactoneEventNgMl(ev, tH, effBw, bw075);
        spParent += s.parentNgMl;
        spTms += s.tmsNgMl;
        spCan += s.canrenoneNgMl;
        spEq += s.activeEqNgMl;
      } else if (ev.compound === 'P4') {
        const p = evaluateProgesteroneEvent(ev, tH, bw075);
        p4 += p.progesteroneNgMl;
        allo += p.allopregnanoloneIndex;
      }
    }

    const baseGonadalT = profile.endogenousTNgDl ?? 0.0;
    const e2CpaFeedback =
      1.0 / (1.0 + Math.pow(rawE2Series[i]! / 145.0, 1.8) + Math.pow(cpa / 12.0, 1.4));
    const totalT = exoTSeries[i]! + baseGonadalT * Math.min(hpgFactor, hpgFactor > 1.02 ? hpgFactor : e2CpaFeedback);

    const preBind = solveCompetitiveSteroidBinding(
      rawE2Series[i]!,
      totalT,
      shbg,
      profile.albuminGL ?? 43.0,
      dhtSupp,
    );
    const mcrMod = Math.pow(
      Math.max(0.4, Math.min(2.2, refBinding.nonShbgE2Fraction / Math.max(0.05, preBind.nonShbgE2Fraction))),
      0.35,
    );
    const adjustedE2 = rawE2Series[i]! * mcrMod;
    const finalBind = solveCompetitiveSteroidBinding(
      adjustedE2,
      totalT,
      shbg,
      profile.albuminGL ?? 43.0,
      dhtSupp,
    );

    timeline[i] = {
      timeHours: tH,
      estradiolPgMl: adjustedE2,
      freeEstradiolPgMl: finalBind.freeE2PgMl,
      freeEstradiolPct: finalBind.freeE2Pct,
      estronePgMl: e1Series[i]!,
      testosteroneNgDl: totalT,
      freeTestosteroneNgDl: finalBind.freeTNgDl,
      dhtSuppressionPct: dhtSupp,
      shbgNmolL: shbg,
      cpaNgMl: cpa,
      bicalutamideActiveRNgMl: bicaR,
      bicalutamideInactiveSNgMl: bicaS,
      spiroParentNgMl: spParent,
      spiro7AlphaTmsNgMl: spTms,
      spiroCanrenoneNgMl: spCan,
      spiroActiveEqNgMl: spEq,
      progesteroneNgMl: p4,
      allopregnanoloneIndex: allo,
      finasterideNgMl: nl.finasterideNgMl[i]!,
      dutasterideNgMl: nl.dutasterideNgMl[i]!,
      gnrhPeptideNgMl: gnrhSeries[i]!,
      gnrhHpgFactor: hpgFactor,
    };
  }

  const visibleTimeline =
    requestedStartH > internalStartH
      ? timeline.filter((pt) => pt.timeHours >= requestedStartH - 1e-6)
      : timeline;

  return {
    timeline: visibleTimeline,
    cumulativeCpaGrams,
    cpaMeningiomaRiskTier,
    warnings,
    provenance,
  };
}


// ============================================================================
// 11. Population & Posterior-Calibrated Prediction Intervals (UT + Halton QMC)
// ============================================================================

export type UncertaintyEngineMethod = 'unscented_ut' | 'quasi_monte_carlo';

export interface PredictionIntervalOptions {
  readonly startTimeHours?: number;
  readonly endTimeHours?: number;
  readonly maxGridSteps?: number;
  readonly method?: UncertaintyEngineMethod;
  /** Number of deterministic low-discrepancy Halton trajectories for `quasi_monte_carlo` (default 128). */
  readonly qmcSampleCount?: number;
  readonly calibration?: CalibrationResult;
  /** Target therapeutic serum E2 window in pg/mL for probability scoring (default [100, 200]). */
  readonly targetWindowPgMl?: readonly [number, number];
  /** Supraphysiologic caution threshold in pg/mL (default 300). */
  readonly supraphysiologicThresholdPgMl?: number;
  /** Multiplier on 4-tier epistemic model log-SD (default 1.0; set 0.0 for pure IIV sensitivity ablation). */
  readonly epistemicVarianceScale?: number;
}

export interface EstradiolQuantilePoint {
  readonly timeHours: number;
  readonly p05PgMl: number;
  readonly p25PgMl: number;
  readonly p50PgMl: number;
  readonly p75PgMl: number;
  readonly p95PgMl: number;
  readonly meanPgMl: number;
  readonly geometricCvPct: number;
  /** Probability in [0, 1] that true individual serum E2 lies within `targetWindowPgMl`. */
  readonly probInTargetWindow: number;
  /** Probability in [0, 1] that true individual serum E2 exceeds `supraphysiologicThresholdPgMl`. */
  readonly probSupraphysiologic: number;
}

export interface PredictionIntervalSummary {
  readonly method: UncertaintyEngineMethod;
  readonly sampleCount: number;
  readonly isPosteriorCalibrated: boolean;
  readonly governingEvidenceTier: EvidenceTier;
  readonly outOfValidatedBounds: boolean;
  readonly points: readonly EstradiolQuantilePoint[];
}

interface RouteUncertaintyPrior {
  readonly sigmaLogAmp: number;   // Inter-individual log-(F/CL) SD
  readonly sigmaLogK1: number;    // Inter-individual log-k1 absorption rate SD
  readonly rhoAmpK1: number;      // Prior correlation between log-amp and log-k1
  readonly sigmaIntraLog: number; // Residual day-to-day biological & assay log-SD
}

/**
 * Empirically grounded inter-individual & intra-individual log-normal dispersion priors:
 * - Oil injections: Herndon 2023 (n=130 LC-MS/MS, 17x-25x full range) & Kariyawasam 2024 (~100% CV).
 * - Transdermal patches: UK menopause real-world cohort (n=1,508, 95% interval 37.5x span) — fixing the
 *   up-to-10x patch uncertainty underestimation documented by estrannaise.js.
 * - Sublingual: Doll 2022 (CV 62.5%) + mucosal saliva-swallowing variance.
 */
const ROUTE_UNCERTAINTY_PRIORS: Readonly<Record<CalibrationRouteBucket, RouteUncertaintyPrior>> = {
  e2_injection_oil:     { sigmaLogAmp: 0.44, sigmaLogK1: 0.36, rhoAmpK1: -0.15, sigmaIntraLog: 0.11 },
  e2_injection_aqueous: { sigmaLogAmp: 0.38, sigmaLogK1: 0.40, rhoAmpK1: -0.15, sigmaIntraLog: 0.12 },
  e2_pellet:            { sigmaLogAmp: 0.36, sigmaLogK1: 0.25, rhoAmpK1: -0.10, sigmaIntraLog: 0.09 },
  e2_patch:             { sigmaLogAmp: 0.72, sigmaLogK1: 0.28, rhoAmpK1: -0.10, sigmaIntraLog: 0.20 },
  e2_gel:               { sigmaLogAmp: 0.62, sigmaLogK1: 0.34, rhoAmpK1: -0.12, sigmaIntraLog: 0.19 },
  e2_oral:              { sigmaLogAmp: 0.56, sigmaLogK1: 0.26, rhoAmpK1: -0.08, sigmaIntraLog: 0.16 },
  e2_sublingual:        { sigmaLogAmp: 0.50, sigmaLogK1: 0.46, rhoAmpK1: -0.20, sigmaIntraLog: 0.24 },
  e2_suppository:       { sigmaLogAmp: 0.54, sigmaLogK1: 0.40, rhoAmpK1: -0.18, sigmaIntraLog: 0.22 },
};

/** Radical-inverse Halton low-discrepancy sequence in (0, 1) for prime base `b`. */
export function haltonSequence(indexOneBased: number, base: number): number {
  let f = 1.0;
  let r = 0.0;
  let i = Math.max(1, Math.floor(indexOneBased));
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return Math.min(1.0 - 1e-12, Math.max(1e-12, r));
}

/**
 * Peter J. Acklam's rational approximation to the standard normal inverse CDF Phi^{-1}(p),
 * accurate to relative error < 1.15e-9 across p in (0, 1).
 */
export function inverseStandardNormalCdf(pInput: number): number {
  const p = Math.min(1.0 - 1e-12, Math.max(1e-12, pInput));
  const a1 = -3.969683028665376e1;
  const a2 = 2.209460984245205e2;
  const a3 = -2.759285104469687e2;
  const a4 = 1.383577518672690e2;
  const a5 = -3.066479806614716e1;
  const a6 = 2.506628277459239e0;

  const b1 = -5.447609879822406e1;
  const b2 = 1.615858368580409e2;
  const b3 = -1.556989798598866e2;
  const b4 = 6.680131188771972e1;
  const b5 = -1.328068155288572e1;

  const c1 = -7.784894002430293e-3;
  const c2 = -3.223964580411365e-1;
  const c3 = -2.400758277161838e0;
  const c4 = -2.549732539343734e0;
  const c5 = 4.374664141464968e0;
  const c6 = 2.938163982698783e0;

  const d1 = 7.784695709041462e-3;
  const d2 = 3.224671290700398e-1;
  const d3 = 2.445134137142996e0;
  const d4 = 3.754408661907416e0;

  const pLow = 0.02425;
  const pHigh = 1.0 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2.0 * Math.log(p));
    return (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
      ((((d1 * q + d2) * q + d3) * q + d4) * q + 1.0);
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return ((((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q) /
      (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1.0);
  }
  const q = Math.sqrt(-2.0 * Math.log(1.0 - p));
  return -(((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
    ((((d1 * q + d2) * q + d3) * q + d4) * q + 1.0);
}

/** Standard normal CDF Phi(z) via Abramowitz & Stegun 7.1.26 error-function approximation (< 1.5e-7 error). */
function standardNormalCdf(z: number): number {
  const sign = z < 0 ? -1.0 : 1.0;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1.0 / (1.0 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  const erf = 1.0 - poly * Math.exp(-x * x);
  return 0.5 * (1.0 + sign * erf);
}

function linearQuantileSorted(sortedVals: readonly number[], q: number): number {
  if (sortedVals.length === 0) return 0.0;
  if (sortedVals.length === 1) return sortedVals[0]!;
  const pos = Math.max(0.0, Math.min(sortedVals.length - 1, q * (sortedVals.length - 1)));
  const lo = Math.floor(pos);
  const hi = Math.min(sortedVals.length - 1, lo + 1);
  const frac = pos - lo;
  return sortedVals[lo]! * (1.0 - frac) + sortedVals[hi]! * frac;
}

/**
 * Computes 50% ([P25, P75]) and 90% ([P05, P95]) true individual serum Estradiol prediction intervals
 * plus therapeutic window hit probabilities, supporting both:
 * - `unscented_ut`: Fast (2L + 1) Cholesky sigma-point Unscented Transform (< 5 ms for 120fps charts).
 * - `quasi_monte_carlo`: Deterministic multi-dimensional Halton low-discrepancy Cholesky trajectories.
 *
 * Includes **Conditional Phase-Pinned Posterior Covariance**: when calibrated on trough-only labs
 * (`phaseIdentifiable === false`), uncertainty pinches tightly at the verified trough phase while
 * expanding realistically across unobserved mid-cycle peak phases to expose fast-absorber risk!
 */
export function computePredictionIntervals(
  events: readonly DoseEvent[],
  profile: PatientProfile,
  options: PredictionIntervalOptions = {},
): PredictionIntervalSummary {
  const method: UncertaintyEngineMethod = options.method ?? 'quasi_monte_carlo';
  const targetWin = options.targetWindowPgMl ?? [100.0, 200.0];
  const supraThresh = options.supraphysiologicThresholdPgMl ?? 300.0;
  const isCalibrated = Boolean(options.calibration);

  const baseSim = simulateMultiDrugPK(events, profile, {
    startTimeHours: options.startTimeHours,
    endTimeHours: options.endTimeHours,
    maxGridSteps: options.maxGridSteps ?? 600,
    calibration: options.calibration,
  });

  if (baseSim.timeline.length === 0) {
    return {
      method,
      sampleCount: 0,
      isPosteriorCalibrated: isCalibrated,
      governingEvidenceTier: baseSim.provenance.governingTier,
      outOfValidatedBounds: baseSim.provenance.outOfValidatedBoundsCount > 0,
      points: [],
    };
  }

  const patchWindows = pairPatchWindows(events);
  const activeBucketsSet = new Set<CalibrationRouteBucket>();
  const bucketWorstTier = new Map<CalibrationRouteBucket, EvidenceTier>();
  const bucketAnyOob = new Map<CalibrationRouteBucket, boolean>();
  let governingEvidenceTier: EvidenceTier = 'tier_a_human_pk';
  let anyE2OutOfBounds = false;

  for (const ev of events) {
    const b = classifyE2RouteBucket(ev);
    if (b && ev.doseMg > 0) {
      activeBucketsSet.add(b);
      const rep = evaluateDoseEventProvenance(ev);
      const prevTier = bucketWorstTier.get(b) ?? 'tier_a_human_pk';
      if (evidenceTierRank(rep.governingTier) > evidenceTierRank(prevTier)) {
        bucketWorstTier.set(b, rep.governingTier);
      } else if (!bucketWorstTier.has(b)) {
        bucketWorstTier.set(b, rep.governingTier);
      }
      if (rep.outOfValidatedBounds) {
        bucketAnyOob.set(b, true);
        anyE2OutOfBounds = true;
      }
      if (evidenceTierRank(rep.governingTier) > evidenceTierRank(governingEvidenceTier)) {
        governingEvidenceTier = rep.governingTier;
      }
    }
  }
  const activeBuckets = [...activeBucketsSet];

  if (activeBuckets.length === 0) {
    const pts: EstradiolQuantilePoint[] = baseSim.timeline.map((pt) => {
      const c = pt.estradiolPgMl;
      return {
        timeHours: pt.timeHours,
        p05PgMl: c,
        p25PgMl: c,
        p50PgMl: c,
        p75PgMl: c,
        p95PgMl: c,
        meanPgMl: c,
        geometricCvPct: 0,
        probInTargetWindow: c >= targetWin[0] && c <= targetWin[1] ? 1.0 : 0.0,
        probSupraphysiologic: c > supraThresh ? 1.0 : 0.0,
      };
    });
    return {
      method,
      sampleCount: 1,
      isPosteriorCalibrated: isCalibrated,
      governingEvidenceTier: baseSim.provenance.governingTier,
      outOfValidatedBounds: baseSim.provenance.outOfValidatedBoundsCount > 0,
      points: pts,
    };
  }

  // Build 2x2 Cholesky factor L_b for each active route bucket over [delta_beta, delta_alpha]
  // such that [dBeta, dAlpha]^T = [l11 * z1, l21 * z1 + l22 * z2]^T.
  interface BucketCholesky {
    readonly bucket: CalibrationRouteBucket;
    readonly meanAmp: number;
    readonly meanK1: number;
    readonly l11: number;
    readonly l21: number;
    readonly l22: number;
    readonly anchorSensitivity: number; // Trough d(ln C)/d(ln k1) anchor when unidentifiable
    readonly sigmaIntra: number;
  }

  const epiScale = Math.max(0.0, options.epistemicVarianceScale ?? 1.0);
  const epistemicLogSds = (tier: EvidenceTier): readonly [number, number] => {
    switch (tier) {
      case 'tier_a_human_pk':
        return [0.0, 0.0];
      case 'tier_b_animal_or_ivpt':
        return [0.12, 0.14];
      case 'tier_c_indirect_literature':
        return [0.22, 0.24];
      case 'tier_d_mechanistic_prior':
        return [0.36, 0.38];
    }
  };

  const bucketModels: BucketCholesky[] = activeBuckets.map((b) => {
    const prior = ROUTE_UNCERTAINTY_PRIORS[b];
    const calEst = options.calibration?.estimates[b];
    const bTier = bucketWorstTier.get(b) ?? 'tier_a_human_pk';
    const bOob = bucketAnyOob.get(b) ?? false;
    const [epiAmpRaw, epiK1Raw] = epistemicLogSds(bTier);
    const oobSd = bOob ? 0.12 : 0.0;
    const eAmpSq = (epiScale * epiAmpRaw) * (epiScale * epiAmpRaw) + (epiScale * oobSd) * (epiScale * oobSd);
    const eK1Sq = (epiScale * epiK1Raw) * (epiScale * epiK1Raw) + (epiScale * oobSd) * (epiScale * oobSd);

    if (!calEst || calEst.effectiveLabCount === 0) {
      const s1 = Math.sqrt(prior.sigmaLogAmp * prior.sigmaLogAmp + eAmpSq);
      const s2 = Math.sqrt(prior.sigmaLogK1 * prior.sigmaLogK1 + eK1Sq);
      const rho = prior.rhoAmpK1;
      return {
        bucket: b,
        meanAmp: 1.0,
        meanK1: 1.0,
        l11: s1,
        l21: rho * s2,
        l22: Math.sqrt(Math.max(0.0, 1.0 - rho * rho)) * s2,
        anchorSensitivity: 0.0,
        sigmaIntra: prior.sigmaIntraLog,
      };
    }

    if (calEst.phaseIdentifiable) {
      // Multi-phase individual labs shrink structural epistemic variance to 0.35x SD (0.1225x variance)
      const baseS1 = Math.max(0.08, calEst.logAmplitudeSd);
      const baseS2 = Math.max(0.10, prior.sigmaLogK1 * 0.42);
      const s1 = Math.sqrt(baseS1 * baseS1 + 0.1225 * eAmpSq);
      const s2 = Math.sqrt(baseS2 * baseS2 + 0.1225 * eK1Sq);
      const rho = -0.25;
      return {
        bucket: b,
        meanAmp: calEst.amplitudeScale,
        meanK1: calEst.absorptionRateScale,
        l11: s1,
        l21: rho * s2,
        l22: Math.sqrt(1.0 - rho * rho) * s2,
        anchorSensitivity: 0.0,
        sigmaIntra: prior.sigmaIntraLog * 0.85,
      };
    }

    // Single-phase / trough-calibrated regime: trough pins amplitude while unobserved k1 retains epistemic variance
    const s1 = Math.max(0.08, calEst.logAmplitudeSd);
    const s2 = Math.sqrt(prior.sigmaLogK1 * prior.sigmaLogK1 + eK1Sq);
    // Typical day-7 trough elasticity d(ln C_trough)/d(ln k1) for oil esters is negative (~ -0.85 to -1.15)
    const sTrough = (b === 'e2_injection_oil' || b === 'e2_injection_aqueous') ? -0.95 : -0.35;
    return {
      bucket: b,
      meanAmp: calEst.amplitudeScale,
      meanK1: calEst.absorptionRateScale,
      l11: s1,
      l21: 0.0,
      l22: s2,
      anchorSensitivity: sTrough,
      sigmaIntra: prior.sigmaIntraLog * 0.90,
    };
  });

  // Precompute baseline SHBG-MCR ratio on the simulation grid so trajectories inherit dynamic SHBG coupling cleanly
  const grid = baseSim.timeline.map((p) => p.timeHours);
  const nGrid = grid.length;
  const baseEndo = Math.max(0.0, profile.endogenousE2PgMl ?? 0.0);

  const mcrMultiplierGrid = new Array<number>(nGrid).fill(1.0);
  const bucketEvents = new Map<CalibrationRouteBucket, DoseEvent[]>();
  for (const bm of bucketModels) bucketEvents.set(bm.bucket, []);
  for (const ev of events) {
    const b = classifyE2RouteBucket(ev);
    if (b && bucketEvents.has(b)) bucketEvents.get(b)!.push(ev);
  }

  for (let i = 0; i < nGrid; i++) {
    const tH = grid[i]!;
    let rawCal = baseEndo;
    for (const bm of bucketModels) {
      for (const ev of bucketEvents.get(bm.bucket)!) {
        if (ev.timeHours >= tH) continue;
        rawCal += evaluateEstrogenEventAt(ev, tH, profile, patchWindows, bm.meanAmp, bm.meanK1).estradiolPgMl;
      }
    }
    mcrMultiplierGrid[i] = rawCal > 0.5 ? baseSim.timeline[i]!.estradiolPgMl / rawCal : 1.0;
  }

  const evalTrajectoryGrid = (zVector: readonly number[]): Float64Array => {
    const out = new Float64Array(nGrid);
    const ampByB = new Array<number>(bucketModels.length);
    const k1ByB = new Array<number>(bucketModels.length);

    for (let m = 0; m < bucketModels.length; m++) {
      const bm = bucketModels[m]!;
      const z1 = zVector[2 * m]!;
      const z2 = zVector[2 * m + 1]!;
      const dAlpha = bm.l21 * z1 + bm.l22 * z2;
      // Apply trough-pinning compensation when anchorSensitivity != 0
      const dBeta = bm.l11 * z1 - bm.anchorSensitivity * dAlpha;
      ampByB[m] = bm.meanAmp * Math.exp(dBeta);
      k1ByB[m] = bm.meanK1 * Math.exp(dAlpha);
    }

    // Last latent dimension represents individual SHBG / residual MCR shift
    const zShbg = zVector[2 * bucketModels.length] ?? 0.0;
    const shbgMcrPerturb = Math.exp(0.11 * zShbg);

    for (let i = 0; i < nGrid; i++) {
      const tH = grid[i]!;
      let sum = baseEndo;
      for (let m = 0; m < bucketModels.length; m++) {
        const bm = bucketModels[m]!;
        const amp = ampByB[m]!;
        const k1s = k1ByB[m]!;
        for (const ev of bucketEvents.get(bm.bucket)!) {
          if (ev.timeHours >= tH) continue;
          sum += evaluateEstrogenEventAt(ev, tH, profile, patchWindows, amp, k1s).estradiolPgMl;
        }
      }
      out[i] = sum * mcrMultiplierGrid[i]! * shbgMcrPerturb;
    }
    return out;
  };

  const dim = 2 * bucketModels.length + 1;
  const avgSigmaIntra =
    bucketModels.reduce((acc, b) => acc + b.sigmaIntra, 0) / Math.max(1, bucketModels.length);

  if (method === 'unscented_ut') {
    // Scaled Unscented Transform with 2*dim + 1 deterministic sigma points (step sqrt(dim + kappa), kappa = 1)
    const kappa = 1.0;
    const step = Math.sqrt(dim + kappa);
    const w0 = kappa / (dim + kappa);
    const wi = 0.5 / (dim + kappa);

    const sigmaCurves: Float64Array[] = [];
    const weights: number[] = [];

    sigmaCurves.push(evalTrajectoryGrid(new Array<number>(dim).fill(0.0)));
    weights.push(w0);

    for (let d = 0; d < dim; d++) {
      const zp = new Array<number>(dim).fill(0.0);
      zp[d] = step;
      sigmaCurves.push(evalTrajectoryGrid(zp));
      weights.push(wi);

      const zm = new Array<number>(dim).fill(0.0);
      zm[d] = -step;
      sigmaCurves.push(evalTrajectoryGrid(zm));
      weights.push(wi);
    }

    const points: EstradiolQuantilePoint[] = new Array<EstradiolQuantilePoint>(nGrid);
    for (let i = 0; i < nGrid; i++) {
      let muLog = 0.0;
      for (let s = 0; s < sigmaCurves.length; s++) {
        muLog += weights[s]! * Math.log(Math.max(0.1, sigmaCurves[s]![i]!));
      }
      let varLog = avgSigmaIntra * avgSigmaIntra;
      for (let s = 0; s < sigmaCurves.length; s++) {
        const diff = Math.log(Math.max(0.1, sigmaCurves[s]![i]!)) - muLog;
        varLog += weights[s]! * diff * diff;
      }
      const sdLog = Math.sqrt(Math.max(1e-8, varLog));
      const p50 = Math.exp(muLog);
      const mean = Math.exp(muLog + 0.5 * varLog);
      const gCv = Math.sqrt(Math.max(0.0, Math.exp(varLog) - 1.0)) * 100.0;

      const zLow = (Math.log(Math.max(0.1, targetWin[0])) - muLog) / sdLog;
      const zHigh = (Math.log(Math.max(0.1, targetWin[1])) - muLog) / sdLog;
      const zSupra = (Math.log(Math.max(0.1, supraThresh)) - muLog) / sdLog;

      points[i] = {
        timeHours: grid[i]!,
        p05PgMl: Math.exp(muLog - 1.6448536 * sdLog),
        p25PgMl: Math.exp(muLog - 0.6744898 * sdLog),
        p50PgMl: p50,
        p75PgMl: Math.exp(muLog + 0.6744898 * sdLog),
        p95PgMl: Math.exp(muLog + 1.6448536 * sdLog),
        meanPgMl: mean,
        geometricCvPct: gCv,
        probInTargetWindow: Math.max(0.0, Math.min(1.0, standardNormalCdf(zHigh) - standardNormalCdf(zLow))),
        probSupraphysiologic: Math.max(0.0, Math.min(1.0, 1.0 - standardNormalCdf(zSupra))),
      };
    }

    return {
      method,
      sampleCount: sigmaCurves.length,
      isPosteriorCalibrated: isCalibrated,
      governingEvidenceTier,
      outOfValidatedBounds: anyE2OutOfBounds,
      points,
    };
  }

  // Deterministic Low-Discrepancy Halton Quasi-Monte Carlo
  const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59];
  const nSamples = Math.max(32, Math.min(1024, options.qmcSampleCount ?? 128));
  const trajectories: Float64Array[] = new Array<Float64Array>(nSamples);

  for (let s = 0; s < nSamples; s++) {
    const zVec = new Array<number>(dim);
    // Skip first 16 Halton indices to avoid initial low-index correlation across prime bases
    const hIdx = s + 17;
    for (let d = 0; d < dim; d++) {
      const u = haltonSequence(hIdx, PRIMES[d % PRIMES.length]!);
      zVec[d] = inverseStandardNormalCdf(u);
    }
    const curve = evalTrajectoryGrid(zVec);
    // Fold residual intra-individual / assay noise deterministically via extra prime base
    const zIntra = inverseStandardNormalCdf(haltonSequence(hIdx, PRIMES[(dim + 1) % PRIMES.length]!));
    const intraMult = Math.exp(avgSigmaIntra * zIntra);
    for (let i = 0; i < nGrid; i++) {
      curve[i] = curve[i]! * intraMult;
    }
    trajectories[s] = curve;
  }

  const points: EstradiolQuantilePoint[] = new Array<EstradiolQuantilePoint>(nGrid);
  const col = new Array<number>(nSamples);

  for (let i = 0; i < nGrid; i++) {
    let sum = 0.0;
    let sumLog = 0.0;
    let sumLog2 = 0.0;
    let inWin = 0;
    let supra = 0;

    for (let s = 0; s < nSamples; s++) {
      const val = trajectories[s]![i]!;
      col[s] = val;
      sum += val;
      const lv = Math.log(Math.max(0.1, val));
      sumLog += lv;
      sumLog2 += lv * lv;
      if (val >= targetWin[0] && val <= targetWin[1]) inWin++;
      if (val > supraThresh) supra++;
    }
    col.sort((a, b) => a - b);

    const meanLog = sumLog / nSamples;
    const varLog = Math.max(0.0, sumLog2 / nSamples - meanLog * meanLog);
    const gCv = Math.sqrt(Math.max(0.0, Math.exp(varLog) - 1.0)) * 100.0;

    points[i] = {
      timeHours: grid[i]!,
      p05PgMl: linearQuantileSorted(col, 0.05),
      p25PgMl: linearQuantileSorted(col, 0.25),
      p50PgMl: linearQuantileSorted(col, 0.50),
      p75PgMl: linearQuantileSorted(col, 0.75),
      p95PgMl: linearQuantileSorted(col, 0.95),
      meanPgMl: sum / nSamples,
      geometricCvPct: gCv,
      probInTargetWindow: inWin / nSamples,
      probSupraphysiologic: supra / nSamples,
    };
  }

  return {
    method,
    sampleCount: nSamples,
    isPosteriorCalibrated: isCalibrated,
    governingEvidenceTier,
    outOfValidatedBounds: anyE2OutOfBounds,
    points,
  };
}