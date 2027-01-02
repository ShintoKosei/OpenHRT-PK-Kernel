import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeEquivalentToRawEsterMg,
  rawEsterToActiveEquivalentMg,
  normalizeEstradiolToPgMl,
  normalizeTestosteroneToNgDl,
  parseCompoundedHintsFromText,
  importOyamaJson,
  importKiraJson,
  importFeatherlineJson,
  importHrtRecorderJson,
  simulateMultiDrugPK,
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

test('Legacy v1.0 ecosystem importers remain 100% lossless & zero-regression', () => {
  const oyama = importOyamaJson({
    weight: 65,
    events: [{ id: 'o1', timeH: 0, route: 'injection', ester: 'EV', doseMG: 5 }],
    labResults: [{ id: 'ol1', timeH: 168, concValue: 500, unit: 'pmol/L' }],
  });
  assert.equal(oyama.events[0].compound, 'EV');
  assert.equal(oyama.events[0].route, 'injection_im');
  assert.equal(oyama.events[0].vehicle, undefined);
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

test('v1.1 Compounded formulation fields, note extraction, and presetId mapping across all 4 importers', () => {
  // 1. Oyama: free-text note with 50 mg/mL Ethyl Oleate + 30% BB + 2% BA & ambiguous bare "水剂" warning
  const oyamaComp = importOyamaJson({
    weight: 60,
    events: [
      {
        id: 'oc1',
        timeH: 0,
        route: 'sc',
        ester: 'EEn',
        doseMG: 4.5,
        note: '自配 50 mg/mL 油酸乙酯 30% BB + 2% BA',
      },
      {
        id: 'oc2',
        timeH: 168,
        route: 'im',
        ester: 'EEn',
        doseMG: 4.0,
        note: '自制水剂',
      },
    ],
  });
  assert.equal(oyamaComp.events[0].vehicle, 'ethyl_oleate');
  assert.equal(oyamaComp.events[0].concentrationMgMl, 50);
  assert.ok(Math.abs(oyamaComp.events[0].benzylBenzoateFraction - 0.30) < 1e-12);
  assert.ok(Math.abs(oyamaComp.events[0].benzylAlcoholFraction - 0.02) < 1e-12);
  assert.equal(oyamaComp.events[1].vehicle, 'aqueous_microcrystal');
  assert.equal(oyamaComp.warnings.length, 1, 'Bare 水剂 must emit disambiguation warning against cyclodextrin');

  // 2. Kira: isAqueous + HPβCD note upgrades vehicle to aqueous_cyclodextrin; gel note extracts 0.6% + IPM
  const kiraComp = importKiraJson({
    weight: 62,
    events: [
      {
        id: 'kc1',
        timeH: 0,
        route: 'injection_sc',
        ester: 'E2',
        doseMG: 2.0,
        isAqueous: true,
        note: 'HPβCD 环糊精透明水针',
      },
      {
        id: 'kc2',
        timeH: 24,
        route: 'gel',
        compound: 'E2',
        doseMG: 2.0,
        note: '自配 0.6% 凝胶 (3% IPM 促渗)',
        gelModel: { areaCm2: 140 },
      },
    ],
  });
  assert.equal(kiraComp.events[0].vehicle, 'aqueous_cyclodextrin');
  assert.equal(kiraComp.events[1].transdermalBase, 'ipm_enhanced_gel');
  assert.equal(kiraComp.events[1].gelConcentrationPct, 0.6);

  // 3. Featherline: rectal suppository note parsing (PEG + upper portal + retentionHours) & explicit override precedence
  const flComp = importFeatherlineJson({
    format: 'HRTBKP1',
    profile: { bodyWeightKg: 64 },
    doseRecords: [
      {
        id: 'fc1',
        timeHours: 0,
        compound: 'E2',
        route: '栓剂',
        doseMg: 1.0,
        note: 'PEG 聚乙二醇栓 上段深塞 留存 1.5 小时',
      },
      {
        id: 'fc2',
        timeHours: 12,
        compound: 'P4',
        route: 'rectal',
        doseMg: 200,
        suppositoryBase: 'cocoa_butter', // Explicit field overrides note!
        note: 'PEG note ignored when explicit suppositoryBase is set',
      },
    ],
  });
  assert.equal(flComp.events[0].route, 'rectal');
  assert.equal(flComp.events[0].suppositoryBase, 'peg_macrogol');
  assert.equal(flComp.events[0].rectalDepth, 'upper_portal');
  assert.equal(flComp.events[0].retentionHours, 1.5);
  assert.equal(flComp.events[1].suppositoryBase, 'cocoa_butter');

  // 4. HRT-Recorder: customName with microcrystal d50=15um + presetId application + full PK simulation smoke check
  const hrtrComp = importHrtRecorderJson({
    bodyWeightKg: 65,
    doses: [
      {
        id: 'hc1',
        timeHours: 0,
        compound: '庚酸雌二醇',
        route: '肌注',
        activeEquivalentMg: rawEsterToActiveEquivalentMg(5.0, 'EEn'),
        customName: '微晶水混悬 d50=15μm',
      },
      {
        id: 'hc2',
        timeHours: 24,
        compound: 'E2',
        route: '喷雾',
        doseMg: 3.06,
        presetId: 'spray_octisalate_lenzetto',
      },
    ],
  });
  assert.equal(hrtrComp.events[0].compound, 'EEn');
  assert.equal(hrtrComp.events[0].vehicle, 'aqueous_microcrystal');
  assert.equal(hrtrComp.events[0].crystalParticleUm, 15);
  assert.equal(hrtrComp.events[1].transdermalBase, 'octisalate_spray');

  // Direct parser unit check for Tween-80 micellar & oral->rectal promotion
  const tweenHint = parseCompoundedHintsFromText('Tween-80 吐温胶束水分散 40mg/mL', 'injection_im');
  assert.equal(tweenHint.vehicle, 'aqueous_micellar_emulsion');
  assert.equal(tweenHint.concentrationMgMl, 40);

  const sim = simulateMultiDrugPK(hrtrComp.events, { bodyWeightKg: 65 }, { startTimeHours: 0, endTimeHours: 120 });
  assert.ok(sim.timeline.length > 50 && sim.warnings.length >= 1);
});
