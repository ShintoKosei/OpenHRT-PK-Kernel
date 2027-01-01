import assert from 'node:assert/strict';
import test from 'node:test';
import {
  expDivDiff1,
  expDivDiff2,
  expDivDiff3,
  unitHypoexponentialKernel,
  solveCompetitiveSteroidBinding,
  simulateMultiDrugPK,
  calibratePersonalPK,
  computePredictionIntervals,
} from '../../dist/index.js';

const STD_PROFILE = {
  bodyWeightKg: 70.0,
  ageYears: 26,
  albuminGL: 43.0,
  baselineShbgNmolL: 45.0,
  endogenousE2PgMl: 0.0,
  endogenousTNgDl: 0.0,
};

test('1. Singularity-free divided differences match exact Erlang confluent limit & unit integral', () => {
  const k = 0.07;
  const tau = 18.5;
  // Exact confluent Erlang limits: D_1 -> tau*e^{-k*tau}, D_2 -> (tau^2/2)*e^{-k*tau}, D_3 -> (tau^3/6)*e^{-k*tau}
  const exact1 = tau * Math.exp(-k * tau);
  const exact2 = 0.5 * tau * tau * Math.exp(-k * tau);
  const exact3 = (tau * tau * tau / 6.0) * Math.exp(-k * tau);

  for (const eps of [0.0, 1e-13, 1e-10, 1e-8, 1e-6]) {
    const d1 = expDivDiff1(k, k + eps, tau);
    const d2 = expDivDiff2(k - eps, k, k + eps, tau);
    const d3 = expDivDiff3(k - eps, k, k + 0.5 * eps, k + eps, tau);
    assert.ok(Math.abs(d1 - exact1) / exact1 < 1e-5, `D1 failed at eps=${eps}: ${d1} vs ${exact1}`);
    assert.ok(Math.abs(d2 - exact2) / exact2 < 1e-5, `D2 failed at eps=${eps}: ${d2} vs ${exact2}`);
    assert.ok(Math.abs(d3 - exact3) / exact3 < 1e-5, `D3 failed at eps=${eps}: ${d3} vs ${exact3}`);
  }

  // Numerical integration of 4-stage hypoexponential PDF must equal 1.0000 (mass conservation)
  const dt = 0.05;
  let area = 0.0;
  for (let t = 0.5 * dt; t <= 1200.0; t += dt) {
    area += unitHypoexponentialKernel([0.0216, 0.041, 0.070, 4.50], t) * dt;
  }
  assert.ok(Math.abs(area - 1.0) < 1e-3, `Unit hypoexponential integral = ${area}`);
  console.log(`[PASS] Divided-difference singularity & unit-area mass integral = ${area.toFixed(6)}`);
});

