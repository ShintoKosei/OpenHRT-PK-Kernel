import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PARAMETER_PROVENANCE_REGISTRY,
  evaluateDoseEventProvenance,
  evaluateRegimenProvenance,
  FORMULATION_PRESETS,
  applyFormulationPreset,
  resolvePresetEvidenceTier,
  simulateMultiDrugPK,
} from '../../dist/index.js';

test('4-Tier parameter evidence provenance registry classifies clinical PK vs animal/IVPT vs indirect vs mechanistic priors', () => {
  assert.ok(PARAMETER_PROVENANCE_REGISTRY.length >= 25);
  for (const rec of PARAMETER_PROVENANCE_REGISTRY) {
    assert.ok(rec.primarySources.length >= 1, `${rec.id} must cite >= 1 primary source`);
    assert.ok(rec.applicabilityBounds.length > 10, `${rec.id} must declare applicability bounds`);
    assert.ok(rec.summary.zhCN.length > 6 && rec.summary.en.length > 6);
  }

  // Tier A: Commercial reference formulations within validated clinical bounds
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
  assert.equal(evSesame.outOfValidatedBounds, false);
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
  assert.equal(ecCyclofem.outOfValidatedBounds, false);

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

  // Tier C: Indirect biopharmaceutic equation extrapolation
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

  // Tier D: Unvalidated mechanistic priors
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
});

test('Executable applicability bounds automatically downgrade out-of-bounds Tier A/B regimens to Tier C', () => {
  // 1. Supraphysiologic 50 mg EV sesame-oil bolus exceeds validated [1.0, 12.0] mg clinical range
  const oobEv50 = evaluateDoseEventProvenance({
    id: 'oob_ev50',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 50.0,
    vehicle: 'sesame_oil',
    concentrationMgMl: 20.0,
  });
  assert.equal(oobEv50.outOfValidatedBounds, true);
  assert.equal(oobEv50.governingTier, 'tier_c_indirect_literature');
  assert.ok(oobEv50.uncertaintyInflationFactor >= 1.30);
  assert.ok(oobEv50.boundViolationReasons.some((r) => r.includes('ev_ec_eb_reference_oil_human_pk')));

  // 2. Tiny 25 cm2 smear on 0.06% EstroGel violates validated [80, 900] cm2 surface area bounds
  const oobTinyArea = evaluateDoseEventProvenance({
    id: 'oob_area',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 1.5,
    areaCm2: 25.0,
    transdermalBase: 'hydroalcoholic_carbomer',
    gelConcentrationPct: 0.06,
  });
  assert.equal(oobTinyArea.outOfValidatedBounds, true);
  assert.equal(oobTinyArea.governingTier, 'tier_c_indirect_literature');

  // 3. Coarse 95 um crystal size on EC aqueous microcrystalline suspension violates GMP [15, 40] um Cyclofem bounds
  const oobCoarseEc = evaluateDoseEventProvenance({
    id: 'oob_ec_um',
    timeHours: 0,
    compound: 'EC',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'aqueous_microcrystal',
    crystalParticleUm: 95.0,
  });
  assert.equal(oobCoarseEc.outOfValidatedBounds, true);
  assert.equal(oobCoarseEc.governingTier, 'tier_c_indirect_literature');

  // 4. Tier B VersaBase E2 cream at 12 mg exceeds 6 mg E2 bound -> downgrades Tier B -> Tier C
  const oobCreamE2 = evaluateDoseEventProvenance({
    id: 'oob_cream',
    timeHours: 0,
    compound: 'E2',
    route: 'transdermal_gel',
    doseMg: 12.0,
    transdermalBase: 'cream_emulsion',
  });
  assert.equal(oobCreamE2.outOfValidatedBounds, true);
  assert.equal(oobCreamE2.governingTier, 'tier_c_indirect_literature');

  // 5. Tier D mechanistic prior remains Tier D (never upgraded to Tier C) even at extreme doses
  const tierDExtreme = evaluateDoseEventProvenance({
    id: 'oob_tier_d',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_im',
    doseMg: 80.0,
    vehicle: 'aqueous_microcrystal',
  });
  assert.equal(tierDExtreme.governingTier, 'tier_d_mechanistic_prior');
});

