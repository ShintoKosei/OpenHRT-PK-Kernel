use std::fs;
use std::path::Path;

use openhrt_pk_kernel::{
    evaluate_dose_event_provenance, evaluate_regimen_provenance, simulate_multi_drug_pk,
    AdministrationRoute, CompoundId, DepotVehicle, DoseEvent, EvidenceTier, MucosalLiningType,
    PatientProfile, SimulationOptions, TransdermalVehicleBase, PARAMETER_PROVENANCE_REGISTRY,
};

#[test]
fn provenance_registry_tiers_and_out_of_bounds_downgrade_match_typescript() {
    assert!(PARAMETER_PROVENANCE_REGISTRY.len() >= 25);

    // Tier A within bounds: Standard 5 mg EV in sesame oil (20 mg/mL)
    let mut ev_sesame = DoseEvent::new(
        "a1",
        0.0,
        CompoundId::EV,
        AdministrationRoute::InjectionIm,
        5.0,
    );
    ev_sesame.vehicle = Some(DepotVehicle::SesameOil);
    ev_sesame.concentration_mg_ml = Some(20.0);
    let rep_a = evaluate_dose_event_provenance(&ev_sesame);
    assert_eq!(rep_a.governing_tier, EvidenceTier::TierAHumanPk);
    assert!(!rep_a.has_mechanistic_prior);
    assert!(!rep_a.out_of_validated_bounds);
    assert_eq!(rep_a.uncertainty_inflation_factor, 1.00);

    // Out-of-bounds 50 mg EV bolus -> auto-downgraded from Tier A to Tier C
    let mut ev_oob_50 = ev_sesame.clone();
    ev_oob_50.id = "oob_50".into();
    ev_oob_50.dose_mg = 50.0;
    let rep_oob = evaluate_dose_event_provenance(&ev_oob_50);
    assert!(rep_oob.out_of_validated_bounds);
    assert_eq!(rep_oob.governing_tier, EvidenceTier::TierCIndirectLiterature);
    assert!(rep_oob.uncertainty_inflation_factor >= 1.30);

    // Out-of-bounds coarse 95 um crystal on EC Cyclofem -> auto-downgraded to Tier C
    let mut ec_coarse = DoseEvent::new(
        "oob_ec",
        0.0,
        CompoundId::EC,
        AdministrationRoute::InjectionIm,
        5.0,
    );
    ec_coarse.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    ec_coarse.crystal_particle_um = Some(95.0);
    let rep_ec_oob = evaluate_dose_event_provenance(&ec_coarse);
    assert!(rep_ec_oob.out_of_validated_bounds);
    assert_eq!(
        rep_ec_oob.governing_tier,
        EvidenceTier::TierCIndirectLiterature
    );

    // Tier B: EV in MCT oil at standard 20 mg/mL
    let mut ev_mct_std = DoseEvent::new(
        "b1",
        0.0,
        CompoundId::EV,
        AdministrationRoute::InjectionSc,
        4.0,
    );
    ev_mct_std.vehicle = Some(DepotVehicle::MctOil);
    ev_mct_std.concentration_mg_ml = Some(20.0);
    assert_eq!(
        evaluate_dose_event_provenance(&ev_mct_std).governing_tier,
        EvidenceTier::TierBAnimalOrIvpt
    );

    // Tier C: Compounded 40 mg/mL MCT micro-volume
    let mut een_mct_40 = DoseEvent::new(
        "c1",
        0.0,
        CompoundId::EEn,
        AdministrationRoute::InjectionSc,
        4.5,
    );
    een_mct_40.vehicle = Some(DepotVehicle::MctOil);
    een_mct_40.concentration_mg_ml = Some(40.0);
    assert_eq!(
        evaluate_dose_event_provenance(&een_mct_40).governing_tier,
        EvidenceTier::TierCIndirectLiterature
    );

    // Tier D: EEn aqueous microcrystal, high-strength crusting gel, and colonic lining
    let mut een_aq = DoseEvent::new(
        "d1",
        0.0,
        CompoundId::EEn,
        AdministrationRoute::InjectionIm,
        4.5,
    );
    een_aq.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    let rep_d1 = evaluate_dose_event_provenance(&een_aq);
    assert_eq!(rep_d1.governing_tier, EvidenceTier::TierDMechanisticPrior);
    assert!(rep_d1.has_mechanistic_prior);
    assert_eq!(rep_d1.uncertainty_inflation_factor, 1.45);

    let mut diy_crust_gel = DoseEvent::new(
        "d2",
        0.0,
        CompoundId::E2,
        AdministrationRoute::TransdermalGel,
        2.0,
    );
    diy_crust_gel.transdermal_base = Some(TransdermalVehicleBase::HydroalcoholicCarbomer);
    diy_crust_gel.gel_concentration_pct = Some(0.60);
    assert_eq!(
        evaluate_dose_event_provenance(&diy_crust_gel).governing_tier,
        EvidenceTier::TierDMechanisticPrior
    );

    let mut neovag_supp = DoseEvent::new(
        "d3",
        0.0,
        CompoundId::E2,
        AdministrationRoute::Vaginal,
        1.0,
    );
    neovag_supp.mucosal_lining = Some(MucosalLiningType::ColonicLining);
    assert_eq!(
        evaluate_dose_event_provenance(&neovag_supp).governing_tier,
        EvidenceTier::TierDMechanisticPrior
    );

    let reg = evaluate_regimen_provenance(&[ev_sesame, ev_mct_std, een_mct_40, een_aq]);
    assert_eq!(reg.governing_tier, EvidenceTier::TierDMechanisticPrior);
    assert!(reg.has_mechanistic_prior);
    assert_eq!(reg.tier_counts, [1, 1, 1, 1]);

    // Embedded SimulationSummary.provenance & 50/50 active-dose share verification
    let oral_e2 = DoseEvent::new("s1", 0.0, CompoundId::E2, AdministrationRoute::Oral, 2.0);
    let sim = simulate_multi_drug_pk(
        &[oral_e2, diy_crust_gel],
        &PatientProfile::standard(65.0),
        &SimulationOptions {
            start_time_hours: Some(0.0),
            end_time_hours: Some(48.0),
            ..Default::default()
        },
    );
    assert_eq!(
        sim.provenance.governing_tier,
        EvidenceTier::TierDMechanisticPrior
    );
    assert!((sim.provenance.tier_share_by_active_dose_pct[0] - 50.0).abs() < 1e-9);
    assert!((sim.provenance.tier_share_by_active_dose_pct[3] - 50.0).abs() < 1e-9);

    let oob_sim = simulate_multi_drug_pk(
        &[ev_oob_50],
        &PatientProfile::standard(65.0),
        &SimulationOptions {
            start_time_hours: Some(0.0),
            end_time_hours: Some(48.0),
            ..Default::default()
        },
    );
    assert_eq!(oob_sim.provenance.out_of_validated_bounds_count, 1);
    assert!(oob_sim
        .warnings
        .iter()
        .any(|w| w.contains("exceed validated clinical parameter bounds")));
}

#[test]
fn production_rust_sources_contain_zero_unwrap_or_expect_calls() {
    fn scan_dir(dir: &Path) {
        for entry in fs::read_dir(dir).expect("read_dir") {
            let entry = entry.expect("dir_entry");
            let path = entry.path();
            if path.is_dir() {
                scan_dir(&path);
            } else if path.extension().and_then(|s| s.to_str()) == Some("rs") {
                let raw = fs::read_to_string(&path).expect("read_to_string");
                let prod_part = raw.split("#[cfg(test)]").next().unwrap_or(&raw);
                for (lineno, line) in prod_part.lines().enumerate() {
                    let trimmed = line.trim_start();
                    if trimmed.starts_with("//") {
                        continue;
                    }
                    assert!(
                        !trimmed.contains(".unwrap()") && !trimmed.contains(".expect("),
                        "Forbidden production unwrap/expect in {}:{}: {}",
                        path.display(),
                        lineno + 1,
                        trimmed
                    );
                }
            }
        }
    }
    let src_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    scan_dir(&src_dir);
}
