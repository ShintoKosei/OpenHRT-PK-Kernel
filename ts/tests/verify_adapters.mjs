import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeEquivalentToRawEsterMg,
  rawEsterToActiveEquivalentMg,
  normalizeEstradiolToPgMl,
  normalizeTestosteroneToNgDl,
  importOyamaJson,
  importKiraJson,
  importFeatherlineJson,
  importHrtRecorderJson,
} from '../../dist/index.js';

test('Unit normalizations and ester stoichiometry round-trip', () => {
  const e2PgMl = normalizeEstradiolToPgMl(1000.0, 'pmol/L');
  assert.ok(Math.abs(e2PgMl - 272.38) < 1e-12);

  const tNgDl = normalizeTestosteroneToNgDl(10.0, 'nmol/L');
  assert.ok(Math.abs(tNgDl - 288.42) < 1e-12);

  for (const compound of ['EV', 'EC', 'EEn', 'EU']) {
    const raw = 5.0;
    const active = rawEsterToActiveEquivalentMg(raw, compound);
    const back = activeEquivalentToRawEsterMg(active, compound);
    assert.ok(Math.abs(back - raw) < 1e-12, `Round-trip failed for ${compound}`);
  }
});

test('Ecosystem importers: Oyama, Kira, Featherline, HRT-Recorder', () => {
  const oyama = importOyamaJson({
    weight: 65,
    events: [{ id: 'o1', timeH: 0, route: 'injection', ester: 'EV', doseMG: 5 }],
    labResults: [{ id: 'ol1', timeH: 168, concValue: 500, unit: 'pmol/L' }],
  });
  assert.equal(oyama.events[0].compound, 'EV');
  assert.equal(oyama.events[0].route, 'injection_im');
  assert.ok(Math.abs(oyama.labs[0].measuredValue - 500 * 0.27238) < 1e-12);

  const kira = importKiraJson({
    weight: 62,
    events: [
      {
        id: 'k1',
        timeH: 0,
        route: 'gel',
        compound: 'E2',
        doseMG: 1.5,
        gelModel: { areaCm2: 200, skinSite: 'scrotal_genital' },
      },
      { id: 'k2', timeH: 24, route: 'injection_im', ester: 'EC', doseMG: 5, isAqueous: true },
    ],
  });
  assert.equal(kira.events[0].areaCm2, 200);
  assert.equal(kira.events[0].skinSite, 'scrotal_genital');
  assert.equal(kira.events[1].vehicle, 'aqueous_microcrystal');

  const fl = importFeatherlineJson({
    format: 'HRTBKP1',
    profile: { bodyWeightKg: 60 },
    doseRecords: [
      { id: 'f1', timestampMs: 1_700_000_000_000, compound: 'EV', route: 'injection_im', doseMg: 4 },
      { id: 'f2', timestampMs: 1_700_000_000_000 + 7 * 24 * 3_600_000, compound: 'EV', route: 'injection_im', doseMg: 4 },
    ],
    labRecords: [
      { id: 'fl1', timestampMs: 1_700_000_000_000, value: 120, unit: 'pg/mL', assay: 'lc_ms_ms', biotinWithin48h: true },
    ],
  });
  assert.equal(fl.events[1].timeHours, 168);
  assert.equal(fl.labs[0].biotinWithin48h, true);

  const activeMg = rawEsterToActiveEquivalentMg(5.0, 'EEn');
  const hrtr = importHrtRecorderJson({
    doses: [{ id: 'h1', timeHours: 0, compound: 'EEn', route: 'injection_im', activeEquivalentMg: activeMg }],
  });
  assert.ok(Math.abs(hrtr.events[0].doseMg - 5.0) < 1e-12);
});
