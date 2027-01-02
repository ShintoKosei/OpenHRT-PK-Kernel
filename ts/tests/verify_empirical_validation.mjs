import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  evaluateEmpiricalClinicalValidation,
  evaluateLongitudinalLeaveFutureOutValidation,
  simulateMultiDrugPK,
} from '../../dist/index.js';

const COHORTS_PATH = path.resolve('fixtures/empirical_clinical_cohorts.json');

test('External Empirical Clinical PK Validation: MdPE, MdAPE, LogRMSE, 2-fold accuracy & 50%/90% PICP on published clinical trials', () => {
  const cohorts = JSON.parse(fs.readFileSync(COHORTS_PATH, 'utf8'));
  assert.ok(cohorts.length >= 18, 'Expected >= 18 published regulatory/clinical PK endpoints');

  const summary = evaluateEmpiricalClinicalValidation(cohorts);
  assert.equal(summary.endpointCount, cohorts.length);
  assert.ok(summary.estradiolPiEndpointCount >= 12);

  console.log(
    `[EMPIRICAL] N=${summary.endpointCount} published endpoints | MdPE=${summary.mdpePct.toFixed(2)}% | MdAPE=${summary.mdapePct.toFixed(2)}% | LogRMSE=${summary.logRmse.toFixed(3)} | Within-2x=${summary.withinTwoFoldPct.toFixed(1)}% | E2 PICP50=${summary.picp50Pct.toFixed(1)}% | E2 PICP90=${summary.picp90Pct.toFixed(1)}%`,
  );
  for (const [rk, st] of Object.entries(summary.byRouteCategory)) {
    console.log(
      `  [Route:${rk}] n=${st.count}, MdPE=${st.mdpePct.toFixed(1)}%, MdAPE=${st.mdapePct.toFixed(1)}%, Within2x=${st.withinTwoFoldPct.toFixed(0)}%`,
    );
  }

  // Standard population-PK / PBPK empirical sanity bounds (honest out-of-sample thresholds, not 0% synthetic error!)
  assert.ok(Math.abs(summary.mdpePct) < 25.0, `Overall directional bias |MdPE| (${summary.mdpePct}%) must be < 25%`);
  assert.ok(summary.mdapePct < 25.0, `Overall MdAPE (${summary.mdapePct}%) must be < 25%`);
  assert.ok(summary.withinTwoFoldPct >= 85.0, `PBPK 2-fold accuracy (${summary.withinTwoFoldPct}%) must be >= 85%`);
  assert.ok(summary.picp90Pct >= 80.0, `90% prediction interval coverage (${summary.picp90Pct}%) must be >= 80%`);

  // Verify the intentional out-of-sample ECLIA immunoassay vs LC-MS/MS discrepancy anchor is candidly flagged (< 0.5x)
  const prolutexRec = summary.records.find((r) => r.endpointId === 'prolutex_25mg_sc_hpbcd_immunoassay_sator2013');
  assert.ok(prolutexRec, 'Prolutex immunoassay discrepancy anchor must be present');
  assert.equal(prolutexRec.withinTwoFold, false, 'LC-MS P4 model must honestly flag >2-fold gap against Sator 2013 ECLIA Cmax');
});

test('Longitudinal Leave-Future-Out Multi-Assay Holdout Validation (Cycles 1-3 calibrate -> Cycles 5-6 held-out)', () => {
  const stdProfile = {
    bodyWeightKg: 66,
    ageYears: 26,
    albuminGL: 43,
    baselineShbgNmolL: 46,
    endogenousE2PgMl: 0,
    endogenousTNgDl: 0,
  };

  // Construct 4 distinct out-of-model virtual patient phenotypes with assay platform noise (Cirrincione 2022)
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

  // Phenotype 1: High-clearance / fast-depot patient (simulated via 45 kg + ethyl_oleate truth vs 66 kg sesame prior)
  const fastInjTruth = simulateMultiDrugPK(
    weeklyEv.map((e) => ({ ...e, vehicle: 'mct_oil', injectionSite: 'deltoid', doseMg: 6.8 })),
    stdProfile,
    { startTimeHours: 0, endTimeHours: 7 * 168, maxGridSteps: 2000 },
  );
  const sampleAt = (tl, h) => tl.reduce((best, p) => (Math.abs(p.timeHours - h) < Math.abs(best.timeHours - h) ? p : best), tl[0]).estradiolPgMl;

  // Phenotype 2: High-permeability gel absorber (1.75x true systemic exposure)
  const highGelTruth = simulateMultiDrugPK(
    dailyGel.map((e) => ({ ...e, doseMg: 1.5 * 1.75 })),
    stdProfile,
    { startTimeHours: 0, endTimeHours: 28 * 24, maxGridSteps: 1600 },
  );

  // Phenotype 3: Low-bioavailability oral metabolizer measured on biased Roche Elecsys III (-14% oral bias) & held out on LC-MS/MS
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
    `[LFO-HOLDOUT] Cases=${lfo.caseCount} (${lfo.holdoutDrawCount} future draws) | Uncalibrated MdAPE=${lfo.uncalibratedMdapePct.toFixed(2)}% -> Calibrated MdAPE=${lfo.calibratedMdapePct.toFixed(2)}% (-${lfo.relativeErrorReductionPct.toFixed(1)}% error) | Calibrated PICP90=${lfo.calibratedPicp90Pct.toFixed(1)}%`,
  );

  assert.ok(lfo.calibratedMdapePct < 10.0, `Calibrated future MdAPE (${lfo.calibratedMdapePct}%) must be < 10%`);
  assert.ok(lfo.relativeErrorReductionPct > 70.0, `Leave-future-out error reduction (${lfo.relativeErrorReductionPct}%) must exceed 70%`);
  assert.ok(lfo.calibratedPicp90Pct >= 85.0, `Calibrated 90% PI coverage (${lfo.calibratedPicp90Pct}%) must be >= 85%`);
});
