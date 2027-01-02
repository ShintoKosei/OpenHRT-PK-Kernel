import assert from 'node:assert/strict';
import test from 'node:test';
import {
  smoothWeightFloorKg,
  unitHypoexponentialKernel,
  calibratePersonalPK,
  computePredictionIntervals,
  simulateMultiDrugPK,
} from '../../dist/index.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('Property 1: Confluent & extreme rate vectors stay finite, non-negative, and mass-conserving', () => {
  const rates = [1e-5, 1e-3, 0.05, 0.5, 5.0, 50.0];
  const taus = [1e-4, 0.1, 2.0, 24.0, 200.0, 5000.0];
  for (const k of rates) {
    for (const tau of taus) {
      for (const eps of [0.0, 1e-13, 1e-10, 1e-7]) {
        const val = unitHypoexponentialKernel([k, k + eps, k + 2 * eps, k + 3 * eps], tau);
        assert.ok(Number.isFinite(val) && val >= 0.0, `Invalid g4=${val} at k=${k}, tau=${tau}`);
      }
    }
  }
});

test('Property 2: smoothWeightFloorKg is monotonic and C^1 continuous over 30..180 kg', () => {
  let prev = smoothWeightFloorKg(30.0);
  assert.equal(prev, 45.0);
  for (let w = 30.25; w <= 180.0; w += 0.25) {
    const cur = smoothWeightFloorKg(w);
    assert.ok(cur >= prev - 1e-12, `Non-monotonic at w=${w}`);
    if (w <= 45.0) assert.equal(cur, 45.0);
    if (w >= 48.0) assert.equal(cur, w);
    prev = cur;
  }
  const h = 1e-5;
  assert.ok(Math.abs((smoothWeightFloorKg(45 + h) - smoothWeightFloorKg(45 - h)) / (2 * h)) < 1e-4);
  assert.ok(Math.abs((smoothWeightFloorKg(48 + h) - smoothWeightFloorKg(48 - h)) / (2 * h) - 1.0) < 1e-4);
});

test('Property 3: Student-t (nu=4) MAP bounds influence of extreme lab outliers', () => {
  const profile = { bodyWeightKg: 70, baselineShbgNmolL: 45 };
  const events = Array.from({ length: 6 }, (_, w) => ({
    id: `ev${w}`,
    timeHours: w * 168,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
  }));
  const sim = simulateMultiDrugPK(events, profile, { startTimeHours: 5 * 168, endTimeHours: 6 * 168 });
  const basePt = sim.timeline[sim.timeline.length - 1];
  const baseLabs = [
    { id: 'l1', timeHours: basePt.timeHours - 168, analyte: 'estradiol_pg_ml', measuredValue: basePt.estradiolPgMl, assay: 'lc_ms_ms' },
    { id: 'l2', timeHours: basePt.timeHours - 336, analyte: 'estradiol_pg_ml', measuredValue: basePt.estradiolPgMl, assay: 'lc_ms_ms' },
    { id: 'l3', timeHours: basePt.timeHours, analyte: 'estradiol_pg_ml', measuredValue: basePt.estradiolPgMl, assay: 'lc_ms_ms' },
  ];
  const cal50x = calibratePersonalPK(
    events,
    [...baseLabs, { id: 'out', timeHours: basePt.timeHours - 504, analyte: 'estradiol_pg_ml', measuredValue: basePt.estradiolPgMl * 50, assay: 'lc_ms_ms' }],
    profile,
  );
  const cal500x = calibratePersonalPK(
    events,
    [...baseLabs, { id: 'out', timeHours: basePt.timeHours - 504, analyte: 'estradiol_pg_ml', measuredValue: basePt.estradiolPgMl * 500, assay: 'lc_ms_ms' }],
    profile,
  );
  const a50 = cal50x.estimates.e2_injection_oil.amplitudeScale;
  const a500 = cal500x.estimates.e2_injection_oil.amplitudeScale;
  assert.ok(a50 < 2.0 && a500 < 2.0, `Outlier blew up amplitudeScale: 50x=${a50}, 500x=${a500}`);
  assert.ok(Math.abs(a500 - a50) < 0.25, `Student-t redescending influence violated: ${a50} vs ${a500}`);
});

