import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeLogWinklerScore,
  evaluateEmpiricalClinicalValidation,
  evaluateEpistemicSensitivitySweep,
  evaluateIndividualCohortValidation,
  evaluateLeaveOneStudyOutValidation,
  evaluateLongitudinalLeaveFutureOutValidation,
  haltonSequence,
  inverseStandardNormalCdf,
  simulateMultiDrugPK,
} from '../../dist/index.js';

const COHORTS_PATH = path.resolve('fixtures/empirical_clinical_cohorts.json');
const TIMESERIES_PATH = path.resolve('fixtures/golden_clinical_timeseries.json');

test('External Empirical Clinical PK Validation: MdPE, MdAPE, LogRMSE, Winkler Interval Scores, %CV Dispersion & Sensitivity Sweep', () => {
  const cohorts = JSON.parse(fs.readFileSync(COHORTS_PATH, 'utf8'));
  assert.ok(cohorts.length >= 18, 'Expected >= 18 published regulatory/clinical PK endpoints');

  const summary = evaluateEmpiricalClinicalValidation(cohorts);
  assert.equal(summary.endpointCount, cohorts.length);
  assert.ok(summary.estradiolPiEndpointCount >= 12);

  console.log(
    `[EMPIRICAL] N=${summary.endpointCount} | MdPE=${summary.mdpePct.toFixed(2)}% | MdAPE=${summary.mdapePct.toFixed(2)}% | LogRMSE=${summary.logRmse.toFixed(3)} | Within-2x=${summary.withinTwoFoldPct.toFixed(1)}% | E2 PICP50=${summary.picp50Pct.toFixed(1)}% | E2 PICP90=${summary.picp90Pct.toFixed(1)}% | Winkler50=${summary.meanWinkler50Log.toFixed(3)} | Winkler90=${summary.meanWinkler90Log.toFixed(3)} | MedSpan90=${summary.medianSpanRatio90.toFixed(2)}x | MedCV(Pred/Obs)=${summary.medianPredToObsCvRatio.toFixed(2)}x`,
  );

  // Proper scoring rule sanity: penalizes non-coverage strictly more than in-band width
  const wHit = computeLogWinklerScore(50, 200, 120, 0.10);
  const wMiss = computeLogWinklerScore(50, 200, 400, 0.10);
  assert.ok(wMiss > wHit + 5.0, 'Winkler alpha=0.10 must heavily penalize out-of-band misses');

  assert.ok(Math.abs(summary.mdpePct) < 25.0);
  assert.ok(summary.mdapePct < 25.0);
  assert.ok(summary.withinTwoFoldPct >= 85.0);
  assert.ok(summary.picp90Pct >= 80.0);
  assert.ok(summary.meanWinkler90Log > 0.5 && summary.meanWinkler90Log < 4.0);
  assert.ok(
    summary.medianPredToObsCvRatio >= 0.65 && summary.medianPredToObsCvRatio <= 1.65,
    `Predicted vs published population %CV ratio (${summary.medianPredToObsCvRatio}) must lie within [0.65, 1.65]`,
  );

  // Epistemic variance sensitivity sweep across non-Tier-A compounded/extrapolated probing endpoints
  const mixedTierProbe = [
    ...cohorts.slice(0, 4),
    {
      id: 'probe_tier_c_mct40',
      studyCitation: 'Sensitivity probe: 4.5 mg EEn 40 mg/mL MCT micro-volume SC',
      sampleSizeN: 1,
      assayPlatform: 'lc_ms_ms',
      evidenceTier: 'tier_c_indirect_literature',
      routeCategory: 'injectable_oil',
      analyte: 'estradiol_pg_ml',
      metric: 'cmax',
      evalWindowHours: [0, 168],
      observedValue: 260.0,
      profile: { bodyWeightKg: 65, albuminGL: 43, baselineShbgNmolL: 45 },
      events: [{ id: 'p1', timeHours: 0, compound: 'EEn', route: 'injection_sc', doseMg: 4.5, vehicle: 'mct_oil', concentrationMgMl: 40 }],
    },
    {
      id: 'probe_tier_d_een_aq',
      studyCitation: 'Sensitivity probe: 4.5 mg EEn aqueous microcrystal IM',
      sampleSizeN: 1,
      assayPlatform: 'lc_ms_ms',
      evidenceTier: 'tier_d_mechanistic_prior',
      routeCategory: 'injectable_aqueous',
      analyte: 'estradiol_pg_ml',
      metric: 'cmax',
      evalWindowHours: [0, 240],
      observedValue: 230.0,
      profile: { bodyWeightKg: 65, albuminGL: 43, baselineShbgNmolL: 45 },
      events: [{ id: 'p2', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 4.5, vehicle: 'aqueous_microcrystal' }],
    },
  ];
  const sweep = evaluateEpistemicSensitivitySweep(mixedTierProbe, [0.0, 0.5, 1.0, 1.5, 2.0]);
  assert.equal(sweep.length, 5);
  assert.ok(
    sweep[4].meanWinkler90Log > sweep[0].meanWinkler90Log,
    'Higher epistemic multiplier on Tier C/D endpoints must widen log interval score',
  );
  console.log(
    '[EPISTEMIC-SWEEP] ' +
      sweep.map((r) => `k=${r.epistemicScale.toFixed(1)}:W90=${r.meanWinkler90Log.toFixed(3)},Span90=${r.medianSpanRatio90.toFixed(2)}x`).join(' | '),
  );
});