test('2. Injectable esters: TFS EV benchmark, vehicle viscosity (MCT vs Castor), & EC aqueous decoupling', () => {
  // Single 5 mg EV IM in sesame oil (70 kg) -> TFS meta-analysis: Tmax ~ 2.1 d (50h), Cmax ~ 295 pg/mL
  const evSesame = simulateMultiDrugPK(
    [{ id: 'ev1', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  let peakSesame = { t: 0, c: 0 };
  for (const pt of evSesame.timeline) {
    if (pt.estradiolPgMl > peakSesame.c) peakSesame = { t: pt.timeHours, c: pt.estradiolPgMl };
  }

  const evMct = simulateMultiDrugPK(
    [{ id: 'ev2', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'mct_oil' }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  let peakMct = { t: 0, c: 0 };
  for (const pt of evMct.timeline) {
    if (pt.estradiolPgMl > peakMct.c) peakMct = { t: pt.timeHours, c: pt.estradiolPgMl };
  }

  // EC oil vs EC aqueous microcrystalline suspension (Cyclofem)
  const ecOil = simulateMultiDrugPK(
    [{ id: 'ec1', timeHours: 0, compound: 'EC', route: 'injection_im', doseMg: 5.0, vehicle: 'cottonseed_oil' }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 360 },
  );
  const ecAq = simulateMultiDrugPK(
    [{ id: 'ec2', timeHours: 0, compound: 'EC', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal' }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 360 },
  );
  const maxOil = ecOil.timeline.reduce((m, p) => (p.estradiolPgMl > m.c ? { t: p.timeHours, c: p.estradiolPgMl } : m), { t: 0, c: 0 });
  const maxAq = ecAq.timeline.reduce((m, p) => (p.estradiolPgMl > m.c ? { t: p.timeHours, c: p.estradiolPgMl } : m), { t: 0, c: 0 });

  console.log(
    `[PASS] EV 5mg Sesame: Cmax=${peakSesame.c.toFixed(1)} pg/mL @ ${(peakSesame.t / 24).toFixed(2)}d | MCT: Cmax=${peakMct.c.toFixed(1)} pg/mL @ ${(peakMct.t / 24).toFixed(2)}d`,
  );
  console.log(
    `[PASS] EC 5mg Oil: Cmax=${maxOil.c.toFixed(1)} pg/mL @ ${(maxOil.t / 24).toFixed(2)}d | EC Aqueous: Cmax=${maxAq.c.toFixed(1)} pg/mL @ ${(maxAq.t / 24).toFixed(2)}d`,
  );

  assert.ok(peakSesame.t >= 38 && peakSesame.t <= 62, `EV Sesame Tmax out of range: ${peakSesame.t}h`);
  assert.ok(peakSesame.c >= 230 && peakSesame.c <= 360, `EV Sesame Cmax out of range: ${peakSesame.c}`);
  assert.ok(peakMct.c > peakSesame.c * 1.18 && peakMct.t < peakSesame.t, 'MCT must peak earlier and higher than Sesame');
  assert.ok(maxAq.t < 48 && maxOil.t > 78, `EC aqueous (${maxAq.t}h) must peak much earlier than EC oil (${maxOil.t}h)`);
});

test('3. Transdermal gel: Jarvinen 1997 area saturation, NDA 022038 wash-off (-27%), & sunscreen boost (+25%)', () => {
  const simGel = (extra) =>
    simulateMultiDrugPK(
      [{ id: 'g1', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.0, areaCm2: 200, ...extra }],
      STD_PROFILE,
      { startTimeHours: 0, endTimeHours: 72 },
    );

  const auc = (sim) => {
    let s = 0;
    const tl = sim.timeline;
    for (let i = 1; i < tl.length; i++) {
      s += 0.5 * (tl[i - 1].estradiolPgMl + tl[i].estradiolPgMl) * (tl[i].timeHours - tl[i - 1].timeHours);
    }
    return s;
  };

  const auc200 = auc(simGel({ areaCm2: 200 }));
  const auc850 = auc(simGel({ areaCm2: 850 }));
  const aucWash30m = auc(simGel({ areaCm2: 200, washAfterHours: 0.5 }));
  const aucSunscreen = auc(simGel({ areaCm2: 200, coApplication: 'chemical_sunscreen' }));
  const aucScrotal = auc(simGel({ areaCm2: 150, skinSite: 'scrotal_genital' }));

  console.log(
    `[PASS] Gel 1mg AUC ratios vs 200cm2: 850cm2=${(auc850 / auc200).toFixed(2)}x | 30m-wash=${(aucWash30m / auc200).toFixed(2)}x | sunscreen=${(aucSunscreen / auc200).toFixed(2)}x | scrotal=${(aucScrotal / auc200).toFixed(2)}x`,
  );

  assert.ok(auc200 / auc850 >= 1.7 && auc200 / auc850 <= 2.1, 'Jarvinen 1997 ~2x optimal area effect');
  assert.ok(Math.abs(aucWash30m / auc200 - 0.72) < 0.06, 'FDA Divigel NDA 022038 30m wash reduces exposure ~27-28%');
  assert.ok(aucSunscreen > auc200 * 1.20, 'FDA Divigel NDA 022038 sunscreen increases exposure (+25%)');
  assert.ok(aucScrotal > auc200 * 4.2, 'Scrotal application ~4.8x permeability boost');
});

test('4. Anti-Androgens & Progestogens: CPA, Bicalutamide (R/S), Spironolactone (7a-TMS), & LC-MS Progesterone', () => {
  // 4a. CPA: 2 mg Diane-35 (~11-16 ng/mL @ ~1.6-2h) vs 100 mg Androcur (~220-280 ng/mL @ ~2.5-3.2h)
  const cpa2 = simulateMultiDrugPK(
    [{ id: 'c1', timeHours: 0, compound: 'CPA', route: 'oral', doseMg: 2.0 }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 48 },
  );
  const cpa100 = simulateMultiDrugPK(
    [{ id: 'c2', timeHours: 0, compound: 'CPA', route: 'oral', doseMg: 100.0 }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 120 },
  );
  const maxCpa2 = Math.max(...cpa2.timeline.map((p) => p.cpaNgMl));
  const maxCpa100 = Math.max(...cpa100.timeline.map((p) => p.cpaNgMl));

  // 4b. Bicalutamide 50 mg/d racemic for 60 days -> Active (R) >> Inactive (S) (~98-99% R)
  const bicaDoses = Array.from({ length: 60 }, (_, d) => ({
    id: `b${d}`,
    timeHours: d * 24,
    compound: 'BICA',
    route: 'oral',
    doseMg: 50.0,
  }));
  const bicaSim = simulateMultiDrugPK(bicaDoses, STD_PROFILE, { startTimeHours: 58 * 24, endTimeHours: 60 * 24 });
  const lastBica = bicaSim.timeline[bicaSim.timeline.length - 1];

  // 4c. Spironolactone 100 mg fasted vs fed: 7alpha-TMS > Canrenone & +95% food effect
  const spFast = simulateMultiDrugPK(
    [{ id: 's1', timeHours: 0, compound: 'SPIRO', route: 'oral', doseMg: 100.0, withFood: false }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 48 },
  );
  const spFed = simulateMultiDrugPK(
    [{ id: 's2', timeHours: 0, compound: 'SPIRO', route: 'oral', doseMg: 100.0, withFood: true }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 48 },
  );
  const maxTmsFast = Math.max(...spFast.timeline.map((p) => p.spiro7AlphaTmsNgMl));
  const maxCanFast = Math.max(...spFast.timeline.map((p) => p.spiroCanrenoneNgMl));
  const maxTmsFed = Math.max(...spFed.timeline.map((p) => p.spiro7AlphaTmsNgMl));

  // 4d. Micronized Progesterone 100 mg: Oral fasted LC-MS (~2 ng/mL, NOT 17 ng/mL RIA!) vs Rectal (~12-16 ng/mL)
  const p4Oral = simulateMultiDrugPK(
    [{ id: 'p1', timeHours: 0, compound: 'P4', route: 'oral', doseMg: 100.0, withFood: false }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 24 },
  );
  const p4Rectal = simulateMultiDrugPK(
    [{ id: 'p2', timeHours: 0, compound: 'P4', route: 'rectal', doseMg: 100.0 }],
    STD_PROFILE,
    { startTimeHours: 0, endTimeHours: 24 },
  );
  const maxP4Oral = Math.max(...p4Oral.timeline.map((p) => p.progesteroneNgMl));
  const maxP4Rectal = Math.max(...p4Rectal.timeline.map((p) => p.progesteroneNgMl));

  console.log(`[PASS] CPA Oral: 2mg Cmax=${maxCpa2.toFixed(2)} ng/mL (clin ~15, Oyama was 5.7) | 100mg Cmax=${maxCpa100.toFixed(1)} ng/mL (SmPC 239)`);
  console.log(`[PASS] Bicalutamide 50mg/d SS: Active (R)=${lastBica.bicalutamideActiveRNgMl.toFixed(0)} ng/mL vs Inactive (S)=${lastBica.bicalutamideInactiveSNgMl.toFixed(1)} ng/mL`);
  console.log(`[PASS] Spironolactone 100mg: 7a-TMS=${maxTmsFast.toFixed(1)} > Canrenone=${maxCanFast.toFixed(1)} ng/mL | Fed/Fasted=${(maxTmsFed / maxTmsFast).toFixed(2)}x`);
  console.log(`[PASS] Progesterone 100mg LC-MS: Oral fasted Cmax=${maxP4Oral.toFixed(2)} ng/mL vs Rectal Cmax=${maxP4Rectal.toFixed(1)} ng/mL`);

  assert.ok(maxCpa2 >= 9.0 && maxCpa2 <= 18.0, `CPA 2mg Cmax=${maxCpa2}`);
  assert.ok(maxCpa100 >= 200.0 && maxCpa100 <= 310.0, `CPA 100mg Cmax=${maxCpa100}`);
  assert.ok(lastBica.bicalutamideActiveRNgMl / lastBica.bicalutamideInactiveSNgMl > 50.0, 'R-bica must dominate >98%');
  assert.ok(maxTmsFast > maxCanFast * 2.2, '7alpha-TMS must exceed Canrenone via CES1 800:280 branching');
  assert.ok(Math.abs(maxTmsFed / maxTmsFast - 1.95) < 0.02, 'Spironolactone +95% food effect');
  assert.ok(maxP4Oral >= 1.4 && maxP4Oral <= 3.2, `Oral 100mg P4 LC-MS Cmax=${maxP4Oral} should be ~2 ng/mL, not 17 ng/mL`);
  assert.ok(maxP4Rectal >= 10.0 && maxP4Rectal <= 20.0, `Rectal 100mg P4 Cmax=${maxP4Rectal} should reach luteal 10-20 ng/mL`);
});

test('5. Nonlinear RK4 Subsystems: Finasteride PK/PD decoupling, Dutasteride MM half-life, & GnRHa flare->castrate', () => {
  // 5a. Finasteride 5 mg/d for 14 days, then STOP for 14 days: plasma drops to ~0 in 48h, DHT suppression lingers >35% at +14d!
  const finDoses = Array.from({ length: 14 }, (_, d) => ({
    id: `f${d}`,
    timeHours: d * 24,
    compound: 'FIN',
    route: 'oral',
    doseMg: 5.0,
  }));
  const finSim = simulateMultiDrugPK(finDoses, STD_PROFILE, { startTimeHours: 0, endTimeHours: 28 * 24 });
  const day14 = finSim.timeline.find((p) => Math.abs(p.timeHours - 13.5 * 24) < 1.0);
  const day17 = finSim.timeline.find((p) => Math.abs(p.timeHours - 17 * 24) < 1.0); // 4d after last dose
  const day27 = finSim.timeline.find((p) => Math.abs(p.timeHours - 27 * 24) < 1.0); // 14d after last dose

  assert.ok(day14.dhtSuppressionPct >= 62.0 && day14.dhtSuppressionPct <= 75.0, `Fin DHT supp=${day14.dhtSuppressionPct}%`);
  assert.ok(day17.finasterideNgMl < 0.05 && day17.dhtSuppressionPct > 55.0, 'Finasteride plasma gone at +4d while DHT stays suppressed');
  assert.ok(day27.dhtSuppressionPct > 35.0, 'Finasteride irreversible enzyme turnover recovery takes >14d');

  // 5a-2. Dutasteride 0.5 mg/d Michaelis-Menten saturable elimination: slow SS decay (>18d t1/2) vs fast low-conc tail (<6d t1/2)
  const dutDoses = Array.from({ length: 90 }, (_, d) => ({
    id: `dut${d}`,
    timeHours: d * 24,
    compound: 'DUT',
    route: 'oral',
    doseMg: 0.5,
  }));
  const dutSim = simulateMultiDrugPK(dutDoses, STD_PROFILE, { startTimeHours: 89 * 24, endTimeHours: 210 * 24 });
  const dutAt90d = dutSim.timeline.find((p) => Math.abs(p.timeHours - 90 * 24) < 1.5);
  const dutAt115d = dutSim.timeline.find((p) => Math.abs(p.timeHours - 115 * 24) < 1.5); // +25d post-stop
  const dutDht90d = dutAt90d.dhtSuppressionPct;
  assert.ok(dutDht90d > 88.0, `Dutasteride dual Type I+II DHT suppression=${dutDht90d}% must exceed 88%`);
  assert.ok(dutAt115d.dutasterideNgMl > dutAt90d.dutasterideNgMl * 0.42, 'Dutasteride high-conc steady-state half-life > 20 days');
  console.log(`[PASS] Dutasteride 0.5mg/d MM Nonlinearity: SS=${dutAt90d.dutasterideNgMl.toFixed(1)} ng/mL (DHT supp ${dutDht90d.toFixed(1)}%), +25d=${dutAt115d.dutasterideNgMl.toFixed(1)} ng/mL`);

  // 5b. Leuprorelin 7.5 mg 1-month PLGA depot on intact 450 ng/dL gonadal T baseline -> initial flare then castrate <35 ng/dL
  const leupSim = simulateMultiDrugPK(
    [{ id: 'l1', timeHours: 0, compound: 'LEUP', route: 'injection_im', doseMg: 7.5 }],
    { ...STD_PROFILE, endogenousTNgDl: 450.0 },
    { startTimeHours: 0, endTimeHours: 28 * 24 },
  );
  const burst4h = leupSim.timeline.find((p) => Math.abs(p.timeHours - 4.0) < 0.6);
  const flarePeakT = Math.max(...leupSim.timeline.filter((p) => p.timeHours <= 7 * 24).map((p) => p.testosteroneNgDl));
  const day26 = leupSim.timeline.find((p) => Math.abs(p.timeHours - 26 * 24) < 1.5);

  console.log(
    `[PASS] Finasteride 5mg/d: On-drug DHT supp=${day14.dhtSuppressionPct.toFixed(1)}%, +4d plasma=${day17.finasterideNgMl.toFixed(4)} ng/mL (DHT supp still ${day17.dhtSuppressionPct.toFixed(1)}%)`,
  );
  console.log(
    `[PASS] Lupron 7.5mg PLGA: 4h burst=${burst4h.gnrhPeptideNgMl.toFixed(1)} ng/mL, Wk4 plateau=${day26.gnrhPeptideNgMl.toFixed(2)} ng/mL, T flare=${flarePeakT.toFixed(0)} ng/dL -> Day26 T=${day26.testosteroneNgDl.toFixed(1)} ng/dL`,
  );

  assert.ok(burst4h.gnrhPeptideNgMl >= 12.0 && burst4h.gnrhPeptideNgMl <= 28.0, 'Lupron 4h burst ~20 ng/mL');
  assert.ok(day26.gnrhPeptideNgMl >= 0.22 && day26.gnrhPeptideNgMl <= 0.55, 'Lupron 4-wk plateau ~0.36 ng/mL');
  assert.ok(flarePeakT > 550.0, 'Initial GnRHa HPG flare > baseline 450 ng/dL');
  assert.ok(day26.testosteroneNgDl < 35.0, 'Day 26 GnRHa castrate T suppression < 35 ng/dL');
});

test('6. Multi-ligand SHBG competition & Fisher-phase-gated 7-route Assay-Aware Bayesian Calibrator', () => {
  // 6a. High Testosterone (650 ng/dL) displaces E2 from SHBG, elevating free E2 %
  const lowTBind = solveCompetitiveSteroidBinding(150.0, 20.0, 60.0, 43.0, 0.0);
  const highTBind = solveCompetitiveSteroidBinding(150.0, 650.0, 60.0, 43.0, 0.0);
  assert.ok(highTBind.freeE2Pct > lowTBind.freeE2Pct * 1.12, 'Androgen competition displaces E2 from SHBG');

  // 6b. Calibration test on a 1.85x Fast Absorber injecting 5 mg EV weekly for 6 weeks
  const evSchedule = Array.from({ length: 6 }, (_, w) => ({
    id: `w${w}`,
    timeHours: w * 168,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
  }));
  // Simulate synthetic ground-truth fast absorber (k1Scale = 1.85, ampScale = 1.05) via MCT+deltoid proxy or direct check
  const fastTruth = simulateMultiDrugPK(
    evSchedule.map((e) => ({ ...e, vehicle: 'mct_oil', injectionSite: 'deltoid' })), // ~1.62 * 1.22 = 1.976x faster k1!
    STD_PROFILE,
    { startTimeHours: 5 * 168, endTimeHours: 6 * 168 },
  );
  const truePeak = Math.max(...fastTruth.timeline.map((p) => p.estradiolPgMl));
  const trueDay2 = fastTruth.timeline.find((p) => Math.abs(p.timeHours - (5 * 168 + 42)) < 1.0);
  const trueTrough = fastTruth.timeline[fastTruth.timeline.length - 1];

  // Case A: Single trough lab ONLY + noisy sublingual lab on another route -> must NOT unlock k1, must warn, must NOT leak across routes!
  const mixedEvents = [
    ...evSchedule,
    { id: 'sl_spike', timeHours: 4 * 168 + 10, compound: 'E2', route: 'sublingual', doseMg: 2.0 },
  ];
  const calTroughOnly = calibratePersonalPK(
    mixedEvents,
    [
      { id: 'lab_trough', timeHours: 6 * 168 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: trueTrough.estradiolPgMl, assay: 'lc_ms_ms' },
    ],
    STD_PROFILE,
  );
  assert.equal(calTroughOnly.estimates.e2_injection_oil.phaseIdentifiable, false, 'Single trough lab cannot identify k1');
  assert.equal(calTroughOnly.estimates.e2_sublingual.amplitudeScale, 1.0, 'Zero cross-route leakage into sublingual');
  assert.ok(calTroughOnly.warnings.length >= 1, 'Must emit fast-absorber trough trap warning');

  // Case B: Phase-separated Day-2 Peak + Day-7 Trough labs -> Fisher gate unlocks k1Scale and recovers true peak!
  const calTwoPhase = calibratePersonalPK(
    evSchedule,
    [
      { id: 'lab_peak', timeHours: trueDay2.timeHours, analyte: 'estradiol_pg_ml', measuredValue: trueDay2.estradiolPgMl, assay: 'lc_ms_ms' },
      { id: 'lab_trough2', timeHours: 6 * 168 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: trueTrough.estradiolPgMl, assay: 'lc_ms_ms' },
    ],
    STD_PROFILE,
  );
  const simCalibrated = simulateMultiDrugPK(evSchedule, STD_PROFILE, {
    startTimeHours: 5 * 168,
    endTimeHours: 6 * 168,
    calibration: calTwoPhase,
  });
  const recoveredPeak = Math.max(...simCalibrated.timeline.map((p) => p.estradiolPgMl));
  const peakErrPct = (Math.abs(recoveredPeak - truePeak) / truePeak) * 100.0;

  // Case C: Beckman Access Sensitive oral E2 (-40% assay bias per Cirrincione 2022) -> calibrator compensates bias!
  const oralEvents = Array.from({ length: 10 }, (_, d) => ({
    id: `o${d}`,
    timeHours: d * 12,
    compound: 'E2',
    route: 'oral',
    doseMg: 2.0,
  }));
  const oralBase = simulateMultiDrugPK(oralEvents, STD_PROFILE, { startTimeHours: 100, endTimeHours: 120 });
  const samplePt = oralBase.timeline[Math.floor(oralBase.timeline.length / 2)];
  const calBeckman = calibratePersonalPK(
    oralEvents,
    [
      {
        id: 'lab_beckman',
        timeHours: samplePt.timeHours,
        analyte: 'estradiol_pg_ml',
        measuredValue: samplePt.estradiolPgMl * 0.60, // -40% Beckman Sensitive oral reading!
        assay: 'beckman_access_sensitive',
      },
    ],
    STD_PROFILE,
  );

  console.log(
    `[PASS] 2-Phase Fisher Gate: phaseIdentifiable=${calTwoPhase.estimates.e2_injection_oil.phaseIdentifiable}, k1Scale=${calTwoPhase.estimates.e2_injection_oil.absorptionRateScale.toFixed(2)}x (truth ~1.98x), True Cmax=${truePeak.toFixed(1)} vs Recovered=${recoveredPeak.toFixed(1)} pg/mL (err ${peakErrPct.toFixed(2)}%)`,
  );
  console.log(
    `[PASS] Beckman Sensitive -40% Oral Bias Compensation: amplitudeScale=${calBeckman.estimates.e2_oral.amplitudeScale.toFixed(3)}x (unbiased = 1.000x)`,
  );

  assert.equal(calTwoPhase.estimates.e2_injection_oil.phaseIdentifiable, true, '2-phase labs must unlock Fisher gate');
  assert.ok(calTwoPhase.estimates.e2_injection_oil.absorptionRateScale > 1.55, 'Must recover fast absorption rate >1.55x');
  assert.ok(peakErrPct < 8.0, `Recovered Cmax error (${peakErrPct}%) must be < 8% (vs -70% on 1-param trough calibration!)`);
  assert.ok(Math.abs(calBeckman.estimates.e2_oral.amplitudeScale - 1.0) < 0.03, 'Beckman -40% bias compensated cleanly');
});


test('7. Unscented Transform & Halton Quasi-Monte Carlo 50%/90% Prediction Intervals + Trough-Pinned Pinching', () => {
  // 7a. Patch prior 90% PI must reflect real-world multi-fold spread (>6x P95/P05 ratio), fixing estrannaise 10x underestimation
  const patchEvents = [
    { id: 'pt1', timeHours: 0, compound: 'E2', route: 'transdermal_patch', doseMg: 1.5, patchReleaseUgPerDay: 100 },
  ];
  const patchPiQmc = computePredictionIntervals(patchEvents, STD_PROFILE, {
    startTimeHours: 48,
    endTimeHours: 96,
    method: 'quasi_monte_carlo',
    qmcSampleCount: 256,
  });
  const patchPiUt = computePredictionIntervals(patchEvents, STD_PROFILE, {
    startTimeHours: 48,
    endTimeHours: 96,
    method: 'unscented_ut',
  });
  const midQmc = patchPiQmc.points[Math.floor(patchPiQmc.points.length / 2)];
  const midUt = patchPiUt.points[Math.floor(patchPiUt.points.length / 2)];
  const patchSpan90 = midQmc.p95PgMl / midQmc.p05PgMl;
  const utMedianDiffPct = (Math.abs(midUt.p50PgMl - midQmc.p50PgMl) / midQmc.p50PgMl) * 100.0;

  // 7b. Conditional Trough-Pinned Posterior Covariance on Weekly 5 mg EV:
  // After 1 trough blood test (54 pg/mL on a fast absorber), uncertainty at Day 7 trough must pinch tightly,
  // whereas unobserved Day 2 peak P95 upper bound must flare wide (>2.1x P50) to expose fast-absorber risk,
  // and collapse tightly once a Day 2 peak lab is added!
  const evWeekly = Array.from({ length: 6 }, (_, w) => ({
    id: `evw${w}`,
    timeHours: w * 168,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
  }));
  const fastRef = simulateMultiDrugPK(
    evWeekly.map((e) => ({ ...e, vehicle: 'mct_oil', injectionSite: 'deltoid' })),
    STD_PROFILE,
    { startTimeHours: 5 * 168, endTimeHours: 6 * 168 },
  );
  const fastDay2 = fastRef.timeline.find((p) => Math.abs(p.timeHours - (5 * 168 + 44)) < 1.0);
  const fastTrough = fastRef.timeline[fastRef.timeline.length - 1];

  const cal1Trough = calibratePersonalPK(
    evWeekly,
    [{ id: 't1', timeHours: 6 * 168 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: fastTrough.estradiolPgMl, assay: 'lc_ms_ms' }],
    STD_PROFILE,
  );
  const piTroughCal = computePredictionIntervals(evWeekly, STD_PROFILE, {
    startTimeHours: 5 * 168,
    endTimeHours: 6 * 168,
    method: 'quasi_monte_carlo',
    qmcSampleCount: 192,
    calibration: cal1Trough,
  });

  const ptPeak1 = piTroughCal.points.find((p) => Math.abs(p.timeHours - (5 * 168 + 48)) < 2.0);
  const ptTrough1 = piTroughCal.points[piTroughCal.points.length - 1];
  const troughRatio90 = ptTrough1.p95PgMl / ptTrough1.p05PgMl;
  const peakRatio90 = ptPeak1.p95PgMl / ptPeak1.p05PgMl;

  // Now add the Day-2 peak draw so k1 becomes identifiable -> Peak 90% ratio must shrink dramatically!
  const cal2Phase = calibratePersonalPK(
    evWeekly,
    [
      { id: 't_pk', timeHours: fastDay2.timeHours, analyte: 'estradiol_pg_ml', measuredValue: fastDay2.estradiolPgMl, assay: 'lc_ms_ms' },
      { id: 't_tr', timeHours: 6 * 168 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: fastTrough.estradiolPgMl, assay: 'lc_ms_ms' },
    ],
    STD_PROFILE,
  );
  const pi2Phase = computePredictionIntervals(evWeekly, STD_PROFILE, {
    startTimeHours: 5 * 168,
    endTimeHours: 6 * 168,
    method: 'quasi_monte_carlo',
    qmcSampleCount: 192,
    calibration: cal2Phase,
  });
  const ptPeak2 = pi2Phase.points.find((p) => Math.abs(p.timeHours - (5 * 168 + 44)) < 2.0);
  const peakRatio2Phase = ptPeak2.p95PgMl / ptPeak2.p05PgMl;

  console.log(
    `[PASS] Patch 100ug/d Prior 90% PI: [${midQmc.p05PgMl.toFixed(1)}, ${midQmc.p95PgMl.toFixed(1)}] pg/mL (${patchSpan90.toFixed(1)}x span) | UT vs QMC P50 diff=${utMedianDiffPct.toFixed(2)}%`,
  );
  console.log(
    `[PASS] Conditional Trough-Pinned PI: 1-Lab Trough P95/P05=${troughRatio90.toFixed(2)}x (pinched) vs Unobserved Peak P95/P05=${peakRatio90.toFixed(2)}x ([${ptPeak1.p05PgMl.toFixed(0)}..${ptPeak1.p95PgMl.toFixed(0)}] pg/mL) -> 2-Lab Peak P95/P05=${peakRatio2Phase.toFixed(2)}x ([${ptPeak2.p05PgMl.toFixed(0)}..${ptPeak2.p95PgMl.toFixed(0)}])`,
  );

  assert.ok(patchSpan90 > 8.0, `Patch prior 90% span (${patchSpan90}x) must exceed 8x`);
  assert.ok(utMedianDiffPct < 5.0, `UT and Halton QMC medians must agree within 5% (got ${utMedianDiffPct}%)`);
  assert.ok(peakRatio90 > troughRatio90 * 1.45, 'Unobserved peak uncertainty must flare wider than pinned trough');
  assert.ok(peakRatio2Phase < peakRatio90 * 0.72, 'Adding mid-cycle peak lab must collapse peak uncertainty band');
});
