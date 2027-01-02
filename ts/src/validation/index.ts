import {
  calibratePersonalPK,
  computePredictionIntervals,
  simulateMultiDrugPK,
  type AssayPlatform,
  type DoseEvent,
  type EstradiolQuantilePoint,
  type LabObservation,
  type PatientProfile,
  type TimePointState,
} from '../openhrt_pk_kernel.js';
import type { EvidenceTier } from '../provenance/index.js';

export type ClinicalEndpointMetric = 'cmax' | 'cavg' | 'cmin' | 'conc_at_time';

export type ClinicalTargetAnalyte =
  | 'estradiol_pg_ml'
  | 'progesterone_ng_ml'
  | 'cpa_ng_ml'
  | 'gnrh_peptide_ng_ml'
  | 'testosterone_ng_dl';

export type ValidationRouteCategory =
  | 'injectable_oil'
  | 'injectable_aqueous'
  | 'transdermal_gel'
  | 'transdermal_spray'
  | 'transdermal_patch'
  | 'oral'
  | 'sublingual'
  | 'rectal_vaginal'
  | 'adjunct_oral_depot';

export interface EmpiricalClinicalEndpoint {
  readonly id: string;
  readonly studyCitation: string;
  readonly sampleSizeN: number;
  readonly assayPlatform: AssayPlatform;
  readonly evidenceTier: EvidenceTier;
  readonly routeCategory: ValidationRouteCategory;
  readonly analyte: ClinicalTargetAnalyte;
  readonly metric: ClinicalEndpointMetric;
  readonly evalWindowHours: readonly [number, number];
  readonly sampleTimeHours?: number;
  readonly observedValue: number;
  readonly profile: PatientProfile;
  readonly events: readonly DoseEvent[];
  readonly notes?: string;
}

export interface EndpointEvaluationRecord {
  readonly endpointId: string;
  readonly studyCitation: string;
  readonly routeCategory: ValidationRouteCategory;
  readonly assayPlatform: AssayPlatform;
  readonly analyte: ClinicalTargetAnalyte;
  readonly metric: ClinicalEndpointMetric;
  readonly observedValue: number;
  readonly predictedPointValue: number;
  readonly percentageErrorPct: number;
  readonly absPercentageErrorPct: number;
  readonly logResidual: number;
  readonly withinTwoFold: boolean;
  readonly pi50Bounds?: readonly [number, number];
  readonly pi90Bounds?: readonly [number, number];
  readonly coveredByPi50?: boolean;
  readonly coveredByPi90?: boolean;
}

export interface ValidationStratumMetrics {
  readonly count: number;
  readonly mdpePct: number;
  readonly mdapePct: number;
  readonly logRmse: number;
  readonly withinTwoFoldPct: number;
}

export interface EmpiricalValidationSummary {
  readonly endpointCount: number;
  readonly estradiolPiEndpointCount: number;
  readonly mdpePct: number;
  readonly mdapePct: number;
  readonly logRmse: number;
  readonly withinTwoFoldPct: number;
  readonly picp50Pct: number;
  readonly picp90Pct: number;
  readonly byRouteCategory: Readonly<Record<string, ValidationStratumMetrics>>;
  readonly byAssayPlatform: Readonly<Record<string, ValidationStratumMetrics>>;
  readonly records: readonly EndpointEvaluationRecord[];
}

export interface LongitudinalHoldoutCase {
  readonly id: string;
  readonly description: string;
  readonly profile: PatientProfile;
  readonly events: readonly DoseEvent[];
  readonly calibrationLabs: readonly LabObservation[];
  readonly holdoutLabs: readonly LabObservation[];
}

export interface LongitudinalHoldoutSummary {
  readonly caseCount: number;
  readonly holdoutDrawCount: number;
  readonly uncalibratedMdapePct: number;
  readonly calibratedMdapePct: number;
  readonly relativeErrorReductionPct: number;
  readonly calibratedPicp90Pct: number;
}

