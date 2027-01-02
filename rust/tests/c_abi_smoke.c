#include <assert.h>
#include <math.h>
#include <stdio.h>
#include "../../include/openhrt_pk.h"

int main(void) {
    OpenHrtPatientProfileC profile = {
        .body_weight_kg = 70.0,
        .age_years = 26.0,
        .albumin_g_l = 43.0,
        .baseline_shbg_nmol_l = 45.0,
        .endogenous_e2_pg_ml = 0.0,
        .endogenous_t_ng_dl = 0.0,
        .hepatic_impairment = 0,
    };

    /* Scalar & binding checks */
    MultiLigandBindingResult bind = openhrt_solve_steroid_binding(150.0, 20.0, 45.0, 43.0, 0.0);
    assert(bind.free_e2_pg_ml > 0.0 && bind.free_e2_pct > 0.0 && bind.free_e2_pct < 10.0);

    MultiLigandBindingResult bad_bind = openhrt_solve_steroid_binding(NAN, 20.0, 45.0, 43.0, 0.0);
    assert(bad_bind.free_e2_pg_ml == 0.0 && bad_bind.free_t_ng_dl == 0.0);

    double cpa = openhrt_eval_cpa_oral_ng_ml(100.0, 2.8, 70.0);
    assert(cpa > 150.0 && cpa < 350.0);
    assert(openhrt_eval_cpa_oral_ng_ml(-10.0, 2.8, 70.0) == 0.0);

    BicalutamideEnantiomers bica = openhrt_eval_bicalutamide_ng_ml(50.0, 24.0, 70.0, 0);
    assert(bica.active_r_ng_ml > bica.inactive_s_ng_ml);

    /* Null pointer safety */
    OpenHrtSimBufferC bad_sim = openhrt_simulate_multi_drug_pk(NULL, 1, profile, 0.0, 24.0, 100);
    assert(bad_sim.status == OPENHRT_ERR_INVALID_INPUT);
    assert(bad_sim.ptr == NULL);

    OpenHrtCalibrationResultC bad_cal = openhrt_calibrate_personal_pk(NULL, 1, NULL, 0, profile);
    assert(bad_cal.status == OPENHRT_ERR_INVALID_INPUT);

    /* Valid simulation + free round-trip */
    OpenHrtDoseEventC ev = {
        .id_num = 1,
        .time_hours = 0.0,
        .compound = 2, /* EV */
        .route = 0,    /* injection_im */
        .dose_mg = 5.0,
        .vehicle = 6,  /* sesame_oil */
        .injection_site = 0,
        .injection_volume_ml = 0.0,
        .benzyl_alcohol_fraction = -1.0,
        .benzyl_benzoate_fraction = -1.0,
        .with_food = -1,
        .sublingual_hold_minutes = 0.0,
        .saliva_flow = 0,
        .skin_site = 0,
        .area_cm2 = 0.0,
        .wash_after_hours = -1.0,
        .co_application = 0,
        .patch_release_ug_per_day = 0.0,
        .patch_id_num = 0,
        .concentration_mg_ml = 0.0,
        .crystal_particle_um = 0.0,
        .gel_concentration_pct = 0.0,
        .retention_hours = 0.0,
        .transdermal_base = 0,
        .suppository_base = 0,
        .rectal_depth = 0,
        .mucosal_lining = 0,
    };

    OpenHrtSimBufferC sim = openhrt_simulate_multi_drug_pk(&ev, 1, profile, 0.0, 240.0, 600);
    assert(sim.status == OPENHRT_OK);
    assert(sim.len > 0 && sim.ptr != NULL);
    double peak = 0.0;
    for (size_t i = 0; i < sim.len; ++i) {
        if (sim.ptr[i].estradiol_pg_ml > peak) peak = sim.ptr[i].estradiol_pg_ml;
    }
    assert(peak > 230.0 && peak < 360.0);
    openhrt_free_sim_buffer(sim);

    /* Fail-closed enum & domain rejection checks (zero silent fallback to oral E2) */
    OpenHrtDoseEventC bad_compound = ev;
    bad_compound.compound = 99;
    OpenHrtSimBufferC err_comp = openhrt_simulate_multi_drug_pk(&bad_compound, 1, profile, 0.0, 24.0, 100);
    assert(err_comp.status == OPENHRT_ERR_INVALID_INPUT && err_comp.ptr == NULL);

    OpenHrtDoseEventC bad_route = ev;
    bad_route.route = 99;
    OpenHrtSimBufferC err_route = openhrt_simulate_multi_drug_pk(&bad_route, 1, profile, 0.0, 24.0, 100);
    assert(err_route.status == OPENHRT_ERR_INVALID_INPUT && err_route.ptr == NULL);

    OpenHrtDoseEventC bad_vehicle = ev;
    bad_vehicle.vehicle = 42;
    assert(openhrt_simulate_multi_drug_pk(&bad_vehicle, 1, profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    OpenHrtDoseEventC bad_food = ev;
    bad_food.with_food = 7;
    assert(openhrt_simulate_multi_drug_pk(&bad_food, 1, profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    OpenHrtDoseEventC bad_dose = ev;
    bad_dose.dose_mg = -2.5;
    assert(openhrt_simulate_multi_drug_pk(&bad_dose, 1, profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    OpenHrtDoseEventC bad_nan = ev;
    bad_nan.time_hours = NAN;
    assert(openhrt_simulate_multi_drug_pk(&bad_nan, 1, profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    OpenHrtDoseEventC bad_cosolvent = ev;
    bad_cosolvent.benzyl_alcohol_fraction = 0.55;
    bad_cosolvent.benzyl_benzoate_fraction = 0.55;
    assert(openhrt_simulate_multi_drug_pk(&bad_cosolvent, 1, profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    OpenHrtPatientProfileC bad_profile = profile;
    bad_profile.hepatic_impairment = 9;
    assert(openhrt_simulate_multi_drug_pk(&ev, 1, bad_profile, 0.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    assert(openhrt_simulate_multi_drug_pk(&ev, 1, profile, 48.0, 24.0, 100).status == OPENHRT_ERR_INVALID_INPUT);

    /* Prediction intervals + free round-trip + invalid method check */
    OpenHrtQuantileBufferC pi = openhrt_compute_prediction_intervals(&ev, 1, profile, 0.0, 168.0, 0, 64);
    assert(pi.status == OPENHRT_OK);
    assert(pi.len > 0 && pi.ptr != NULL);
    assert(pi.ptr[pi.len / 2].p05_pg_ml <= pi.ptr[pi.len / 2].p50_pg_ml);
    assert(pi.ptr[pi.len / 2].p50_pg_ml <= pi.ptr[pi.len / 2].p95_pg_ml);
    openhrt_free_quantile_buffer(pi);

    OpenHrtQuantileBufferC bad_pi_method = openhrt_compute_prediction_intervals(&ev, 1, profile, 0.0, 168.0, 5, 64);
    assert(bad_pi_method.status == OPENHRT_ERR_INVALID_INPUT && bad_pi_method.ptr == NULL);

    /* Calibration check + invalid assay/biotin check */
    OpenHrtLabObservationC lab = {
        .id_num = 1,
        .time_hours = 167.5,
        .measured_value = 95.0,
        .assay = 0, /* lc_ms_ms */
        .draw_time_uncertainty_hours = 0.35,
        .biotin_within_48h = 0,
    };
    OpenHrtCalibrationResultC cal = openhrt_calibrate_personal_pk(&ev, 1, &lab, 1, profile);
    assert(cal.status == OPENHRT_OK);
    assert(cal.estimates[0].amplitude_scale > 0.2 && cal.estimates[0].amplitude_scale < 5.0);

    OpenHrtLabObservationC bad_lab = lab;
    bad_lab.assay = 99;
    assert(openhrt_calibrate_personal_pk(&ev, 1, &bad_lab, 1, profile).status == OPENHRT_ERR_INVALID_INPUT);

    printf("[PASS] C-ABI smoke & fail-closed validation passed (EV peak=%.1f pg/mL, sim_len=%zu, pi_len=%zu)\n", peak, sim.len, pi.len);
    return 0;
}