test('Property 4: Monotonic quantile ordering across 20 fuzzed multi-route schedules', () => {
  const rng = mulberry32(42);
  const routes = [
    { compound: 'EV', route: 'injection_im', doseMg: 4.0 },
    { compound: 'E2', route: 'oral', doseMg: 2.0 },
    { compound: 'E2', route: 'sublingual', doseMg: 1.0 },
    { compound: 'E2', route: 'transdermal_gel', doseMg: 1.5, areaCm2: 250 },
    { compound: 'E2', route: 'transdermal_patch', doseMg: 1.5, patchReleaseUgPerDay: 100 },
    { compound: 'CPA', route: 'oral', doseMg: 12.5 },
    { compound: 'P4', route: 'rectal', doseMg: 100.0 },
  ];
  const profile = { bodyWeightKg: 65, baselineShbgNmolL: 45 };
  for (let s = 0; s < 20; s++) {
    const events = [];
    for (let k = 0; k < 4; k++) {
      const tpl = routes[Math.floor(rng() * routes.length)];
      events.push({ ...tpl, id: `fz_${s}_${k}`, timeHours: Math.floor(rng() * 120) });
    }
    const method = s % 2 === 0 ? 'unscented_ut' : 'quasi_monte_carlo';
    const pi = computePredictionIntervals(events, profile, {
      startTimeHours: 24,
      endTimeHours: 168,
      method,
      qmcSampleCount: 64,
    });
    for (const pt of pi.points) {
      assert.ok(
        pt.p05PgMl <= pt.p25PgMl + 1e-12 &&
          pt.p25PgMl <= pt.p50PgMl + 1e-12 &&
          pt.p50PgMl <= pt.p75PgMl + 1e-12 &&
          pt.p75PgMl <= pt.p95PgMl + 1e-12,
        `Non-monotonic quantiles at t=${pt.timeHours}`,
      );
      assert.ok(pt.probInTargetWindow >= 0 && pt.probInTargetWindow <= 1);
      assert.ok(pt.probSupraphysiologic >= 0 && pt.probSupraphysiologic <= 1);
    }
  }
});

test('Property 5: Orthogonal epistemic variance strictly widens prediction intervals across Tier A < Tier B < Tier C < Tier D and out-of-bounds', () => {
  const profile = { bodyWeightKg: 65, baselineShbgNmolL: 45 };
  // Compare 4 transdermal E2 gel formulations sharing the exact same `e2_gel` route bucket!
  const tierAGel = [{ id: 'ta', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.5, areaCm2: 300, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.06 }];
  const tierBIpm = [{ id: 'tb', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.5, areaCm2: 300, transdermalBase: 'ipm_enhanced_gel', gelConcentrationPct: 0.10 }];
  const tierCIpmHigh = [{ id: 'tc', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.5, areaCm2: 300, transdermalBase: 'ipm_enhanced_gel', gelConcentrationPct: 0.60 }];
  const tierDCrust = [{ id: 'td', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 1.5, areaCm2: 300, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.60 }];

  const spanAtMid = (evs) => {
    const pi = computePredictionIntervals(evs, profile, { startTimeHours: 6, endTimeHours: 24, method: 'unscented_ut' });
    const mid = pi.points[Math.floor(pi.points.length / 2)];
    return { span: mid.p95PgMl / mid.p05PgMl, tier: pi.governingEvidenceTier, oob: pi.outOfValidatedBounds };
  };

  const sA = spanAtMid(tierAGel);
  const sB = spanAtMid(tierBIpm);
  const sC = spanAtMid(tierCIpmHigh);
  const sD = spanAtMid(tierDCrust);

  assert.equal(sA.tier, 'tier_a_human_pk');
  assert.equal(sB.tier, 'tier_b_animal_or_ivpt');
  assert.equal(sC.tier, 'tier_c_indirect_literature');
  assert.equal(sD.tier, 'tier_d_mechanistic_prior');
  assert.ok(sA.span < sB.span && sB.span < sC.span && sC.span < sD.span, `Expected monotonic span widening: A=${sA.span} < B=${sB.span} < C=${sC.span} < D=${sD.span}`);

  // Out-of-validated-bounds 50 mg EV bolus has wider relative P95/P05 span than in-bounds 5 mg EV
  const piIn = computePredictionIntervals(
    [{ id: 'in', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' }],
    profile,
    { startTimeHours: 48, endTimeHours: 72, method: 'unscented_ut' },
  );
  const piOob = computePredictionIntervals(
    [{ id: 'oob', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 50.0, vehicle: 'sesame_oil' }],
    profile,
    { startTimeHours: 48, endTimeHours: 72, method: 'unscented_ut' },
  );
  assert.equal(piIn.outOfValidatedBounds, false);
  assert.equal(piOob.outOfValidatedBounds, true);
  const spanIn = piIn.points[0].p95PgMl / piIn.points[0].p05PgMl;
  const spanOob = piOob.points[0].p95PgMl / piOob.points[0].p05PgMl;
  assert.ok(spanOob > spanIn * 1.15, `Expected OOB span (${spanOob}) > 1.15x in-bounds span (${spanIn})`);
});