test('Multi-Study Full Time-Series Dataset (12 Studies, 69 Timepoints) & Leave-One-Study-Out (LOSO) Cross-Validation', () => {
  const studies = JSON.parse(fs.readFileSync(TIMESERIES_PATH, 'utf8'));
  assert.ok(studies.length >= 12, 'Expected >= 12 independent clinical time-series studies');
  const totalPts = studies.reduce((acc, s) => acc + s.points.length, 0);
  assert.ok(totalPts >= 65, 'Expected >= 65 digitized clinical time-series observations');

  const loso = evaluateLeaveOneStudyOutValidation(studies);
  assert.equal(loso.studyCount, studies.length);
  assert.equal(loso.totalTimePoints, totalPts);

  console.log(
    `[LOSO-TIMESERIES] Studies=${loso.studyCount} (Points=${loso.totalTimePoints}) | ZeroShot MdPE=${loso.zeroShotMdpePct.toFixed(2)}% | ZeroShot MdAPE=${loso.zeroShotMdapePct.toFixed(2)}% | ZeroShot LogRMSE=${loso.zeroShotLogRmse.toFixed(3)} | Within-2x=${loso.zeroShotWithinTwoFoldPct.toFixed(1)}% | LOSO-Transfer MdAPE=${loso.losoTransferMdapePct.toFixed(2)}% (LogRMSE=${loso.losoTransferLogRmse.toFixed(3)}) | E2 Winkler90=${loso.meanEstradiolWinkler90Log.toFixed(3)}`,
  );
  for (const f of loso.folds) {
    console.log(
      `  [Fold:${f.studyId}] pts=${f.pointCount}, ZeroMdAPE=${f.zeroShotMdapePct.toFixed(1)}%, LOSOMdAPE=${f.losoTransferMdapePct.toFixed(1)}%, Within2x=${f.withinTwoFoldPct.toFixed(0)}%`,
    );
  }

  assert.ok(loso.zeroShotMdapePct < 20.0);
  assert.ok(loso.losoTransferMdapePct < 20.0);
  assert.ok(loso.zeroShotWithinTwoFoldPct >= 90.0);
});

