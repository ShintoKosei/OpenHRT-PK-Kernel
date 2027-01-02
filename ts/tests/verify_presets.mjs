import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FORMULATION_PRESETS,
  getFormulationPreset,
  listFormulationPresets,
  applyFormulationPreset,
  inspectDoseEventGuardrails,
} from '../../dist/presets/index.js';
import { simulateMultiDrugPK } from '../../dist/index.js';

test('Formulation presets cover all 3 categories, physical appearance hints, and non-destructive field merging', () => {
  assert.ok(FORMULATION_PRESETS.length >= 16);

  const injEEn = listFormulationPresets({ category: 'injectable', compound: 'EEn' });
  assert.ok(injEEn.some((p) => p.defaults.vehicle === 'mct_oil'));
  assert.ok(injEEn.some((p) => p.defaults.vehicle === 'aqueous_microcrystal'));
  assert.ok(injEEn.some((p) => p.defaults.vehicle === 'aqueous_micellar_emulsion'));
  assert.ok(injEEn.some((p) => p.defaults.vehicle === 'aqueous_cyclodextrin'));

  // Distinct physical appearance cues prevent confusing clear cyclodextrin with milky microcrystal suspension
  const cdPreset = getFormulationPreset('inj_aq_cyclodextrin_hpbcd');
  const mcPreset = getFormulationPreset('inj_aq_microcrystal_commercial');
  assert.equal(cdPreset.appearance, 'water_clear_aqueous');
  assert.equal(mcPreset.appearance, 'milky_white_suspension');
  assert.equal(cdPreset.riskTier, 'critical_spike');

  // Non-destructive preset application: explicit user values take precedence over preset defaults
  const merged = applyFormulationPreset(
    {
      id: 'ev1',
      timeHours: 0,
      compound: 'EEn',
      route: 'injection_sc',
      doseMg: 4.0,
      concentrationMgMl: 50.0, // overrides preset's 40.0
    },
    'inj_oil_mct_compounded_40',
  );
  assert.equal(merged.vehicle, 'mct_oil');
  assert.equal(merged.concentrationMgMl, 50.0);
  assert.equal(merged.benzylBenzoateFraction, 0.20);

  // Every preset produces finite, non-NaN simulation trajectories
  for (const preset of FORMULATION_PRESETS) {
    const ev = applyFormulationPreset(
      {
        id: `smoke_${preset.id}`,
        timeHours: 0,
        compound: preset.supportedCompounds[0],
        route: preset.defaultRoutes[0],
        doseMg: preset.supportedCompounds[0] === 'P4' ? 100.0 : 2.0,
      },
      preset.id,
    );
    const sim = simulateMultiDrugPK([ev], { bodyWeightKg: 62 }, { startTimeHours: 0, endTimeHours: 72 });
    assert.ok(sim.timeline.every((pt) => Number.isFinite(pt.estradiolPgMl) && Number.isFinite(pt.progesteroneNgMl)));
  }
});

test('Bilingual pre-submit guardrail diagnostics catch dangerous formulation pitfalls', () => {
  // 1. Cyclodextrin no-depot spike guard
  const diagCd = inspectDoseEventGuardrails({
    id: 'g1',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_sc',
    doseMg: 5.0,
    vehicle: 'aqueous_cyclodextrin',
  });
  assert.ok(diagCd.some((d) => d.code === 'CYCLODEXTRIN_NO_DEPOT_SPIKE' && d.severity === 'high_risk'));
  assert.ok(diagCd[0].title.zhCN.length > 4 && diagCd[0].title.en.length > 4);

  // 2. EEn aqueous low-MP variability + EB long lattice tail + high-conc micro-volume dead space
  const diagEenAq = inspectDoseEventGuardrails({
    id: 'g2',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_im',
    doseMg: 4.5,
    vehicle: 'aqueous_microcrystal',
  });
  assert.ok(diagEenAq.some((d) => d.code === 'EEN_AQUEOUS_LOW_MELTING_POINT'));

  const diagEbAq = inspectDoseEventGuardrails({
    id: 'g3',
    timeHours: 0,
    compound: 'EB',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'aqueous_microcrystal',
  });
  assert.ok(diagEbAq.some((d) => d.code === 'EB_AQUEOUS_LONG_LATTICE_TAIL'));

  const diagHighConc = inspectDoseEventGuardrails({
    id: 'g4',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_sc',
    doseMg: 4.0,
    vehicle: 'ethyl_oleate',
    concentrationMgMl: 50.0,
  });
  assert.ok(diagHighConc.some((d) => d.code === 'HIGH_CONC_OIL_MICRO_VOLUME'));

  // 3. Unenhanced high-% gel crystal crust vs IPM-enhanced gel (no crust warning)
  const diagCrust = inspectDoseEventGuardrails({
    id: 'g5',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 2.0,
    gelConcentrationPct: 0.6,
    transdermalBase: 'hydroalcoholic_carbomer',
  });
  assert.ok(diagCrust.some((d) => d.code === 'HIGH_CONC_GEL_CRYSTAL_CRUST'));

  const diagIpmClean = inspectDoseEventGuardrails({
    id: 'g6',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 2.0,
    areaCm2: 150,
    gelConcentrationPct: 0.6,
    transdermalBase: 'ipm_enhanced_gel',
  });
  assert.ok(!diagIpmClean.some((d) => d.code === 'HIGH_CONC_GEL_CRYSTAL_CRUST'));

  // 4. Deep upper-rectal portal drainage & high-dose suppository saturation
  const diagRect = inspectDoseEventGuardrails({
    id: 'g7',
    timeHours: 0,
    compound: 'E2',
    route: 'rectal',
    doseMg: 2.0,
    rectalDepth: 'upper_portal',
  });
  assert.ok(diagRect.some((d) => d.code === 'RECTAL_UPPER_PORTAL_FIRST_PASS'));
  assert.ok(diagRect.some((d) => d.code === 'SUPPOSITORY_MUCOSAL_SATURATION'));
});