function readAnalyte(pt: TimePointState, analyte: ClinicalTargetAnalyte): number {
  switch (analyte) {
    case 'estradiol_pg_ml':
      return pt.estradiolPgMl;
    case 'progesterone_ng_ml':
      return pt.progesteroneNgMl;
    case 'cpa_ng_ml':
      return pt.cpaNgMl;
    case 'gnrh_peptide_ng_ml':
      return pt.gnrhPeptideNgMl;
    case 'testosterone_ng_dl':
      return pt.testosteroneNgDl;
  }
}

function interpolateSeriesAt<T extends { readonly timeHours: number }>(
  pts: readonly T[],
  targetH: number,
  getter: (p: T) => number,
): number {
  if (pts.length === 0) return 0;
  if (targetH <= pts[0]!.timeHours) return getter(pts[0]!);
  const last = pts[pts.length - 1]!;
  if (targetH >= last.timeHours) return getter(last);
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1]!;
    const p1 = pts[i]!;
    if (targetH <= p1.timeHours) {
      const span = Math.max(1e-9, p1.timeHours - p0.timeHours);
      const alpha = (targetH - p0.timeHours) / span;
      return getter(p0) + alpha * (getter(p1) - getter(p0));
    }
  }
  return getter(last);
}

function evaluateMetricOnWindow<T extends { readonly timeHours: number }>(
  pts: readonly T[],
  tStart: number,
  tEnd: number,
  metric: ClinicalEndpointMetric,
  sampleTimeHours: number | undefined,
  getter: (p: T) => number,
): number {
  if (metric === 'conc_at_time') {
    const t = sampleTimeHours ?? 0.5 * (tStart + tEnd);
    return interpolateSeriesAt(pts, t, getter);
  }
  const win = pts.filter((p) => p.timeHours >= tStart - 1e-6 && p.timeHours <= tEnd + 1e-6);
  if (win.length === 0) return 0;

  if (metric === 'cmax') {
    let m = -Infinity;
    for (const p of win) {
      const v = getter(p);
      if (v > m) m = v;
    }
    return Math.max(0, m);
  }

  if (metric === 'cmin') {
    let m = Infinity;
    for (const p of win) {
      const v = getter(p);
      if (v < m) m = v;
    }
    return Number.isFinite(m) ? Math.max(0, m) : 0;
  }

  // Trapezoidal time-weighted average (Cavg)
  let auc = 0;
  for (let i = 1; i < win.length; i++) {
    const dt = win[i]!.timeHours - win[i - 1]!.timeHours;
    auc += 0.5 * (getter(win[i - 1]!) + getter(win[i]!)) * dt;
  }
  const duration = Math.max(1e-9, win[win.length - 1]!.timeHours - win[0]!.timeHours);
  return auc / duration;
}


function medianSorted(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const mid = (sorted.length - 1) * 0.5;
  const lo = Math.floor(mid);
  const hi = Math.ceil(mid);
  return sorted[lo]! + (mid - lo) * (sorted[hi]! - sorted[lo]!);
}

function computeStratumMetrics(recs: readonly EndpointEvaluationRecord[]): ValidationStratumMetrics {
  if (recs.length === 0) {
    return { count: 0, mdpePct: 0, mdapePct: 0, logRmse: 0, withinTwoFoldPct: 0 };
  }
  const pes = recs.map((r) => r.percentageErrorPct).sort((a, b) => a - b);
  const apes = recs.map((r) => r.absPercentageErrorPct).sort((a, b) => a - b);
  let sumSqLog = 0;
  let twoFoldHits = 0;
  for (const r of recs) {
    sumSqLog += r.logResidual * r.logResidual;
    if (r.withinTwoFold) twoFoldHits += 1;
  }
  return {
    count: recs.length,
    mdpePct: medianSorted(pes),
    mdapePct: medianSorted(apes),
    logRmse: Math.sqrt(sumSqLog / recs.length),
    withinTwoFoldPct: (100 * twoFoldHits) / recs.length,
  };
}

