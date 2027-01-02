import fs from 'node:fs';
import path from 'node:path';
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

const k = 0.07;
const tau = 18.5;

const evSesame = simulateMultiDrugPK(
  [{ id: 'ev1', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 240 },
);
const evMct = simulateMultiDrugPK(
  [{ id: 'ev2', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'mct_oil' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 240 },
);
const ecAq = simulateMultiDrugPK(
  [{ id: 'ec2', timeHours: 0, compound: 'EC', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 360 },
);

const gelScrotal = simulateMultiDrugPK(
  [{ id: 'g1', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.0, areaCm2: 150, skinSite: 'scrotal_genital' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 72 },
);

const cpa100 = simulateMultiDrugPK(
  [{ id: 'c2', timeHours: 0, compound: 'CPA', route: 'oral', doseMg: 100.0 }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 120 },
);

const dutDoses = Array.from({ length: 90 }, (_, d) => ({
  id: `dut${d}`,
  timeHours: d * 24,
  compound: 'DUT',
  route: 'oral',
  doseMg: 0.5,
}));
const dutSim = simulateMultiDrugPK(dutDoses, STD_PROFILE, { startTimeHours: 89 * 24, endTimeHours: 210 * 24 });

const leupSim = simulateMultiDrugPK(
  [{ id: 'l1', timeHours: 0, compound: 'LEUP', route: 'injection_im', doseMg: 7.5 }],
  { ...STD_PROFILE, endogenousTNgDl: 450.0 },
  { startTimeHours: 0, endTimeHours: 28 * 24 },
);

const shbgHighT = solveCompetitiveSteroidBinding(150.0, 650.0, 60.0, 43.0, 0.0);

const evSchedule = Array.from({ length: 6 }, (_, w) => ({
  id: `w${w}`,
  timeHours: w * 168,
  compound: 'EV',
  route: 'injection_im',
  doseMg: 5.0,
  vehicle: 'sesame_oil',
}));
const fastTruth = simulateMultiDrugPK(
  evSchedule.map((e) => ({ ...e, vehicle: 'mct_oil', injectionSite: 'deltoid' })),
  STD_PROFILE,
  { startTimeHours: 5 * 168, endTimeHours: 6 * 168 },
);
const trueDay2 = fastTruth.timeline.find((p) => Math.abs(p.timeHours - (5 * 168 + 42)) < 1.0);
const trueTrough = fastTruth.timeline[fastTruth.timeline.length - 1];
const calTwoPhase = calibratePersonalPK(
  evSchedule,
  [
    { id: 'lab_peak', timeHours: trueDay2.timeHours, analyte: 'estradiol_pg_ml', measuredValue: trueDay2.estradiolPgMl, assay: 'lc_ms_ms' },
    { id: 'lab_trough2', timeHours: 6 * 168 - 0.5, analyte: 'estradiol_pg_ml', measuredValue: trueTrough.estradiolPgMl, assay: 'lc_ms_ms' },
  ],
  STD_PROFILE,
);

const patchEvents = [
  { id: 'pt1', timeHours: 0, compound: 'E2', route: 'transdermal_patch', doseMg: 1.5, patchReleaseUgPerDay: 100 },
];
const patchPiUt = computePredictionIntervals(patchEvents, STD_PROFILE, {
  startTimeHours: 48,
  endTimeHours: 96,
  method: 'unscented_ut',
});
const patchPiQmc = computePredictionIntervals(patchEvents, STD_PROFILE, {
  startTimeHours: 48,
  endTimeHours: 96,
  method: 'quasi_monte_carlo',
  qmcSampleCount: 128,
});

// Suite b8: v1.1.0 Compounded & Non-Standard Formulations Golden Vectors
const ebMicro = simulateMultiDrugPK(
  [{ id: 'ebm', timeHours: 0, compound: 'EB', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 240 },
);
const eenFine15 = simulateMultiDrugPK(
  [{ id: 'enf', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal', crystalParticleUm: 15 }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 240 },
);
const eenMicellar = simulateMultiDrugPK(
  [{ id: 'enm', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_micellar_emulsion' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 168 },
);
const eenCd = simulateMultiDrugPK(
  [{ id: 'encd', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_cyclodextrin' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 72 },
);
const evEo50 = simulateMultiDrugPK(
  [{ id: 'eveo', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'ethyl_oleate', concentrationMgMl: 50.0, benzylBenzoateFraction: 0.30 }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 168 },
);
const gelCrust06 = simulateMultiDrugPK(
  [{ id: 'gc', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 120, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.60 }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 72 },
);
const gelIpm06 = simulateMultiDrugPK(
  [{ id: 'gi', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 120, transdermalBase: 'ipm_enhanced_gel', gelConcentrationPct: 0.60 }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 72 },
);
const rectE2Wit = simulateMultiDrugPK(
  [{ id: 'rw', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'hard_fat_witepsol', rectalDepth: 'lower_middle' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 36 },
);
const vagP4Cocoa200 = simulateMultiDrugPK(
  [{ id: 'vp200', timeHours: 0, compound: 'P4', route: 'vaginal', doseMg: 200.0, suppositoryBase: 'cocoa_butter' }],
  STD_PROFILE,
  { startTimeHours: 0, endTimeHours: 48 },
);

const peakOf = (tl, field) => tl.reduce((m, p) => (p[field] > m ? p[field] : m), 0);

const golden = {
  b1: {
    d1: expDivDiff1(k, k + 1e-10, tau),
    d2: expDivDiff2(k - 1e-10, k, k + 1e-10, tau),
    d3: expDivDiff3(k - 1e-10, k, k + 0.5e-10, k + 1e-10, tau),
    g4: unitHypoexponentialKernel([0.0216, 0.041, 0.070, 4.50], 24.0),
  },
  b2: {
    evSesameMid: evSesame.timeline[Math.floor(evSesame.timeline.length / 2)].estradiolPgMl,
    evSesamePeak: peakOf(evSesame.timeline, 'estradiolPgMl'),
    evMctPeak: peakOf(evMct.timeline, 'estradiolPgMl'),
    ecAqPeak: peakOf(ecAq.timeline, 'estradiolPgMl'),
  },
  b3: {
    gelScrotalPeak: peakOf(gelScrotal.timeline, 'estradiolPgMl'),
  },
  b4: {
    cpa100Peak: peakOf(cpa100.timeline, 'cpaNgMl'),
  },
  b5: {
    dutLastPlasma: dutSim.timeline[dutSim.timeline.length - 1].dutasterideNgMl,
    dutLastDhtSupp: dutSim.timeline[dutSim.timeline.length - 1].dhtSuppressionPct,
    leupLastPeptide: leupSim.timeline[leupSim.timeline.length - 1].gnrhPeptideNgMl,
    leupLastT: leupSim.timeline[leupSim.timeline.length - 1].testosteroneNgDl,
  },
  b6: {
    shbgFreeE2Pct: shbgHighT.freeE2Pct,
    calAmpScale: calTwoPhase.estimates.e2_injection_oil.amplitudeScale,
    calK1Scale: calTwoPhase.estimates.e2_injection_oil.absorptionRateScale,
    calLogPenalty: calTwoPhase.logMarginalPenalty,
  },
  b7: {
    utMidP50: patchPiUt.points[Math.floor(patchPiUt.points.length / 2)].p50PgMl,
    utMidP95: patchPiUt.points[Math.floor(patchPiUt.points.length / 2)].p95PgMl,
    qmcMidP05: patchPiQmc.points[Math.floor(patchPiQmc.points.length / 2)].p05PgMl,
    qmcMidP50: patchPiQmc.points[Math.floor(patchPiQmc.points.length / 2)].p50PgMl,
    qmcMidP95: patchPiQmc.points[Math.floor(patchPiQmc.points.length / 2)].p95PgMl,
  },
  b8: {
    ebMicroPeak: peakOf(ebMicro.timeline, 'estradiolPgMl'),
    eenFine15Peak: peakOf(eenFine15.timeline, 'estradiolPgMl'),
    eenMicellarPeak: peakOf(eenMicellar.timeline, 'estradiolPgMl'),
    eenCdPeak: peakOf(eenCd.timeline, 'estradiolPgMl'),
    evEo50Peak: peakOf(evEo50.timeline, 'estradiolPgMl'),
    gelCrust06Peak: peakOf(gelCrust06.timeline, 'estradiolPgMl'),
    gelIpm06Peak: peakOf(gelIpm06.timeline, 'estradiolPgMl'),
    rectE2WitPeak: peakOf(rectE2Wit.timeline, 'estradiolPgMl'),
    rectE1WitPeak: peakOf(rectE2Wit.timeline, 'estronePgMl'),
    vagP4Cocoa200Peak: peakOf(vagP4Cocoa200.timeline, 'progesteroneNgMl'),
  },
};

const outDir = path.resolve('fixtures');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'golden_benchmarks.json'), JSON.stringify(golden, null, 2));
console.log('Exported fixtures/golden_benchmarks.json (b1..b8)');
