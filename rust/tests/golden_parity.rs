use openhrt_pk_kernel::adapters::json::parse_json;
use openhrt_pk_kernel::{
    calibrate_personal_pk, compute_prediction_intervals, exp_div_diff1, exp_div_diff2,
    exp_div_diff3, simulate_multi_drug_pk, solve_competitive_steroid_binding,
    unit_hypoexponential_kernel, AdministrationRoute, AssayPlatform, CalibrationRouteBucket,
    CompoundId, DepotVehicle, DoseEvent, InjectionSite, LabObservation, PatientProfile,
    PredictionIntervalOptions, RectalPlacementDepth, SimulationOptions, SkinApplicationSite,
    SuppositoryBase, TransdermalVehicleBase, UncertaintyEngineMethod,
};

fn assert_rel_close(label: &str, got: f64, expected: f64, tol: f64) {
    let denom = expected.abs().max(1e-12);
    let rel = (got - expected).abs() / denom;
    assert!(
        rel < tol,
        "{label}: got={got:.15e}, expected={expected:.15e}, rel_err={rel:.3e} >= {tol:.1e}"
    );
}

#[test]
fn golden_fixture_parity_under_1e9() {
    let raw = include_str!("../../fixtures/golden_benchmarks.json");
    let json = parse_json(raw).expect("valid golden fixture json");
    let tol = 1e-9;

    let std_profile = PatientProfile::standard(70.0);

    // 1. Divided differences & hypoexponential kernel
    let b1 = json.get("b1").unwrap();
    let k = 0.07;
    let tau = 18.5;
    assert_rel_close("b1.d1", exp_div_diff1(k, k + 1e-10, tau), b1.get_f64("d1").unwrap(), tol);
    assert_rel_close("b1.d2", exp_div_diff2(k - 1e-10, k, k + 1e-10, tau), b1.get_f64("d2").unwrap(), tol);
    assert_rel_close("b1.d3", exp_div_diff3(k - 1e-10, k, k + 0.5e-10, k + 1e-10, tau), b1.get_f64("d3").unwrap(), tol);
    assert_rel_close("b1.g4", unit_hypoexponential_kernel(&[0.0216, 0.041, 0.070, 4.50], 24.0), b1.get_f64("g4").unwrap(), tol);

    // 2. Injectable esters
    let b2 = json.get("b2").unwrap();
    let mut ev1 = DoseEvent::new("ev1", 0.0, CompoundId::EV, AdministrationRoute::InjectionIm, 5.0);
    ev1.vehicle = Some(DepotVehicle::SesameOil);
    let ev_sesame = simulate_multi_drug_pk(&[ev1], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(240.0), ..Default::default() });
    assert_rel_close("b2.evSesameMid", ev_sesame.timeline[ev_sesame.timeline.len() / 2].estradiol_pg_ml, b2.get_f64("evSesameMid").unwrap(), tol);
    assert_rel_close("b2.evSesamePeak", ev_sesame.timeline.iter().map(|p| p.estradiol_pg_ml).fold(0.0, f64::max), b2.get_f64("evSesamePeak").unwrap(), tol);

    let mut ev2 = DoseEvent::new("ev2", 0.0, CompoundId::EV, AdministrationRoute::InjectionIm, 5.0);
    ev2.vehicle = Some(DepotVehicle::MctOil);
    let ev_mct = simulate_multi_drug_pk(&[ev2], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(240.0), ..Default::default() });
    assert_rel_close("b2.evMctPeak", ev_mct.timeline.iter().map(|p| p.estradiol_pg_ml).fold(0.0, f64::max), b2.get_f64("evMctPeak").unwrap(), tol);

    let mut ec2 = DoseEvent::new("ec2", 0.0, CompoundId::EC, AdministrationRoute::InjectionIm, 5.0);
    ec2.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    let ec_aq = simulate_multi_drug_pk(&[ec2], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(360.0), ..Default::default() });
    assert_rel_close("b2.ecAqPeak", ec_aq.timeline.iter().map(|p| p.estradiol_pg_ml).fold(0.0, f64::max), b2.get_f64("ecAqPeak").unwrap(), tol);

    // 3. Transdermal gel
    let b3 = json.get("b3").unwrap();
    let mut g1 = DoseEvent::new("g1", 0.0, CompoundId::E2, AdministrationRoute::TransdermalGel, 1.0);
    g1.area_cm2 = Some(150.0);
    g1.skin_site = Some(SkinApplicationSite::ScrotalGenital);
    let gel = simulate_multi_drug_pk(&[g1], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(72.0), ..Default::default() });
    assert_rel_close("b3.gelScrotalPeak", gel.timeline.iter().map(|p| p.estradiol_pg_ml).fold(0.0, f64::max), b3.get_f64("gelScrotalPeak").unwrap(), tol);

    // 4. CPA oral
    let b4 = json.get("b4").unwrap();
    let c2 = DoseEvent::new("c2", 0.0, CompoundId::CPA, AdministrationRoute::Oral, 100.0);
    let cpa = simulate_multi_drug_pk(&[c2], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(120.0), ..Default::default() });
    assert_rel_close("b4.cpa100Peak", cpa.timeline.iter().map(|p| p.cpa_ng_ml).fold(0.0, f64::max), b4.get_f64("cpa100Peak").unwrap(), tol);

    // 5. Dutasteride MM & Leuprorelin PLGA
    let b5 = json.get("b5").unwrap();
    let dut_doses: Vec<DoseEvent> = (0..90).map(|d| DoseEvent::new(format!("dut{d}"), (d * 24) as f64, CompoundId::DUT, AdministrationRoute::Oral, 0.5)).collect();
    let dut_sim = simulate_multi_drug_pk(&dut_doses, &std_profile, &SimulationOptions { start_time_hours: Some(89.0 * 24.0), end_time_hours: Some(210.0 * 24.0), ..Default::default() });
    let dut_last = dut_sim.timeline.last().unwrap();
    assert_rel_close("b5.dutLastPlasma", dut_last.dutasteride_ng_ml, b5.get_f64("dutLastPlasma").unwrap(), tol);
    assert_rel_close("b5.dutLastDhtSupp", dut_last.dht_suppression_pct, b5.get_f64("dutLastDhtSupp").unwrap(), tol);

    let mut leup_profile = std_profile.clone();
    leup_profile.endogenous_t_ng_dl = Some(450.0);
    let l1 = DoseEvent::new("l1", 0.0, CompoundId::LEUP, AdministrationRoute::InjectionIm, 7.5);
    let leup_sim = simulate_multi_drug_pk(&[l1], &leup_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(28.0 * 24.0), ..Default::default() });
    let leup_last = leup_sim.timeline.last().unwrap();
    assert_rel_close("b5.leupLastPeptide", leup_last.gnrh_peptide_ng_ml, b5.get_f64("leupLastPeptide").unwrap(), tol);
    assert_rel_close("b5.leupLastT", leup_last.testosterone_ng_dl, b5.get_f64("leupLastT").unwrap(), tol);

    // 6. SHBG binding & Fisher-gated 2-phase calibration
    let b6 = json.get("b6").unwrap();
    let bind = solve_competitive_steroid_binding(150.0, 650.0, 60.0, 43.0, 0.0);
    assert_rel_close("b6.shbgFreeE2Pct", bind.free_e2_pct, b6.get_f64("shbgFreeE2Pct").unwrap(), tol);

    let ev_sched: Vec<DoseEvent> = (0..6)
        .map(|w| {
            let mut e = DoseEvent::new(format!("w{w}"), (w * 168) as f64, CompoundId::EV, AdministrationRoute::InjectionIm, 5.0);
            e.vehicle = Some(DepotVehicle::SesameOil);
            e
        })
        .collect();
    let fast_sched: Vec<DoseEvent> = ev_sched
        .iter()
        .cloned()
        .map(|mut e| {
            e.vehicle = Some(DepotVehicle::MctOil);
            e.injection_site = Some(InjectionSite::Deltoid);
            e
        })
        .collect();
    let fast_truth = simulate_multi_drug_pk(&fast_sched, &std_profile, &SimulationOptions { start_time_hours: Some(5.0 * 168.0), end_time_hours: Some(6.0 * 168.0), ..Default::default() });
    let day2 = fast_truth.timeline.iter().find(|p| (p.time_hours - (5.0 * 168.0 + 42.0)).abs() < 1.0).unwrap();
    let trough = fast_truth.timeline.last().unwrap();
    let cal = calibrate_personal_pk(
        &ev_sched,
        &[
            LabObservation { id: "lab_peak".into(), time_hours: day2.time_hours, measured_value: day2.estradiol_pg_ml, assay: AssayPlatform::LcMsMs, draw_time_uncertainty_hours: None, biotin_within_48h: None },
            LabObservation { id: "lab_trough2".into(), time_hours: 6.0 * 168.0 - 0.5, measured_value: trough.estradiol_pg_ml, assay: AssayPlatform::LcMsMs, draw_time_uncertainty_hours: None, biotin_within_48h: None },
        ],
        &std_profile,
    );
    let est = cal.get(CalibrationRouteBucket::E2InjectionOil);
    assert_rel_close("b6.calAmpScale", est.amplitude_scale, b6.get_f64("calAmpScale").unwrap(), tol);
    assert_rel_close("b6.calK1Scale", est.absorption_rate_scale, b6.get_f64("calK1Scale").unwrap(), tol);
    assert_rel_close("b6.calLogPenalty", cal.log_marginal_penalty, b6.get_f64("calLogPenalty").unwrap(), tol);

    // 7. UT & Halton QMC Prediction Intervals
    let b7 = json.get("b7").unwrap();
    let mut pt1 = DoseEvent::new("pt1", 0.0, CompoundId::E2, AdministrationRoute::TransdermalPatch, 1.5);
    pt1.patch_release_ug_per_day = Some(100.0);
    let pi_ut = compute_prediction_intervals(&[pt1.clone()], &std_profile, &PredictionIntervalOptions { start_time_hours: Some(48.0), end_time_hours: Some(96.0), method: UncertaintyEngineMethod::UnscentedUt, ..Default::default() });
    let ut_mid = &pi_ut.points[pi_ut.points.len() / 2];
    assert_rel_close("b7.utMidP50", ut_mid.p50_pg_ml, b7.get_f64("utMidP50").unwrap(), tol);
    assert_rel_close("b7.utMidP95", ut_mid.p95_pg_ml, b7.get_f64("utMidP95").unwrap(), tol);

    let pi_qmc = compute_prediction_intervals(&[pt1], &std_profile, &PredictionIntervalOptions { start_time_hours: Some(48.0), end_time_hours: Some(96.0), method: UncertaintyEngineMethod::QuasiMonteCarlo, qmc_sample_count: Some(128), ..Default::default() });
    let qmc_mid = &pi_qmc.points[pi_qmc.points.len() / 2];
    assert_rel_close("b7.qmcMidP05", qmc_mid.p05_pg_ml, b7.get_f64("qmcMidP05").unwrap(), tol);
    assert_rel_close("b7.qmcMidP50", qmc_mid.p50_pg_ml, b7.get_f64("qmcMidP50").unwrap(), tol);
    assert_rel_close("b7.qmcMidP95", qmc_mid.p95_pg_ml, b7.get_f64("qmcMidP95").unwrap(), tol);

    // 8. v1.1.0 compounded formulations golden parity (< 1e-9)
    let b8 = json.get("b8").unwrap();
    let peak_e2 = |tl: &[openhrt_pk_kernel::TimePointState]| -> f64 {
        tl.iter().map(|p| p.estradiol_pg_ml).fold(0.0, f64::max)
    };
    let peak_e1 = |tl: &[openhrt_pk_kernel::TimePointState]| -> f64 {
        tl.iter().map(|p| p.estrone_pg_ml).fold(0.0, f64::max)
    };
    let peak_p4 = |tl: &[openhrt_pk_kernel::TimePointState]| -> f64 {
        tl.iter().map(|p| p.progesterone_ng_ml).fold(0.0, f64::max)
    };

    let mut ebm = DoseEvent::new("ebm", 0.0, CompoundId::EB, AdministrationRoute::InjectionIm, 5.0);
    ebm.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    let eb_micro = simulate_multi_drug_pk(&[ebm], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(240.0), ..Default::default() });
    assert_rel_close("b8.ebMicroPeak", peak_e2(&eb_micro.timeline), b8.get_f64("ebMicroPeak").unwrap(), tol);

    let mut enf = DoseEvent::new("enf", 0.0, CompoundId::EEn, AdministrationRoute::InjectionIm, 5.0);
    enf.vehicle = Some(DepotVehicle::AqueousMicrocrystal);
    enf.crystal_particle_um = Some(15.0);
    let een_fine = simulate_multi_drug_pk(&[enf], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(240.0), ..Default::default() });
    assert_rel_close("b8.eenFine15Peak", peak_e2(&een_fine.timeline), b8.get_f64("eenFine15Peak").unwrap(), tol);

    let mut enm = DoseEvent::new("enm", 0.0, CompoundId::EEn, AdministrationRoute::InjectionIm, 5.0);
    enm.vehicle = Some(DepotVehicle::AqueousMicellarEmulsion);
    let een_mic = simulate_multi_drug_pk(&[enm], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(168.0), ..Default::default() });
    assert_rel_close("b8.eenMicellarPeak", peak_e2(&een_mic.timeline), b8.get_f64("eenMicellarPeak").unwrap(), tol);

    let mut encd = DoseEvent::new("encd", 0.0, CompoundId::EEn, AdministrationRoute::InjectionIm, 5.0);
    encd.vehicle = Some(DepotVehicle::AqueousCyclodextrin);
    let een_cd = simulate_multi_drug_pk(&[encd], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(72.0), ..Default::default() });
    assert_rel_close("b8.eenCdPeak", peak_e2(&een_cd.timeline), b8.get_f64("eenCdPeak").unwrap(), tol);

    let mut eveo = DoseEvent::new("eveo", 0.0, CompoundId::EV, AdministrationRoute::InjectionIm, 5.0);
    eveo.vehicle = Some(DepotVehicle::EthylOleate);
    eveo.concentration_mg_ml = Some(50.0);
    eveo.benzyl_benzoate_fraction = Some(0.30);
    let ev_eo = simulate_multi_drug_pk(&[eveo], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(168.0), ..Default::default() });
    assert_rel_close("b8.evEo50Peak", peak_e2(&ev_eo.timeline), b8.get_f64("evEo50Peak").unwrap(), tol);

    let mut gc = DoseEvent::new("gc", 0.0, CompoundId::E2, AdministrationRoute::TransdermalGel, 2.0);
    gc.area_cm2 = Some(120.0);
    gc.transdermal_base = Some(TransdermalVehicleBase::HydroalcoholicCarbomer);
    gc.gel_concentration_pct = Some(0.60);
    let gel_crust = simulate_multi_drug_pk(&[gc], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(72.0), ..Default::default() });
    assert_rel_close("b8.gelCrust06Peak", peak_e2(&gel_crust.timeline), b8.get_f64("gelCrust06Peak").unwrap(), tol);

    let mut gi = DoseEvent::new("gi", 0.0, CompoundId::E2, AdministrationRoute::TransdermalGel, 2.0);
    gi.area_cm2 = Some(120.0);
    gi.transdermal_base = Some(TransdermalVehicleBase::IpmEnhancedGel);
    gi.gel_concentration_pct = Some(0.60);
    let gel_ipm = simulate_multi_drug_pk(&[gi], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(72.0), ..Default::default() });
    assert_rel_close("b8.gelIpm06Peak", peak_e2(&gel_ipm.timeline), b8.get_f64("gelIpm06Peak").unwrap(), tol);

    let mut rw = DoseEvent::new("rw", 0.0, CompoundId::E2, AdministrationRoute::Rectal, 1.0);
    rw.suppository_base = Some(SuppositoryBase::HardFatWitepsol);
    rw.rectal_depth = Some(RectalPlacementDepth::LowerMiddle);
    let rect_wit = simulate_multi_drug_pk(&[rw], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(36.0), ..Default::default() });
    assert_rel_close("b8.rectE2WitPeak", peak_e2(&rect_wit.timeline), b8.get_f64("rectE2WitPeak").unwrap(), tol);
    assert_rel_close("b8.rectE1WitPeak", peak_e1(&rect_wit.timeline), b8.get_f64("rectE1WitPeak").unwrap(), tol);

    let mut vp200 = DoseEvent::new("vp200", 0.0, CompoundId::P4, AdministrationRoute::Vaginal, 200.0);
    vp200.suppository_base = Some(SuppositoryBase::CocoaButter);
    let vag_p4 = simulate_multi_drug_pk(&[vp200], &std_profile, &SimulationOptions { start_time_hours: Some(0.0), end_time_hours: Some(48.0), ..Default::default() });
    assert_rel_close("b8.vagP4Cocoa200Peak", peak_p4(&vag_p4.timeline), b8.get_f64("vagP4Cocoa200Peak").unwrap(), tol);
}