/**
 * Evaluates out-of-sample / published clinical PK endpoints against uncalibrated prior simulation
 * and (for `estradiol_pg_ml`) 50% / 90% Quasi-Monte Carlo prediction intervals, returning standard
 * population-PK external validation metrics (`MdPE`, `MdAPE`, `LogRMSE`, 2-fold accuracy, `PICP_50`, `PICP_90`).
 */
export function evaluateEmpiricalClinicalValidation(
  endpoints: readonly EmpiricalClinicalEndpoint[],
): EmpiricalValidationSummary {
  const records: EndpointEvaluationRecord[] = [];

  for (const ep of endpoints) {
    const [tStart, tEnd] = ep.evalWindowHours;
    const sim = simulateMultiDrugPK(ep.events, ep.profile, {
      startTimeHours: tStart,
      endTimeHours: tEnd,
      maxGridSteps: 1200,
    });

    const pred = Math.max(
      1e-6,
      evaluateMetricOnWindow(
        sim.timeline,
        tStart,
        tEnd,
        ep.metric,
        ep.sampleTimeHours,
        (p) => readAnalyte(p, ep.analyte),
      ),
    );
    const obs = Math.max(1e-6, ep.observedValue);
    const pe = ((pred - obs) / obs) * 100.0;
    const ape = Math.abs(pe);
    const logRes = Math.log(pred / obs);
    const ratio = pred / obs;
    const withinTwoFold = ratio >= 0.5 && ratio <= 2.0;

    let pi50Bounds: readonly [number, number] | undefined;
    let pi90Bounds: readonly [number, number] | undefined;
    let coveredByPi50: boolean | undefined;
    let coveredByPi90: boolean | undefined;

    if (ep.analyte === 'estradiol_pg_ml') {
      const pi = computePredictionIntervals(ep.events, ep.profile, {
        startTimeHours: tStart,
        endTimeHours: tEnd,
        method: 'quasi_monte_carlo',
        qmcSampleCount: 128,
      });
      const evalQuantile = (getter: (q: EstradiolQuantilePoint) => number): number =>
        evaluateMetricOnWindow(pi.points, tStart, tEnd, ep.metric, ep.sampleTimeHours, getter);

      const p05 = evalQuantile((q) => q.p05PgMl);
      const p25 = evalQuantile((q) => q.p25PgMl);
      const p75 = evalQuantile((q) => q.p75PgMl);
      const p95 = evalQuantile((q) => q.p95PgMl);
      pi50Bounds = [p25, p75];
      pi90Bounds = [p05, p95];
      coveredByPi50 = obs >= p25 && obs <= p75;
      coveredByPi90 = obs >= p05 && obs <= p95;
    }

    records.push({
      endpointId: ep.id,
      studyCitation: ep.studyCitation,
      routeCategory: ep.routeCategory,
      assayPlatform: ep.assayPlatform,
      analyte: ep.analyte,
      metric: ep.metric,
      observedValue: ep.observedValue,
      predictedPointValue: pred,
      percentageErrorPct: pe,
      absPercentageErrorPct: ape,
      logResidual: logRes,
      withinTwoFold,
      pi50Bounds,
      pi90Bounds,
      coveredByPi50,
      coveredByPi90,
    });
  }

  const overall = computeStratumMetrics(records);
  const e2Recs = records.filter((r) => r.coveredByPi90 !== undefined);
  const picp50Pct =
    e2Recs.length > 0
      ? (100 * e2Recs.filter((r) => r.coveredByPi50).length) / e2Recs.length
      : 0;
  const picp90Pct =
    e2Recs.length > 0
      ? (100 * e2Recs.filter((r) => r.coveredByPi90).length) / e2Recs.length
      : 0;

  const byRoute: Record<string, ValidationStratumMetrics> = {};
  const byAssay: Record<string, ValidationStratumMetrics> = {};

  const routeKeys = Array.from(new Set(records.map((r) => r.routeCategory)));
  for (const rk of routeKeys) {
    byRoute[rk] = computeStratumMetrics(records.filter((r) => r.routeCategory === rk));
  }
  const assayKeys = Array.from(new Set(records.map((r) => r.assayPlatform)));
  for (const ak of assayKeys) {
    byAssay[ak] = computeStratumMetrics(records.filter((r) => r.assayPlatform === ak));
  }

  return {
    endpointCount: records.length,
    estradiolPiEndpointCount: e2Recs.length,
    mdpePct: overall.mdpePct,
    mdapePct: overall.mdapePct,
    logRmse: overall.logRmse,
    withinTwoFoldPct: overall.withinTwoFoldPct,
    picp50Pct,
    picp90Pct,
    byRouteCategory: byRoute,
    byAssayPlatform: byAssay,
    records,
  };
}

