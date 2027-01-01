use openhrt_pk_kernel::{
    calibrate_personal_pk, compute_prediction_intervals, simulate_multi_drug_pk,
    smooth_weight_floor_kg, unit_hypoexponential_kernel, AdministrationRoute, AssayPlatform,
    CalibrationRouteBucket, CompoundId, DepotVehicle, DoseEvent, LabObservation, PatientProfile,
    PredictionIntervalOptions, SimulationOptions, UncertaintyEngineMethod,
};

struct XorShift64(u64);
impl XorShift64 {
    fn next_f64(&mut self) -> f64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        ((x >> 11) as f64) / ((1u64 << 53) as f64)
    }
}

#[test]
fn property_confluent_and_extreme_rates() {
    for &k in &[1e-5, 1e-3, 0.05, 0.5, 5.0, 50.0] {
        for &tau in &[1e-4, 0.1, 2.0, 24.0, 200.0, 5000.0] {
            for &eps in &[0.0, 1e-13, 1e-10, 1e-7] {
                let val = unit_hypoexponential_kernel(&[k, k + eps, k + 2.0 * eps, k + 3.0 * eps], tau);
                assert!(val.is_finite() && val >= 0.0);
            }
        }
    }
}

#[test]
fn property_smooth_weight_floor_c1_continuity() {
    let mut prev = smooth_weight_floor_kg(30.0);
    assert_eq!(prev, 45.0);
    let mut w = 30.25;
    while w <= 180.0 {
        let cur = smooth_weight_floor_kg(w);
        assert!(cur >= prev - 1e-12);
        if w <= 45.0 {
            assert_eq!(cur, 45.0);
        }
        if w >= 48.0 {
            assert_eq!(cur, w);
        }
        prev = cur;
        w += 0.25;
    }
    let h = 1e-5;
    assert!(((smooth_weight_floor_kg(45.0 + h) - smooth_weight_floor_kg(45.0 - h)) / (2.0 * h)).abs() < 1e-4);
    assert!((((smooth_weight_floor_kg(48.0 + h) - smooth_weight_floor_kg(48.0 - h)) / (2.0 * h)) - 1.0).abs() < 1e-4);
}

#[test]
fn property_student_t_outlier_bounded_influence() {
    let profile = PatientProfile::standard(70.0);
    let events: Vec<DoseEvent> = (0..6)
        .map(|w| {
            let mut e = DoseEvent::new(format!("ev{w}"), (w * 168) as f64, CompoundId::EV, AdministrationRoute::InjectionIm, 5.0);
            e.vehicle = Some(DepotVehicle::SesameOil);
            e
        })
        .collect();
    let sim = simulate_multi_drug_pk(&events, &profile, &SimulationOptions { start_time_hours: Some(5.0 * 168.0), end_time_hours: Some(6.0 * 168.0), ..Default::default() });
    let base_pt = sim.timeline.last().unwrap();
    let mk_lab = |id: &str, t: f64, v: f64| LabObservation {
        id: id.into(),
        time_hours: t,
        measured_value: v,
        assay: AssayPlatform::LcMsMs,
        draw_time_uncertainty_hours: None,
        biotin_within_48h: None,
    };
    let mut labs50 = vec![
        mk_lab("l1", base_pt.time_hours - 168.0, base_pt.estradiol_pg_ml),
        mk_lab("l2", base_pt.time_hours - 336.0, base_pt.estradiol_pg_ml),
        mk_lab("l3", base_pt.time_hours, base_pt.estradiol_pg_ml),
    ];
    let mut labs500 = labs50.clone();
    labs50.push(mk_lab("out", base_pt.time_hours - 504.0, base_pt.estradiol_pg_ml * 50.0));
    labs500.push(mk_lab("out", base_pt.time_hours - 504.0, base_pt.estradiol_pg_ml * 500.0));

    let a50 = calibrate_personal_pk(&events, &labs50, &profile).get(CalibrationRouteBucket::E2InjectionOil).amplitude_scale;
    let a500 = calibrate_personal_pk(&events, &labs500, &profile).get(CalibrationRouteBucket::E2InjectionOil).amplitude_scale;
    assert!(a50 < 2.0 && a500 < 2.0);
    assert!((a500 - a50).abs() < 0.25);
}

#[test]
fn property_monotonic_quantiles_fuzzed_schedules() {
    let mut rng = XorShift64(0x9e37_79b9_7f4a_7c15);
    let profile = PatientProfile::standard(65.0);
    let templates = [
        (CompoundId::EV, AdministrationRoute::InjectionIm, 4.0, None, None),
        (CompoundId::E2, AdministrationRoute::Oral, 2.0, None, None),
        (CompoundId::E2, AdministrationRoute::Sublingual, 1.0, None, None),
        (CompoundId::E2, AdministrationRoute::TransdermalGel, 1.5, Some(250.0), None),
        (CompoundId::E2, AdministrationRoute::TransdermalPatch, 1.5, None, Some(100.0)),
        (CompoundId::CPA, AdministrationRoute::Oral, 12.5, None, None),
        (CompoundId::P4, AdministrationRoute::Rectal, 100.0, None, None),
    ];
    for s in 0..20 {
        let mut events = Vec::new();
        for k in 0..4 {
            let idx = (rng.next_f64() * (templates.len() as f64)) as usize % templates.len();
            let (c, r, d, area, patch_rate) = templates[idx];
            let t = (rng.next_f64() * 120.0).floor();
            let mut ev = DoseEvent::new(format!("fz_{s}_{k}"), t, c, r, d);
            ev.area_cm2 = area;
            ev.patch_release_ug_per_day = patch_rate;
            events.push(ev);
        }
        let method = if s % 2 == 0 {
            UncertaintyEngineMethod::UnscentedUt
        } else {
            UncertaintyEngineMethod::QuasiMonteCarlo
        };
        let pi = compute_prediction_intervals(
            &events,
            &profile,
            &PredictionIntervalOptions {
                start_time_hours: Some(24.0),
                end_time_hours: Some(168.0),
                method,
                qmc_sample_count: Some(64),
                ..Default::default()
            },
        );
        for pt in &pi.points {
            assert!(pt.p05_pg_ml <= pt.p25_pg_ml + 1e-12);
            assert!(pt.p25_pg_ml <= pt.p50_pg_ml + 1e-12);
            assert!(pt.p50_pg_ml <= pt.p75_pg_ml + 1e-12);
            assert!(pt.p75_pg_ml <= pt.p95_pg_ml + 1e-12);
            assert!((0.0..=1.0).contains(&pt.prob_in_target_window));
            assert!((0.0..=1.0).contains(&pt.prob_supraphysiologic));
        }
    }
}