test('Longitudinal Leave-Future-Out Multi-Assay Holdout & De-Identified Individual Cohort Schema Validation', () => {
  const stdProfile = {
    bodyWeightKg: 66,
    ageYears: 26,
    albuminGL: 43,
    baselineShbgNmolL: 46,
    endogenousE2PgMl: 0,
    endogenousTNgDl: 0,
  };

  const weeklyEv = Array.from({ length: 7 }, (_, w) => ({
    id: `w_${w}`,
    timeHours: w * 168,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
  }));
  const dailyGel = Array.from({ length: 28 }, (_, d) => ({
    id: `g_${d}`,
    timeHours: d * 24,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 1.5,
    areaCm2: 200,
    transdermalBase: 'propylene_glycol_gel',
  }));
  const bidOral = Array.from({ length: 42 }, (_, k) => ({
    id: `o_${k}`,
    timeHours: k * 12,
    compound: 'E2',
    route: 'oral',
    doseMg: 2.0,
  }));

  const fastInjTruth = simulateMultiDrugPK(
    weeklyEv.map((e) => ({ ...e, vehicle: 'mct_oil', injectionSite: 'deltoid', doseMg: 6.8 })),
    stdProfile,
    { startTimeHours: 0, endTimeHours: 7 * 168, maxGridSteps: 2000 },
  );
  const sampleAt = (tl, h) =>
    tl.reduce((best, p) => (Math.abs(p.timeHours - h) < Math.abs(best.timeHours - h) ? p : best), tl[0]).estradiolPgMl;

  const highGelTruth = simulateMultiDrugPK(
    dailyGel.map((e) => ({ ...e, doseMg: 1.5 * 1.75 })),
    stdProfile,
    { startTimeHours: 0, endTimeHours: 28 * 24, maxGridSteps: 1600 },
  );
  const lowOralTruth = simulateMultiDrugPK(
    bidOral.map((e) => ({ ...e, doseMg: 2.0 * 0.62 })),
    stdProfile,
    { startTimeHours: 0, endTimeHours: 21 * 24, maxGridSteps: 1600 },
  );

  const cases = [
    {
      id: 'lfo_fast_oil_2phase',
      description: 'Fast-absorbing weekly EV patient: Week-3 peak + trough calibrate -> Week-6 peak + mid + trough held out',
      profile: stdProfile,
      events: weeklyEv,
      calibrationLabs: [
        { id: 'c1', timeHours: 2 * 168 + 44, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(fastInjTruth.timeline, 2 * 168 + 44), assay: 'lc_ms_ms' },
        { id: 'c2', timeHours: 3 * 168 - 1, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(fastInjTruth.timeline, 3 * 168 - 1), assay: 'lc_ms_ms' },
      ],
      holdoutLabs: [
        { id: 'h1', timeHours: 5 * 168 + 46, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(fastInjTruth.timeline, 5 * 168 + 46), assay: 'lc_ms_ms' },
        { id: 'h2', timeHours: 5 * 168 + 96, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(fastInjTruth.timeline, 5 * 168 + 96), assay: 'lc_ms_ms' },
        { id: 'h3', timeHours: 6 * 168 - 1, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(fastInjTruth.timeline, 6 * 168 - 1), assay: 'lc_ms_ms' },
      ],
    },
    {
      id: 'lfo_high_gel_absorber',
      description: 'High-permeability PG gel user: Day-10 & Day-14 draws calibrate -> Day-24 & Day-27 draws held out',
      profile: stdProfile,
      events: dailyGel,
      calibrationLabs: [
        { id: 'g_c1', timeHours: 10 * 24 - 1, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(highGelTruth.timeline, 10 * 24 - 1), assay: 'lc_ms_ms' },
        { id: 'g_c2', timeHours: 14 * 24 - 1, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(highGelTruth.timeline, 14 * 24 - 1), assay: 'lc_ms_ms' },
      ],
      holdoutLabs: [
        { id: 'g_h1', timeHours: 24 * 24 - 1, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(highGelTruth.timeline, 24 * 24 - 1), assay: 'lc_ms_ms' },
        { id: 'g_h2', timeHours: 27 * 24 + 6, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(highGelTruth.timeline, 27 * 24 + 6), assay: 'lc_ms_ms' },
      ],
    },
    {
      id: 'lfo_cross_assay_roche_to_lcms',
      description: 'Cross-assay calibration: Roche Elecsys III (-14% bias) Day-8 & Day-10 draws -> predict Day-19 & Day-20 true LC-MS/MS draws',
      profile: stdProfile,
      events: bidOral,
      calibrationLabs: [
        { id: 'o_c1', timeHours: 8 * 24 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(lowOralTruth.timeline, 8 * 24 - 0.5) * 0.86, assay: 'roche_elecsys_iii' },
        { id: 'o_c2', timeHours: 10 * 24 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(lowOralTruth.timeline, 10 * 24 - 0.5) * 0.86, assay: 'roche_elecsys_iii' },
      ],
      holdoutLabs: [
        { id: 'o_h1', timeHours: 19 * 24 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(lowOralTruth.timeline, 19 * 24 - 0.5), assay: 'lc_ms_ms' },
        { id: 'o_h2', timeHours: 20 * 24 + 4, analyte: 'estradiol_pg_ml', measuredValue: sampleAt(lowOralTruth.timeline, 20 * 24 + 4), assay: 'lc_ms_ms' },
      ],
    },
  ];

  const lfo = evaluateLongitudinalLeaveFutureOutValidation(cases);
  console.log(
    `[LFO-HOLDOUT] Cases=${lfo.caseCount} (${lfo.holdoutDrawCount} draws) | Uncal MdAPE=${lfo.uncalibratedMdapePct.toFixed(2)}% -> Cal MdAPE=${lfo.calibratedMdapePct.toFixed(2)}% (-${lfo.relativeErrorReductionPct.toFixed(1)}%) | Cal PICP90=${lfo.calibratedPicp90Pct.toFixed(1)}% | Cal Winkler90=${lfo.meanCalibratedWinkler90Log.toFixed(3)}`,
  );
  assert.ok(lfo.calibratedMdapePct < 10.0);
  assert.ok(lfo.relativeErrorReductionPct > 70.0);
  assert.ok(lfo.calibratedPicp90Pct >= 85.0);

  // Verify de-identified individual population simulation check (N=40 virtual subjects drawn from log-normal population IIV -> PICP50 ~ 50%, PICP90 ~ 90%, NOT 100%!)
  const baseSim = simulateMultiDrugPK(weeklyEv.slice(0, 4), stdProfile, { startTimeHours: 500, endTimeHours: 672 });
  const refVal = sampleAt(baseSim.timeline, 620);
  const virtualSubjects = Array.from({ length: 40 }, (_, i) => {
    const zAmp = inverseStandardNormalCdf(haltonSequence(i + 20, 2));
    const zIntra = inverseStandardNormalCdf(haltonSequence(i + 20, 3));
    const trueDraw = refVal * Math.exp(0.44 * zAmp + 0.11 * zIntra);
    return {
      subjectId: `subj_${i}`,
      profile: stdProfile,
      events: weeklyEv.slice(0, 4),
      bloodDraws: [{ id: `d_${i}`, timeHours: 620, analyte: 'estradiol_pg_ml', measuredValue: trueDraw, assay: 'lc_ms_ms' }],
      calibrationSplitCount: 0,
    };
  });
  const indivSummary = evaluateIndividualCohortValidation(virtualSubjects);
  console.log(
    `[INDIV-SCHEMA-CHECK] N=${indivSummary.subjectCount} subjects | PICP50=${indivSummary.picp50Pct.toFixed(1)}% (nominal 50%) | PICP90=${indivSummary.picp90Pct.toFixed(1)}% (nominal 90%) | Winkler90=${indivSummary.meanWinkler90Log.toFixed(3)}`,
  );
  assert.ok(indivSummary.picp50Pct >= 35.0 && indivSummary.picp50Pct <= 70.0);
  assert.ok(indivSummary.picp90Pct >= 78.0 && indivSummary.picp90Pct <= 98.0);
});