/**
 * Leave-future-out longitudinal calibration benchmark: calibrates on early historical draws
 * (`calibrationLabs`) and evaluates predictive error & 90% interval coverage on strictly held-out
 * future draws (`holdoutLabs`).
 */
export function evaluateLongitudinalLeaveFutureOutValidation(
  cases: readonly LongitudinalHoldoutCase[],
): LongitudinalHoldoutSummary {
  const uncalApes: number[] = [];
  const calApes: number[] = [];
  let covered90 = 0;
  let totalHoldouts = 0;

  for (const c of cases) {
    if (c.holdoutLabs.length === 0) continue;
    const minH = Math.min(...c.holdoutLabs.map((l) => l.timeHours)) - 2.0;
    const maxH = Math.max(...c.holdoutLabs.map((l) => l.timeHours)) + 2.0;

    const uncalSim = simulateMultiDrugPK(c.events, c.profile, {
      startTimeHours: minH,
      endTimeHours: maxH,
      maxGridSteps: 800,
    });
    const cal = calibratePersonalPK(c.events, c.calibrationLabs, c.profile);
    const calSim = simulateMultiDrugPK(c.events, c.profile, {
      startTimeHours: minH,
      endTimeHours: maxH,
      maxGridSteps: 800,
      calibration: cal,
    });
    const calPi = computePredictionIntervals(c.events, c.profile, {
      startTimeHours: minH,
      endTimeHours: maxH,
      method: 'quasi_monte_carlo',
      qmcSampleCount: 128,
      calibration: cal,
    });

    for (const hLab of c.holdoutLabs) {
      const obs = Math.max(1e-6, hLab.measuredValue);
      const predUncal = interpolateSeriesAt(
        uncalSim.timeline,
        hLab.timeHours,
        (p) => p.estradiolPgMl,
      );
      const predCal = interpolateSeriesAt(
        calSim.timeline,
        hLab.timeHours,
        (p) => p.estradiolPgMl,
      );
      const p05 = interpolateSeriesAt(calPi.points, hLab.timeHours, (q) => q.p05PgMl);
      const p95 = interpolateSeriesAt(calPi.points, hLab.timeHours, (q) => q.p95PgMl);

      uncalApes.push((Math.abs(predUncal - obs) / obs) * 100.0);
      calApes.push((Math.abs(predCal - obs) / obs) * 100.0);
      if (obs >= p05 && obs <= p95) covered90 += 1;
      totalHoldouts += 1;
    }
  }

  uncalApes.sort((a, b) => a - b);
  calApes.sort((a, b) => a - b);
  const uncalMdape = uncalApes.length > 0 ? medianSorted(uncalApes) : 0;
  const calMdape = calApes.length > 0 ? medianSorted(calApes) : 0;

  return {
    caseCount: cases.length,
    holdoutDrawCount: totalHoldouts,
    uncalibratedMdapePct: uncalMdape,
    calibratedMdapePct: calMdape,
    relativeErrorReductionPct:
      uncalMdape > 1e-9 ? ((uncalMdape - calMdape) / uncalMdape) * 100.0 : 0,
    calibratedPicp90Pct: totalHoldouts > 0 ? (100.0 * covered90) / totalHoldouts : 0,
  };
}