test('Dynamic resolvePresetEvidenceTier(presetId, compound) & SimulationSummary.provenance active-dose composition', () => {
  // Explicit multi-compound preset differentiation checks
  assert.equal(resolvePresetEvidenceTier('inj_aq_microcrystal_commercial', 'EC'), 'tier_a_human_pk');
  assert.equal(resolvePresetEvidenceTier('inj_aq_microcrystal_commercial', 'EB'), 'tier_c_indirect_literature');
  assert.equal(resolvePresetEvidenceTier('inj_aq_microcrystal_commercial', 'E2'), 'tier_c_indirect_literature');
  assert.equal(resolvePresetEvidenceTier('inj_aq_microcrystal_commercial', 'T'), 'tier_c_indirect_literature');

  assert.equal(resolvePresetEvidenceTier('inj_aq_cyclodextrin_hpbcd', 'P4'), 'tier_a_human_pk');
  assert.equal(resolvePresetEvidenceTier('inj_aq_cyclodextrin_hpbcd', 'EEn'), 'tier_c_indirect_literature');

  assert.equal(resolvePresetEvidenceTier('supp_oil_softgel_punctured', 'P4'), 'tier_a_human_pk');
  assert.equal(resolvePresetEvidenceTier('supp_oil_softgel_punctured', 'E2'), 'tier_c_indirect_literature');

  assert.equal(resolvePresetEvidenceTier('inj_oil_castor_depot_10', 'EV'), 'tier_a_human_pk');
  assert.equal(resolvePresetEvidenceTier('inj_oil_castor_depot_10', 'EU'), 'tier_c_indirect_literature');

  // Exhaustively verify EVERY (preset, supportedCompound) pair matches evaluateDoseEventProvenance!
  for (const preset of FORMULATION_PRESETS) {
    assert.equal(resolvePresetEvidenceTier(preset.id), preset.evidenceTier);
    for (const compound of preset.supportedCompounds) {
      const typicalDoseMg =
        compound === 'P4'
          ? preset.category === 'suppository'
            ? 100.0
            : 25.0
          : compound === 'EU' || compound === 'TU'
            ? 40.0
            : compound === 'T' || compound === 'TC' || compound === 'TE'
              ? 25.0
              : 2.0;
      const sampleEv = applyFormulationPreset(
        {
          id: `p_${preset.id}_${compound}`,
          timeHours: 0,
          compound,
          route: preset.defaultRoutes[0],
          doseMg: typicalDoseMg,
        },
        preset.id,
      );
      const expectedTier = evaluateDoseEventProvenance(sampleEv).governingTier;
      const resolvedTier = resolvePresetEvidenceTier(preset.id, compound);
      assert.equal(
        resolvedTier,
        expectedTier,
        `Preset ${preset.id} + compound ${compound}: resolvePresetEvidenceTier=${resolvedTier} != provenance=${expectedTier}`,
      );
    }
  }

  // Verify SimulationSummary embeds full RegimenProvenanceReport + active-dose percentage share + OOB warning
  const sim = simulateMultiDrugPK(
    [
      { id: 's1', timeHours: 0, compound: 'E2', route: 'oral', doseMg: 2.0 }, // Tier A (2.0 mg active)
      { id: 's2', timeHours: 12, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.60 }, // Tier D (2.0 mg active)
    ],
    { bodyWeightKg: 65 },
    { startTimeHours: 0, endTimeHours: 48 },
  );
  assert.ok(sim.provenance);
  assert.equal(sim.provenance.governingTier, 'tier_d_mechanistic_prior');
  assert.equal(sim.provenance.hasMechanisticPrior, true);
  assert.ok(Math.abs(sim.provenance.tierShareByActiveDosePct.tier_a_human_pk - 50.0) < 1e-9);
  assert.ok(Math.abs(sim.provenance.tierShareByActiveDosePct.tier_d_mechanistic_prior - 50.0) < 1e-9);

  const oobSim = simulateMultiDrugPK(
    [{ id: 's_oob', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 50.0, vehicle: 'sesame_oil' }],
    { bodyWeightKg: 65 },
    { startTimeHours: 0, endTimeHours: 48 },
  );
  assert.equal(oobSim.provenance.outOfValidatedBoundsCount, 1);
  assert.equal(oobSim.provenance.governingTier, 'tier_c_indirect_literature');
  assert.ok(oobSim.warnings.some((w) => w.includes('exceed validated clinical parameter bounds')));
});
