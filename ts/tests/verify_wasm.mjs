import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { simulateMultiDrugPK, computePredictionIntervals } from '../../dist/index.js';

const DEFAULT_WASM_PATH = path.resolve(
  'rust/target/wasm32-unknown-unknown/release/openhrt_pk_kernel.wasm',
);

function assertRelClose(label, got, expected, tol = 1e-9) {
  const rel = Math.abs(got - expected) / Math.max(1e-12, Math.abs(expected));
  assert.ok(rel < tol, `${label}: wasm=${got}, ts=${expected}, rel=${rel}`);
}

test('WASM linear-memory parity with TypeScript (< 1e-9) and fail-closed input validation', async (t) => {
  const wasmPath = process.env.OPENHRT_WASM_PATH ?? DEFAULT_WASM_PATH;
  if (!fs.existsSync(wasmPath)) {
    if (process.env.OPENHRT_REQUIRE_WASM === '1') {
      assert.fail(`Required WASM artifact not found at ${wasmPath}`);
    }
    t.skip(`WASM artifact not built locally (${wasmPath}); enforced in CI`);
    return;
  }

  const wasmBytes = fs.readFileSync(wasmPath);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  const mem = ex.memory;

  // Event stride = 18 f64:
  // [timeH, compound, route, doseMg, vehicle, injSite, areaCm2, skinSite, patchUgDay, withFood,
  //  concentrationMgMl, crystalParticleUm, gelConcentrationPct, retentionHours, transdermalBase, suppositoryBase, rectalDepth, mucosalLining]
  const evArr = new Float64Array([
    0.0, 2.0, 0.0, 5.0, 6.0, 0.0, 0.0, 0.0, 0.0, -1.0,  0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,  // EV 5mg IM sesame
    0.0, 4.0, 0.0, 2.0, 5.0, 0.0, 0.0, 0.0, 0.0, -1.0,  0.0, 15.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, // EEn 2mg aqueous microcrystal 15um
    12.0, 0.0, 9.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 0.0,  // E2 1mg rectal witepsol
    12.0, 13.0, 9.0, 100.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2.0, 1.0, 0.0, // P4 100mg rectal cocoa butter
  ]);
  const profArr = new Float64Array([70.0, 43.0, 45.0, 0.0, 0.0, 0.0]);
  const maxPts = 1024;
  const outBytes = maxPts * 6 * 8;

  const evPtr = ex.openhrt_wasm_alloc(evArr.byteLength);
  const profPtr = ex.openhrt_wasm_alloc(profArr.byteLength);
  const outPtr = ex.openhrt_wasm_alloc(outBytes);
  assert.equal(evPtr % 8, 0);
  assert.equal(profPtr % 8, 0);
  assert.equal(outPtr % 8, 0);

  try {
    new Float64Array(mem.buffer, evPtr, evArr.length).set(evArr);
    new Float64Array(mem.buffer, profPtr, profArr.length).set(profArr);

    const nSim = ex.openhrt_wasm_simulate_flat(evPtr, 4, profPtr, 0.0, 168.0, outPtr, maxPts);
    assert.ok(nSim > 0);
    const simView = new Float64Array(mem.buffer, outPtr, nSim * 6);

    const tsEvents = [
      { id: 'e1', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' },
      { id: 'e2', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 2.0, vehicle: 'aqueous_microcrystal', crystalParticleUm: 15 },
      { id: 'e3', timeHours: 12, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'hard_fat_witepsol', rectalDepth: 'lower_middle' },
      { id: 'e4', timeHours: 12, compound: 'P4', route: 'rectal', doseMg: 100.0, suppositoryBase: 'cocoa_butter', rectalDepth: 'lower_middle' },
    ];
    const tsProfile = { bodyWeightKg: 70.0, albuminGL: 43.0, baselineShbgNmolL: 45.0, endogenousE2PgMl: 0, endogenousTNgDl: 0 };
    const tsSim = simulateMultiDrugPK(tsEvents, tsProfile, { startTimeHours: 0, endTimeHours: 168 });

    assert.equal(nSim, tsSim.timeline.length);
    const mid = Math.floor(nSim / 2);
    assertRelClose('sim.mid.e2', simView[mid * 6 + 1], tsSim.timeline[mid].estradiolPgMl);
    assertRelClose('sim.mid.p4', simView[mid * 6 + 5], tsSim.timeline[mid].progesteroneNgMl);

    const nPi = ex.openhrt_wasm_prediction_intervals_flat(evPtr, 4, profPtr, 0.0, 168.0, 0, 64, outPtr, maxPts);
    assert.ok(nPi > 0);
    const piView = new Float64Array(mem.buffer, outPtr, nPi * 6);
    const tsPi = computePredictionIntervals(tsEvents, tsProfile, { startTimeHours: 0, endTimeHours: 168, method: 'unscented_ut' });
    assert.equal(nPi, tsPi.points.length);
    const pMid = Math.floor(nPi / 2);
    assertRelClose('pi.mid.p50', piView[pMid * 6 + 3], tsPi.points[pMid].p50PgMl);
    assertRelClose('pi.mid.p95', piView[pMid * 6 + 5], tsPi.points[pMid].p95PgMl);

    // Fail-closed WASM validation checks (OPENHRT_ERR_INVALID_INPUT === -1)
    const invalidMutations = [
      [1, 99.0, 'out-of-range compound 99'],
      [1, -1.0, 'negative compound -1 (must not saturate to 0)'],
      [1, 1.5, 'fractional compound 1.5'],
      [1, Number.NaN, 'NaN compound (must not truncate to 0)'],
      [2, 99.0, 'out-of-range route 99'],
      [3, -2.0, 'negative doseMg'],
      [4, 42.0, 'out-of-range vehicle 42'],
      [9, 2.0, 'invalid withFood tristate 2'],
      [12, 120.0, 'gelConcentrationPct > 100'],
    ];

    for (const [idx, badVal, desc] of invalidMutations) {
      const badEv = new Float64Array(evArr.subarray(0, 18));
      badEv[idx] = badVal;
      new Float64Array(mem.buffer, evPtr, 18).set(badEv);
      const rc = ex.openhrt_wasm_simulate_flat(evPtr, 1, profPtr, 0.0, 48.0, outPtr, maxPts);
      assert.equal(rc, -1, `Expected -1 for ${desc}, got ${rc}`);
    }

    // Restore valid event and test invalid method & inverted time window
    new Float64Array(mem.buffer, evPtr, evArr.length).set(evArr);
    assert.equal(
      ex.openhrt_wasm_simulate_flat(evPtr, 1, profPtr, 48.0, 12.0, outPtr, maxPts),
      -1,
      'Inverted start > end time window must return -1',
    );
    assert.equal(
      ex.openhrt_wasm_prediction_intervals_flat(evPtr, 1, profPtr, 0.0, 48.0, 9, 64, outPtr, maxPts),
      -1,
      'Out-of-range PI method code 9 must return -1',
    );
  } finally {
    ex.openhrt_wasm_free(evPtr, evArr.byteLength);
    ex.openhrt_wasm_free(profPtr, profArr.byteLength);
    ex.openhrt_wasm_free(outPtr, outBytes);
  }
});
