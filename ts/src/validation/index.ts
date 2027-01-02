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
  readonly observedCvPct?: number;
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
  readonly observedCvPct?: number;
  readonly predictedPointValue: number;
  readonly percentageErrorPct: number;
  readonly absPercentageErrorPct: number;
  readonly logResidual: number;
  readonly withinTwoFold: boolean;
  readonly pi50Bounds?: readonly [number, number];
  readonly pi90Bounds?: readonly [number, number];
  readonly coveredByPi50?: boolean;
  readonly coveredByPi90?: boolean;
  readonly winkler50Log?: number;
  readonly winkler90Log?: number;
  readonly spanRatio90?: number;
  readonly predictedGeometricCvPct?: number;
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
  readonly meanWinkler50Log: number;
  readonly meanWinkler90Log: number;
  readonly medianSpanRatio90: number;
  readonly medianPredToObsCvRatio: number;
  readonly byRouteCategory: Readonly<Record<string, ValidationStratumMetrics>>;
  readonly byAssayPlatform: Readonly<Record<string, ValidationStratumMetrics>>;
  readonly records: readonly EndpointEvaluationRecord[];
}

export interface EpistemicSensitivityRow {
  readonly epistemicScale: number;
  readonly picp50Pct: number;
  readonly picp90Pct: number;
  readonly meanWinkler50Log: number;
  readonly meanWinkler90Log: number;
  readonly medianSpanRatio90: number;
}

export interface ClinicalTimeSeriesPoint {
  readonly timeHours: number;
  readonly observedMean: number;
  readonly observedCvPct?: number;
}

export interface ClinicalTimeSeriesStudy {
  readonly studyId: string;
  readonly studyCitation: string;
  readonly sampleSizeN: number;
  readonly assayPlatform: AssayPlatform;
  readonly evidenceTier: EvidenceTier;
  readonly routeCategory: ValidationRouteCategory;
  readonly analyte: ClinicalTargetAnalyte;
  readonly profile: PatientProfile;
  readonly events: readonly DoseEvent[];
  readonly points: readonly ClinicalTimeSeriesPoint[];
}

export interface LeaveOneStudyOutFoldRecord {
  readonly studyId: string;
  readonly routeCategory: ValidationRouteCategory;
  readonly analyte: ClinicalTargetAnalyte;
  readonly pointCount: number;
  readonly zeroShotMdpePct: number;
  readonly zeroShotMdapePct: number;
  readonly zeroShotLogRmse: number;
  readonly withinTwoFoldPct: number;
  readonly learnedCrossStudyLogOffset: number;
  readonly losoTransferMdapePct: number;
  readonly losoTransferLogRmse: number;
  readonly meanWinkler90Log?: number;
}

export interface LeaveOneStudyOutSummary {
  readonly studyCount: number;
  readonly totalTimePoints: number;
  readonly zeroShotMdpePct: number;
  readonly zeroShotMdapePct: number;
  readonly zeroShotLogRmse: number;
  readonly zeroShotWithinTwoFoldPct: number;
  readonly losoTransferMdapePct: number;
  readonly losoTransferLogRmse: number;
  readonly meanEstradiolWinkler90Log: number;
  readonly folds: readonly LeaveOneStudyOutFoldRecord[];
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
  readonly meanCalibratedWinkler90Log: number;
}

/**
 * Standardized schema for ingesting de-identified real-world individual patient longitudinal blood-draw
 * records to validate individual-level 50% / 90% empirical interval coverage (`PICP_50` ~ 50%, `PICP_90` ~ 90%)
 * and leave-future-out calibration generalization.
 */
export interface IndividualLongitudinalCohortRecord {
  readonly subjectId: string;
  readonly profile: PatientProfile;
  readonly events: readonly DoseEvent[];
  readonly bloodDraws: readonly LabObservation[];
  /** Number of initial chronological draws used for coordinate-MAP calibration (`0` = pure prior evaluation). */
  readonly calibrationSplitCount?: number;
}

export interface IndividualCohortValidationSummary {
  readonly subjectCount: number;
  readonly evaluatedDrawCount: number;
  readonly mdpePct: number;
  readonly mdapePct: number;
  readonly picp50Pct: number;
  readonly picp90Pct: number;
  readonly meanWinkler50Log: number;
  readonly meanWinkler90Log: number;
}

/**
 * Proper log-space Winkler Interval Score `S_alpha(L, U; y)` (Gneiting & Raftery 2007, JASA 102:359-378).
 * Rewards sharp (narrow) intervals `ln(U / L)` while penalizing coverage misses by `(2 / alpha) * distance`.
 * Lower values indicate better simultaneous interval sharpness and probabilistic calibration.
 */
