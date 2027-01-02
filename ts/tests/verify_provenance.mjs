import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PARAMETER_PROVENANCE_REGISTRY,
  evaluateDoseEventProvenance,
  evaluateRegimenProvenance,
  FORMULATION_PRESETS,
  applyFormulationPreset,
} from '../../dist/index.js';

test('4-Tier parameter evidence provenance registry classifies clinical PK vs animal/IVPT vs indirect vs mechanistic priors', () => {
  assert.ok(PARAMETER_PROVENANCE_REGISTRY.length >= 25);
  for (const rec of PARAMETER_PROVENANCE_REGISTRY) {
    assert.ok(rec.primarySources.length >= 1, `${rec.id} must cite >= 1 primary source`);
    assert.ok(rec.applicabilityBounds.length > 10, `${rec.id} must declare applicability bounds`);
    assert.ok(rec.summary.zhCN.length > 6 && rec.summary.en.length > 6);
  }

  // Tier A: Commercial reference formulations with human clinical PK curves
  const evSesame = evaluateDoseEventProvenance({
    id: 'a1',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
    concentrationMgMl: 20.0,
  });
  assert.equal(evSesame.governingTier, 'tier_a_human_pk');
  assert.equal(evSesame.hasMechanisticPrior, false);
  assert.equal(evSesame.uncertaintyInflationFactor, 1.0);

  const ecCyclofem = evaluateDoseEventProvenance({
    id: 'a2',
    timeHours: 0,
    compound: 'EC',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'aqueous_microcrystal',
  });
  assert.equal(ecCyclofem.governingTier, 'tier_a_human_pk');

  const prolutexSc = evaluateDoseEventProvenance({
    id: 'a3',
    timeHours: 0,
    compound: 'P4',
    route: 'injection_sc',
    doseMg: 25.0,
    vehicle: 'aqueous_cyclodextrin',
  });
  assert.equal(prolutexSc.governingTier, 'tier_a_human_pk');

  // Tier B: Animal depot / human skin Franz-cell IVPT scaling
  const evMctStd = evaluateDoseEventProvenance({
    id: 'b1',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_sc',
    doseMg: 4.0,
    vehicle: 'mct_oil',
    concentrationMgMl: 20.0,
  });
  assert.equal(evMctStd.governingTier, 'tier_b_animal_or_ivpt');
  assert.equal(evMctStd.uncertaintyInflationFactor, 1.15);

  const versaCream = evaluateDoseEventProvenance({
    id: 'b2',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 1.5,
    transdermalBase: 'cream_emulsion',
  });
  assert.equal(versaCream.governingTier, 'tier_b_animal_or_ivpt');

  // Tier C: Indirect biopharmaceutic equation extrapolation (40 mg/mL micro-volume, Agofollin EB, PEG/portal suppository)
  const eenMct40 = evaluateDoseEventProvenance({
    id: 'c1',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_sc',
    doseMg: 4.5,
    vehicle: 'mct_oil',
    concentrationMgMl: 40.0,
  });
  assert.equal(eenMct40.governingTier, 'tier_c_indirect_literature');
  assert.equal(eenMct40.uncertaintyInflationFactor, 1.25);

  const ebAgofollin = evaluateDoseEventProvenance({
    id: 'c2',
    timeHours: 0,
    compound: 'EB',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'aqueous_microcrystal',
  });
  assert.equal(ebAgofollin.governingTier, 'tier_c_indirect_literature');

  // Tier D: Unvalidated mechanistic priors (EEn aqueous suspension, Tween-80 micelles, >0.15% crusting gel, post-op lining)
  const eenAq = evaluateDoseEventProvenance({
    id: 'd1',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_im',
    doseMg: 4.5,
    vehicle: 'aqueous_microcrystal',
  });
  assert.equal(eenAq.governingTier, 'tier_d_mechanistic_prior');
  assert.equal(eenAq.hasMechanisticPrior, true);
  assert.equal(eenAq.uncertaintyInflationFactor, 1.45);

  const tweenMicelle = evaluateDoseEventProvenance({
    id: 'd2',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_sc',
    doseMg: 4.0,
    vehicle: 'aqueous_micellar_emulsion',
  });
  assert.equal(tweenMicelle.governingTier, 'tier_d_mechanistic_prior');

  const crustGel = evaluateDoseEventProvenance({
    id: 'd3',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 2.0,
    transdermalBase: 'hydroalcoholic_carbomer',
    gelConcentrationPct: 0.6,
  });
  assert.equal(crustGel.governingTier, 'tier_d_mechanistic_prior');

  const colonicSupp = evaluateDoseEventProvenance({
    id: 'd4',
    timeHours: 0,
    compound: 'E2',
    route: 'vaginal',
    doseMg: 1.0,
    mucosalLining: 'colonic_lining',
  });
  assert.equal(colonicSupp.governingTier, 'tier_d_mechanistic_prior');

  // Regimen rollup takes the weakest tier across all constituent events
  const regimenReport = evaluateRegimenProvenance([
    { id: 'r1', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5, vehicle: 'sesame_oil' },
    { id: 'r2', timeHours: 24, compound: 'EV', route: 'injection_sc', doseMg: 4, vehicle: 'mct_oil', concentrationMgMl: 20 },
    { id: 'r3', timeHours: 48, compound: 'EEn', route: 'injection_sc', doseMg: 4, vehicle: 'mct_oil', concentrationMgMl: 40 },
    { id: 'r4', timeHours: 72, compound: 'EEn', route: 'injection_im', doseMg: 4, vehicle: 'aqueous_microcrystal' },
  ]);
  assert.equal(regimenReport.governingTier, 'tier_d_mechanistic_prior');
  assert.equal(regimenReport.hasMechanisticPrior, true);
  assert.deepEqual(regimenReport.tierCounts, {
    tier_a_human_pk: 1,
    tier_b_animal_or_ivpt: 1,
    tier_c_indirect_literature: 1,
    tier_d_mechanistic_prior: 1,
  });

  // Every preset exposes a valid evidenceTier consistent with its default compound/route evaluation
  for (const preset of FORMULATION_PRESETS) {
    assert.ok(
      ['tier_a_human_pk', 'tier_b_animal_or_ivpt', 'tier_c_indirect_literature', 'tier_d_mechanistic_prior'].includes(
        preset.evidenceTier,
      ),
      `Preset ${preset.id} missing valid evidenceTier`,
    );
    const sampleEv = applyFormulationPreset(
      {
        id: `p_${preset.id}`,
        timeHours: 0,
        compound: preset.supportedCompounds[0],
        route: preset.defaultRoutes[0],
        doseMg: preset.supportedCompounds[0] === 'P4' ? 100 : 2,
      },
      preset.id,
    );
    const evRep = evaluateDoseEventProvenance(sampleEv);
    assert.equal(
      evRep.governingTier,
      preset.evidenceTier,
      `Preset ${preset.id} declared ${preset.evidenceTier} but evaluated to ${evRep.governingTier}`,
    );
  }
});
