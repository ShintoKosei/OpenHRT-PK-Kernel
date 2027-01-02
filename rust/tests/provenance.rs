use openhrt_pk_kernel::{
    evaluate_dose_event_provenance, evaluate_regimen_provenance, AdministrationRoute, CompoundId,
    DepotVehicle, DoseEvent, EvidenceTier, MucosalLiningType, TransdermalVehicleBase,
    PARAMETER_PROVENANCE_REGISTRY,
};

#[test]
fn provenance_registry_tiers_match_biopharmaceutic_evidence_hierarchy() {
    assert!(PARAMETER_PROVENANCE_REGISTRY.len() >= 25);

    // Tier A: Standard 5 mg EV in sesame oil (20 mg/mL)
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
    assert_eq!(rep_a.uncertainty_inflation_factor, 1.00);

    // Tier A: Cyclofem 5 mg EC aqueous microcrystalline suspension (Sierra-Ramirez 2011)
    let mut ec_aq = DoseEvent::new(
        "a2",
        0.0,
        CompoundId::EC,
        AdministrationRoute::InjectionIm,
        5.0,
    );
    ec_aq.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    assert_eq!(
        evaluate_dose_event_provenance(&ec_aq).governing_tier,
        EvidenceTier::TierAHumanPk
    );

    // Tier B: EV in MCT oil at standard 20 mg/mL (porcine depot disappearance scaling)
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

    // Tier C: Compounded 40 mg/mL MCT micro-volume (Minto 1997 V^-0.22 extrapolation)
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

    // Tier D: EEn aqueous microcrystal (zero human trials), high-strength crusting gel, and colonic lining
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
}
