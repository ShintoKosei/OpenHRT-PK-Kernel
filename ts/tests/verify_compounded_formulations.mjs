import assert from 'node:assert/strict';
import test from 'node:test';
import { simulateMultiDrugPK, computePredictionIntervals } from '../../dist/index.js';

const PROFILE = {
  bodyWeightKg: 65.0,
  ageYears: 25,
  albuminGL: 43.0,
  baselineShbgNmolL: 45.0,
};

test('8a. Aqueous Injectables: EB microcrystal > EB oil inversion, EEn crystal d50 & micellar burst, HPbetaCD 1h spike', () => {
  // 1. EB (Agofollin Depot): dense 195C crystal lattice lasts 3-4x LONGER than EB in oil!
  const ebOil = simulateMultiDrugPK(
    [{ id: 'ebo', timeHours: 0, compound: 'EB', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  const ebAq = simulateMultiDrugPK(
    [{ id: 'eba', timeHours: 0, compound: 'EB', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  const ebOilDay7 = ebOil.timeline.find((p) => Math.abs(p.timeHours - 168) < 1.0).estradiolPgMl;
  const ebAqDay7 = ebAq.timeline.find((p) => Math.abs(p.timeHours - 168) < 1.0).estradiolPgMl;

  // 2. EEn 5 mg: Sesame oil vs fine microcrystal (15 um) vs coarse crystal (80 um) vs Tween-80 micellar vs HPbetaCD solution
  const eenOil = simulateMultiDrugPK(
    [{ id: 'eno', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'sesame_oil' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  const eenFine = simulateMultiDrugPK(
    [{ id: 'enf', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal', crystalParticleUm: 15 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  const eenCoarse = simulateMultiDrugPK(
    [{ id: 'enc', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_microcrystal', crystalParticleUm: 80 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 240 },
  );
  const eenCd = simulateMultiDrugPK(
    [{ id: 'encd', timeHours: 0, compound: 'EEn', route: 'injection_im', doseMg: 5.0, vehicle: 'aqueous_cyclodextrin' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 96 },
  );

  const maxOf = (sim) => sim.timeline.reduce((m, p) => (p.estradiolPgMl > m.c ? { t: p.timeHours, c: p.estradiolPgMl } : m), { t: 0, c: 0 });
  const pkOil = maxOf(eenOil);
  const pkFine = maxOf(eenFine);
  const pkCoarse = maxOf(eenCoarse);
  const pkCd = maxOf(eenCd);

  console.log(`[PASS] EB 5mg Day-7 level: Sesame Oil=${ebOilDay7.toFixed(1)} pg/mL vs Agofollin Microcrystal=${ebAqDay7.toFixed(1)} pg/mL`);
  console.log(`[PASS] EEn 5mg Peaks: Oil=${pkOil.c.toFixed(0)}@${(pkOil.t/24).toFixed(1)}d | Fine-15um=${pkFine.c.toFixed(0)}@${(pkFine.t/24).toFixed(1)}d | Coarse-80um=${pkCoarse.c.toFixed(0)}@${(pkCoarse.t/24).toFixed(1)}d | HPbCD=${pkCd.c.toFixed(0)}@${pkCd.t.toFixed(1)}h`);

  assert.ok(ebAqDay7 > ebOilDay7 * 4.0, 'EB aqueous microcrystalline suspension must outlast EB oil at Day 7');
  assert.ok(pkFine.c > pkCoarse.c * 1.4 && pkFine.t < pkCoarse.t, 'Fine 15um crystals dissolve faster than coarse 80um crystals');
  assert.ok(pkCd.c > pkOil.c * 4.0 && pkCd.t < 8.0, 'Cyclodextrin aqueous solution spikes within hours (no depot)');
  assert.ok(eenCd.warnings.length >= 1 && eenFine.warnings.length >= 1, 'Safety warnings emitted for CD & EEn aqueous');
});

test('8b. Compounded Oil Concentration (5 vs 50 mg/mL), Ethyl Oleate vs Castor, & High-Strength DIY Gel Crystallization', () => {
  // 5 mg EV at 5 mg/mL (1.0 mL) in Castor oil vs 50 mg/mL (0.10 mL) in Ethyl Oleate + 30% BB
  const lowConcCastor = simulateMultiDrugPK(
    [{ id: 'o1', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'castor_oil', concentrationMgMl: 5.0, benzylBenzoateFraction: 0.0 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 168 },
  );
  const highConcEo = simulateMultiDrugPK(
    [{ id: 'o2', timeHours: 0, compound: 'EV', route: 'injection_im', doseMg: 5.0, vehicle: 'ethyl_oleate', concentrationMgMl: 50.0, benzylBenzoateFraction: 0.30 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 168 },
  );
  const maxCastor = Math.max(...lowConcCastor.timeline.map((p) => p.estradiolPgMl));
  const maxEo = Math.max(...highConcEo.timeline.map((p) => p.estradiolPgMl));

  // Transdermal 2 mg E2 across commercial 0.06% Carbomer vs 0.6% pure-alcohol DIY (flash-crystallization crust) vs 0.6% IPM-enhanced vs Cream vs Spray
  const aucOf = (sim) => {
    let s = 0;
    const tl = sim.timeline;
    for (let i = 1; i < tl.length; i++) s += 0.5 * (tl[i - 1].estradiolPgMl + tl[i].estradiolPgMl) * (tl[i].timeHours - tl[i - 1].timeHours);
    return s;
  };
  const gComm = simulateMultiDrugPK([{ id: 'g1', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 400, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.06 }], PROFILE, { startTimeHours: 0, endTimeHours: 72 });
  const gDiyCrust = simulateMultiDrugPK([{ id: 'g2', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 120, transdermalBase: 'hydroalcoholic_carbomer', gelConcentrationPct: 0.60 }], PROFILE, { startTimeHours: 0, endTimeHours: 72 });
  const gDiyIpm = simulateMultiDrugPK([{ id: 'g3', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 120, transdermalBase: 'ipm_enhanced_gel', gelConcentrationPct: 0.60 }], PROFILE, { startTimeHours: 0, endTimeHours: 72 });
  const gSpray = simulateMultiDrugPK([{ id: 'g4', timeHours: 0, compound: 'E2', route: 'transdermal_gel', doseMg: 2.0, areaCm2: 40, transdermalBase: 'octisalate_spray' }], PROFILE, { startTimeHours: 0, endTimeHours: 72 });

  console.log(`[PASS] Oil 5mg EV Peak: 5mg/mL Castor=${maxCastor.toFixed(0)} pg/mL vs 50mg/mL EthylOleate+30%BB=${maxEo.toFixed(0)} pg/mL`);
  console.log(`[PASS] Gel 2mg AUC72: Comm-0.06%=${aucOf(gComm).toFixed(0)} | DIY-0.6%-NoEnhancer=${aucOf(gDiyCrust).toFixed(0)} (crust loss) | DIY-0.6%-IPM=${aucOf(gDiyIpm).toFixed(0)} | Spray=${aucOf(gSpray).toFixed(0)}`);

  assert.ok(maxEo > maxCastor * 1.8, '50 mg/mL Ethyl Oleate + 30% BB must peak substantially higher than 5 mg/mL Castor');
  assert.ok(aucOf(gDiyCrust) < aucOf(gComm) * 0.70, 'High-conc pure alcohol gel suffers flash-evaporation crystallization loss');
  assert.ok(aucOf(gDiyIpm) > aucOf(gDiyCrust) * 1.9, 'IPM enhancer prevents crystal collapse and boosts SC lipid partitioning');
  assert.ok(aucOf(gSpray) < aucOf(gComm) * 0.50, 'Octisalate metered spray has ~3x lower Cavg/mg than Divigel/EstroGel');
});

test('8c. Mucosal Suppositories (E2 & P4): Lauritzen 1986 E2:E1 inversion, Base Physics (PEG vs Cocoa Butter), Portal Depth & Retention Truncation', () => {
  // 1 mg Rectal E2 in Witepsol vs PEG vs Upper-Rectal Portal vs Early 1.5h Expulsion
  const e2RectWitepsol = simulateMultiDrugPK(
    [{ id: 'r1', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'hard_fat_witepsol', rectalDepth: 'lower_middle' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 36 },
  );
  const e2RectPeg = simulateMultiDrugPK(
    [{ id: 'r2', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'peg_macrogol', rectalDepth: 'lower_middle' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 36 },
  );
  const e2RectUpper = simulateMultiDrugPK(
    [{ id: 'r3', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'hard_fat_witepsol', rectalDepth: 'upper_portal' }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 36 },
  );
  const e2RectExpelled = simulateMultiDrugPK(
    [{ id: 'r4', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0, suppositoryBase: 'cocoa_butter', retentionHours: 1.0 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 36 },
  );

  const maxE2 = (sim) => sim.timeline.reduce((m, p) => (p.estradiolPgMl > m.c ? { t: p.timeHours, c: p.estradiolPgMl, e1: p.estronePgMl } : m), { t: 0, c: 0, e1: 0 });
  const pkWit = maxE2(e2RectWitepsol);
  const pkPeg = maxE2(e2RectPeg);
  const pkUp = maxE2(e2RectUpper);
  const pkExp = maxE2(e2RectExpelled);

  // Mircioiu 1998 P4 sub-linearity: 200 mg vs 100 mg cocoa butter suppository (ratio ~ 1.37x, NOT 2.0x!)
  const p4_100 = simulateMultiDrugPK([{ id: 'p100', timeHours: 0, compound: 'P4', route: 'vaginal', doseMg: 100, suppositoryBase: 'cocoa_butter' }], PROFILE, { startTimeHours: 0, endTimeHours: 48 });
  const p4_200 = simulateMultiDrugPK([{ id: 'p200', timeHours: 0, compound: 'P4', route: 'vaginal', doseMg: 200, suppositoryBase: 'cocoa_butter' }], PROFILE, { startTimeHours: 0, endTimeHours: 48 });
  const maxP4_100 = Math.max(...p4_100.timeline.map((p) => p.progesteroneNgMl));
  const maxP4_200 = Math.max(...p4_200.timeline.map((p) => p.progesteroneNgMl));

  // Prediction interval support on e2_suppository bucket
  const piSupp = computePredictionIntervals(
    [{ id: 'r1', timeHours: 0, compound: 'E2', route: 'rectal', doseMg: 1.0 }],
    PROFILE,
    { startTimeHours: 0, endTimeHours: 24, method: 'unscented_ut' },
  );

  console.log(`[PASS] Rectal 1mg E2: Witepsol Cmax=${pkWit.c.toFixed(0)} pg/mL @ ${pkWit.t.toFixed(1)}h (E2:E1=${(pkWit.c/pkWit.e1).toFixed(1)}) | PEG=${pkPeg.c.toFixed(0)}@${pkPeg.t.toFixed(1)}h | UpperPortal=${pkUp.c.toFixed(0)} | 1h-Expelled=${pkExp.c.toFixed(0)}`);
  console.log(`[PASS] Mircioiu 1998 P4 Cocoa-Butter Saturation: 100mg=${maxP4_100.toFixed(1)} vs 200mg=${maxP4_200.toFixed(1)} ng/mL (ratio ${(maxP4_200/maxP4_100).toFixed(2)}x vs lit 1.37x)`);

  assert.ok(pkWit.c >= 420 && pkWit.c <= 820, `Lauritzen 1986 1mg rectal E2 Cmax (~620 pg/mL), got ${pkWit.c}`);
  assert.ok(pkWit.c / pkWit.e1 > 3.5, 'Lower/middle rectal E2 bypasses liver -> E2:E1 > 3.5 (vs oral 0.2)');
  assert.ok(pkPeg.t <= pkWit.t && pkPeg.c > pkWit.c, 'Hydrophilic PEG base peaks faster and higher than fatty base');
  assert.ok(pkUp.c < pkWit.c * 0.55, 'Upper-rectal portal drainage loses >45% to first-pass hepatic extraction');
  assert.ok(pkExp.c < pkWit.c * 0.65, '1h early expulsion truncates absorbed dose');
  assert.ok(maxP4_200 / maxP4_100 >= 1.25 && maxP4_200 / maxP4_100 <= 1.50, 'Mircioiu 1998 200mg/100mg ~1.37x saturation');
  assert.ok(piSupp.points.length > 10 && piSupp.points[5].p95PgMl > piSupp.points[5].p05PgMl * 3.0, 'Suppository PI supported');
});