export function computeLogWinklerScore(
  lowerBound: number,
  upperBound: number,
  observed: number,
  alpha: number,
): number {
  const a = Math.min(0.99, Math.max(0.01, alpha));
  const l = Math.log(Math.max(1e-6, Math.min(lowerBound, upperBound)));
  const u = Math.log(Math.max(1e-6, Math.max(lowerBound, upperBound)));
  const y = Math.log(Math.max(1e-6, observed));
  let score = u - l;
  if (y < l) {
    score += (2.0 / a) * (l - y);
  } else if (y > u) {
    score += (2.0 / a) * (y - u);
  }
  return score;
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
 * population-PK accuracy (`MdPE`, `MdAPE`, `LogRMSE`, 2-fold rate) plus proper log-space **Winkler
 * Interval Scores** (`S_0.50`, `S_0.10`), `P95/P05` span ratios, and predicted-vs-published `%CV` dispersion ratios.
 */
export function evaluateEmpiricalClinicalValidation(
  endpoints: readonly EmpiricalClinicalEndpoint[],
  options: { readonly epistemicVarianceScale?: number } = {},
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
    let winkler50Log: number | undefined;
    let winkler90Log: number | undefined;
    let spanRatio90: number | undefined;
    let predictedGeometricCvPct: number | undefined;

    if (ep.analyte === 'estradiol_pg_ml') {
      const pi = computePredictionIntervals(ep.events, ep.profile, {
        startTimeHours: tStart,
        endTimeHours: tEnd,
        method: 'quasi_monte_carlo',
        qmcSampleCount: 128,
        epistemicVarianceScale: options.epistemicVarianceScale,
      });
      const evalQuantile = (getter: (q: EstradiolQuantilePoint) => number): number =>
        evaluateMetricOnWindow(pi.points, tStart, tEnd, ep.metric, ep.sampleTimeHours, getter);

      const p05 = Math.max(1e-6, evalQuantile((q) => q.p05PgMl));
      const p25 = Math.max(1e-6, evalQuantile((q) => q.p25PgMl));
      const p75 = Math.max(p25, evalQuantile((q) => q.p75PgMl));
      const p95 = Math.max(p05, evalQuantile((q) => q.p95PgMl));
      pi50Bounds = [p25, p75];
      pi90Bounds = [p05, p95];
      coveredByPi50 = obs >= p25 && obs <= p75;
      coveredByPi90 = obs >= p05 && obs <= p95;
      winkler50Log = computeLogWinklerScore(p25, p75, obs, 0.50);
      winkler90Log = computeLogWinklerScore(p05, p95, obs, 0.10);
      spanRatio90 = p95 / p05;
      predictedGeometricCvPct = evalQuantile((q) => q.geometricCvPct);
    }

    records.push({
      endpointId: ep.id,
      studyCitation: ep.studyCitation,
      routeCategory: ep.routeCategory,
      assayPlatform: ep.assayPlatform,
      analyte: ep.analyte,
      metric: ep.metric,
      observedValue: ep.observedValue,
      observedCvPct: ep.observedCvPct,
      predictedPointValue: pred,
      percentageErrorPct: pe,
      absPercentageErrorPct: ape,
      logResidual: logRes,
      withinTwoFold,
      pi50Bounds,
      pi90Bounds,
      coveredByPi50,
      coveredByPi90,
      winkler50Log,
      winkler90Log,
      spanRatio90,
      predictedGeometricCvPct,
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

  const meanWinkler50Log =
    e2Recs.length > 0
      ? e2Recs.reduce((acc, r) => acc + (r.winkler50Log ?? 0), 0) / e2Recs.length
      : 0;
  const meanWinkler90Log =
    e2Recs.length > 0
      ? e2Recs.reduce((acc, r) => acc + (r.winkler90Log ?? 0), 0) / e2Recs.length
      : 0;
  const spanRatios = e2Recs
    .map((r) => r.spanRatio90 ?? 1.0)
    .sort((a, b) => a - b);
  const cvRatios = e2Recs
    .filter((r) => (r.observedCvPct ?? 0) > 0 && (r.predictedGeometricCvPct ?? 0) > 0)
    .map((r) => r.predictedGeometricCvPct! / r.observedCvPct!)
    .sort((a, b) => a - b);

  const byRoute: Record<string, ValidationStratumMetrics> = {};
  const byAssay: Record<string, ValidationStratumMetrics> = {};

  for (const rk of Array.from(new Set(records.map((r) => r.routeCategory)))) {
    byRoute[rk] = computeStratumMetrics(records.filter((r) => r.routeCategory === rk));
  }
  for (const ak of Array.from(new Set(records.map((r) => r.assayPlatform)))) {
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
    meanWinkler50Log,
    meanWinkler90Log,
    medianSpanRatio90: medianSorted(spanRatios),
    medianPredToObsCvRatio: cvRatios.length > 0 ? medianSorted(cvRatios) : 1.0,
    byRouteCategory: byRoute,
    byAssayPlatform: byAssay,
    records,
  };
}

/**
 * Sensitivity analysis table sweeping the 4-tier epistemic variance multiplier across `scales`
 * (default `[0.0, 0.5, 1.0, 1.5, 2.0]`) to quantify interval sharpness vs coverage trade-offs.
 */
export function evaluateEpistemicSensitivitySweep(
  endpoints: readonly EmpiricalClinicalEndpoint[],
  scales: readonly number[] = [0.0, 0.5, 1.0, 1.5, 2.0],
): readonly EpistemicSensitivityRow[] {
  return scales.map((s) => {
    const res = evaluateEmpiricalClinicalValidation(endpoints, { epistemicVarianceScale: s });
    return {
      epistemicScale: s,
      picp50Pct: res.picp50Pct,
      picp90Pct: res.picp90Pct,
      meanWinkler50Log: res.meanWinkler50Log,
      meanWinkler90Log: res.meanWinkler90Log,
      medianSpanRatio90: res.medianSpanRatio90,
    };
  });
}

/**
 * Multi-study full time-series Leave-One-Study-Out (`LOSO`) cross-validation:
 * Evaluates zero-shot population-prior curve accuracy on every digitized `(timeHours, observedMean)`
 * point of study `s`, and compares against out-of-study bias transfer learned strictly from the
 * remaining `S - 1` peer studies sharing the same analyte (`j != s`).
 */
export function evaluateLeaveOneStudyOutValidation(
  studies: readonly ClinicalTimeSeriesStudy[],
): LeaveOneStudyOutSummary {
  interface StudyCache {
    readonly study: ClinicalTimeSeriesStudy;
    readonly obs: readonly number[];
    readonly preds: readonly number[];
    readonly logObsOverPred: readonly number[];
    readonly winkler90Scores: readonly number[];
  }

  const caches: StudyCache[] = studies.map((st) => {
    const times = st.points.map((p) => p.timeHours);
    const minT = Math.max(0, Math.min(...times) - 2.0);
    const maxT = Math.max(...times) + 2.0;
    const sim = simulateMultiDrugPK(st.events, st.profile, {
      startTimeHours: minT,
      endTimeHours: maxT,
      maxGridSteps: 1600,
    });

    const pi =
      st.analyte === 'estradiol_pg_ml'
        ? computePredictionIntervals(st.events, st.profile, {
            startTimeHours: minT,
            endTimeHours: maxT,
            method: 'quasi_monte_carlo',
            qmcSampleCount: 128,
          })
        : undefined;

    const obs: number[] = [];
    const preds: number[] = [];
    const logObsOverPred: number[] = [];
    const winkler90Scores: number[] = [];

    for (const pt of st.points) {
      const o = Math.max(1e-6, pt.observedMean);
      const p = Math.max(
        1e-6,
        interpolateSeriesAt(sim.timeline, pt.timeHours, (s) => readAnalyte(s, st.analyte)),
      );
      obs.push(o);
      preds.push(p);
      logObsOverPred.push(Math.log(o / p));

      if (pi) {
        const p05 = Math.max(1e-6, interpolateSeriesAt(pi.points, pt.timeHours, (q) => q.p05PgMl));
        const p95 = Math.max(p05, interpolateSeriesAt(pi.points, pt.timeHours, (q) => q.p95PgMl));
        winkler90Scores.push(computeLogWinklerScore(p05, p95, o, 0.10));
      }
    }

    return { study: st, obs, preds, logObsOverPred, winkler90Scores };
  });

  const allZeroPes: number[] = [];
  const allZeroApes: number[] = [];
  const allLosoApes: number[] = [];
  const allE2Winkler90: number[] = [];
  let sumZeroLogSq = 0.0;
  let sumLosoLogSq = 0.0;
  let zeroTwoFoldHits = 0;
  let totalPoints = 0;

  const folds: LeaveOneStudyOutFoldRecord[] = caches.map((target, idx) => {
    // Fit cross-study median log bias strictly on peer studies j != idx with matching analyte
    const peerResiduals: number[] = [];
    for (let j = 0; j < caches.length; j++) {
      if (j === idx) continue;
      if (caches[j]!.study.analyte === target.study.analyte) {
        peerResiduals.push(...caches[j]!.logObsOverPred);
      }
    }
    peerResiduals.sort((a, b) => a - b);
    // Shrinkage factor 0.5 prevents small-K peer variance amplification
    const learnedOffset = peerResiduals.length > 0 ? 0.5 * medianSorted(peerResiduals) : 0.0;
    const scaleMult = Math.exp(learnedOffset);

    const foldZeroPes: number[] = [];
    const foldZeroApes: number[] = [];
    const foldLosoApes: number[] = [];
    let foldZeroSq = 0.0;
    let foldLosoSq = 0.0;
    let foldHits = 0;

    for (let k = 0; k < target.obs.length; k++) {
      const o = target.obs[k]!;
      const pZero = target.preds[k]!;
      const pLoso = pZero * scaleMult;

      const peZero = ((pZero - o) / o) * 100.0;
      const apeZero = Math.abs(peZero);
      const logZero = Math.log(pZero / o);
      const ratioZero = pZero / o;

      const apeLoso = (Math.abs(pLoso - o) / o) * 100.0;
      const logLoso = Math.log(pLoso / o);

      foldZeroPes.push(peZero);
      foldZeroApes.push(apeZero);
      foldLosoApes.push(apeLoso);
      foldZeroSq += logZero * logZero;
      foldLosoSq += logLoso * logLoso;
      if (ratioZero >= 0.5 && ratioZero <= 2.0) {
        foldHits += 1;
        zeroTwoFoldHits += 1;
      }

      allZeroPes.push(peZero);
      allZeroApes.push(apeZero);
      allLosoApes.push(apeLoso);
      sumZeroLogSq += logZero * logZero;
      sumLosoLogSq += logLoso * logLoso;
      totalPoints += 1;
    }

    allE2Winkler90.push(...target.winkler90Scores);

    foldZeroPes.sort((a, b) => a - b);
    foldZeroApes.sort((a, b) => a - b);
    foldLosoApes.sort((a, b) => a - b);
    const nPts = Math.max(1, target.obs.length);

    return {
      studyId: target.study.studyId,
      routeCategory: target.study.routeCategory,
      analyte: target.study.analyte,
      pointCount: target.obs.length,
      zeroShotMdpePct: medianSorted(foldZeroPes),
      zeroShotMdapePct: medianSorted(foldZeroApes),
      zeroShotLogRmse: Math.sqrt(foldZeroSq / nPts),
      withinTwoFoldPct: (100.0 * foldHits) / nPts,
      learnedCrossStudyLogOffset: learnedOffset,
      losoTransferMdapePct: medianSorted(foldLosoApes),
      losoTransferLogRmse: Math.sqrt(foldLosoSq / nPts),
      meanWinkler90Log:
        target.winkler90Scores.length > 0
          ? target.winkler90Scores.reduce((a, b) => a + b, 0) / target.winkler90Scores.length
          : undefined,
    };
  });

  allZeroPes.sort((a, b) => a - b);
  allZeroApes.sort((a, b) => a - b);
  allLosoApes.sort((a, b) => a - b);
  const denom = Math.max(1, totalPoints);

  return {
    studyCount: studies.length,
    totalTimePoints: totalPoints,
    zeroShotMdpePct: medianSorted(allZeroPes),
    zeroShotMdapePct: medianSorted(allZeroApes),
    zeroShotLogRmse: Math.sqrt(sumZeroLogSq / denom),
    zeroShotWithinTwoFoldPct: (100.0 * zeroTwoFoldHits) / denom,
    losoTransferMdapePct: medianSorted(allLosoApes),
    losoTransferLogRmse: Math.sqrt(sumLosoLogSq / denom),
    meanEstradiolWinkler90Log:
      allE2Winkler90.length > 0
        ? allE2Winkler90.reduce((a, b) => a + b, 0) / allE2Winkler90.length
        : 0.0,
    folds,
  };
}

/**
 * Leave-future-out longitudinal calibration benchmark: calibrates on early historical draws
 * (`calibrationLabs`) and evaluates predictive error, 90% interval coverage, and Winkler sharpness
 * on strictly held-out future draws (`holdoutLabs`).
 */
export function evaluateLongitudinalLeaveFutureOutValidation(
  cases: readonly LongitudinalHoldoutCase[],
): LongitudinalHoldoutSummary {
  const uncalApes: number[] = [];
  const calApes: number[] = [];
  const winklers: number[] = [];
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
      const p05 = Math.max(1e-6, interpolateSeriesAt(calPi.points, hLab.timeHours, (q) => q.p05PgMl));
      const p95 = Math.max(p05, interpolateSeriesAt(calPi.points, hLab.timeHours, (q) => q.p95PgMl));

      uncalApes.push((Math.abs(predUncal - obs) / obs) * 100.0);
      calApes.push((Math.abs(predCal - obs) / obs) * 100.0);
      winklers.push(computeLogWinklerScore(p05, p95, obs, 0.10));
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
    meanCalibratedWinkler90Log:
      winklers.length > 0 ? winklers.reduce((a, b) => a + b, 0) / winklers.length : 0,
  };
}

/**
 * Evaluates de-identified individual longitudinal patient cohorts to verify true individual-level
 * 50% / 90% empirical interval calibration (`PICP_50`, `PICP_90`) and Winkler sharpness (`S_0.50`, `S_0.10`).
 */
export function evaluateIndividualCohortValidation(
  subjects: readonly IndividualLongitudinalCohortRecord[],
): IndividualCohortValidationSummary {
  const pes: number[] = [];
  const apes: number[] = [];
  const w50s: number[] = [];
  const w90s: number[] = [];
  let hit50 = 0;
  let hit90 = 0;
  let total = 0;

  for (const subj of subjects) {
    if (subj.bloodDraws.length === 0) continue;
    const sortedDraws = [...subj.bloodDraws].sort((a, b) => a.timeHours - b.timeHours);
    const split = Math.max(0, Math.min(sortedDraws.length, subj.calibrationSplitCount ?? 0));
    const calDraws = sortedDraws.slice(0, split);
    const evalDraws = sortedDraws.slice(split);
    if (evalDraws.length === 0) continue;

    const cal =
      calDraws.length > 0 ? calibratePersonalPK(subj.events, calDraws, subj.profile) : undefined;
    const minH = Math.min(...evalDraws.map((d) => d.timeHours)) - 2.0;
    const maxH = Math.max(...evalDraws.map((d) => d.timeHours)) + 2.0;

    const sim = simulateMultiDrugPK(subj.events, subj.profile, {
      startTimeHours: minH,
      endTimeHours: maxH,
      maxGridSteps: 800,
      calibration: cal,
    });
    const pi = computePredictionIntervals(subj.events, subj.profile, {
      startTimeHours: minH,
      endTimeHours: maxH,
      method: 'quasi_monte_carlo',
      qmcSampleCount: 128,
      calibration: cal,
    });

    for (const d of evalDraws) {
      const obs = Math.max(1e-6, d.measuredValue);
      const pred = Math.max(
        1e-6,
        interpolateSeriesAt(sim.timeline, d.timeHours, (p) => p.estradiolPgMl),
      );
      const p05 = Math.max(1e-6, interpolateSeriesAt(pi.points, d.timeHours, (q) => q.p05PgMl));
      const p25 = Math.max(1e-6, interpolateSeriesAt(pi.points, d.timeHours, (q) => q.p25PgMl));
      const p75 = Math.max(p25, interpolateSeriesAt(pi.points, d.timeHours, (q) => q.p75PgMl));
      const p95 = Math.max(p05, interpolateSeriesAt(pi.points, d.timeHours, (q) => q.p95PgMl));

      const pe = ((pred - obs) / obs) * 100.0;
      pes.push(pe);
      apes.push(Math.abs(pe));
      if (obs >= p25 && obs <= p75) hit50 += 1;
      if (obs >= p05 && obs <= p95) hit90 += 1;
      w50s.push(computeLogWinklerScore(p25, p75, obs, 0.50));
      w90s.push(computeLogWinklerScore(p05, p95, obs, 0.10));
      total += 1;
    }
  }

  pes.sort((a, b) => a - b);
  apes.sort((a, b) => a - b);
  const denom = Math.max(1, total);

  return {
    subjectCount: subjects.length,
    evaluatedDrawCount: total,
    mdpePct: medianSorted(pes),
    mdapePct: medianSorted(apes),
    picp50Pct: total > 0 ? (100.0 * hit50) / denom : 0,
    picp90Pct: total > 0 ? (100.0 * hit90) / denom : 0,
    meanWinkler50Log: w50s.length > 0 ? w50s.reduce((a, b) => a + b, 0) / denom : 0,
    meanWinkler90Log: w90s.length > 0 ? w90s.reduce((a, b) => a + b, 0) / denom : 0,
  };
}
