#ifndef OPENHRT_PK_H
#define OPENHRT_PK_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define OPENHRT_OK                 0
#define OPENHRT_ERR_INVALID_INPUT  (-1)
#define OPENHRT_ERR_PANIC          (-2)
#define OPENHRT_ROUTE_BUCKET_COUNT 8

typedef struct {
    double free_e2_pg_ml;
    double free_e2_pct;
    double non_shbg_e2_fraction;
    double free_t_ng_dl;
    double free_t_pct;
} MultiLigandBindingResult;

typedef struct {
    double active_r_ng_ml;
    double inactive_s_ng_ml;
} BicalutamideEnantiomers;

typedef struct {
    double p05;
    double p25;
    double p50;
    double p75;
    double p95;
    double mean;
    double geometric_cv_pct;
} LogNormalQuantileBand;

/*
 * Fail-closed validation rules:
 * - body_weight_kg: finite in (0.0, 500.0]
 * - age_years, albumin_g_l, baseline_shbg_nmol_l: finite >= 0.0 (0.0 = unset default)
 * - endogenous_e2_pg_ml, endogenous_t_ng_dl: finite >= 0.0
 * - hepatic_impairment: 0 = none, 1 = mild_moderate, 2 = severe (others -> OPENHRT_ERR_INVALID_INPUT)
 */
typedef struct {
    double body_weight_kg;
    double age_years;
    double albumin_g_l;
    double baseline_shbg_nmol_l;
    double endogenous_e2_pg_ml;
    double endogenous_t_ng_dl;
    uint8_t hepatic_impairment; /* 0..=2 */
} OpenHrtPatientProfileC;

/*
 * Fail-closed 168-byte dose event record (align = 8):
 * - compound: 0..=17 (no silent fallback; >= 18 returns OPENHRT_ERR_INVALID_INPUT)
 * - route: 0..=11 (no silent fallback; >= 12 returns OPENHRT_ERR_INVALID_INPUT)
 * - vehicle: 0 (unset) or 1..=11
 * - injection_site: 0 (unset) or 1..=4
 * - benzyl_alcohol_fraction, benzyl_benzoate_fraction: -1.0 (unset) or [0.0, 1.0], sum <= 1.0
 * - with_food: -1 (unset), 0 (false), 1 (true)
 * - saliva_flow: 0 (normal), 1 (low), 2 (high)
 * - skin_site: 0 (unset) or 1..=5
 * - wash_after_hours: -1.0 (unset) or >= 0.0
 * - co_application: 0 (unset) or 1..=2
 * - transdermal_base: 0 (unset) or 1..=7
 * - suppository_base: 0 (unset) or 1..=5
 * - rectal_depth: 0 (unset) or 1..=2
 * - mucosal_lining: 0 (unset) or 1..=3
 */
typedef struct {
    uint64_t id_num;
    double time_hours;
    uint8_t compound;
    uint8_t route;
    double dose_mg;
    uint8_t vehicle;
    uint8_t injection_site;
    double injection_volume_ml;
    double benzyl_alcohol_fraction;
    double benzyl_benzoate_fraction;
    int8_t with_food; /* -1 = unset, 0 = false, 1 = true */
    double sublingual_hold_minutes;
    uint8_t saliva_flow;
    uint8_t skin_site;
    double area_cm2;
    double wash_after_hours;
    uint8_t co_application;
    double patch_release_ug_per_day;
    uint64_t patch_id_num;
    /* v1.1+ compounded formulation extensions (0 = unset/default) */
    double concentration_mg_ml;
    double crystal_particle_um;
    double gel_concentration_pct;
    double retention_hours;
    uint8_t transdermal_base;
    uint8_t suppository_base;
    uint8_t rectal_depth;
    uint8_t mucosal_lining;
} OpenHrtDoseEventC;

typedef struct {
    uint64_t id_num;
    double time_hours;
    double measured_value;
    uint8_t assay; /* 0..=4 */
    double draw_time_uncertainty_hours;
    uint8_t biotin_within_48h; /* 0 = false, 1 = true */
} OpenHrtLabObservationC;

typedef struct {
    double time_hours;
    double estradiol_pg_ml;
    double free_estradiol_pg_ml;
    double free_estradiol_pct;
    double estrone_pg_ml;
    double testosterone_ng_dl;
    double free_testosterone_ng_dl;
    double dht_suppression_pct;
    double shbg_nmol_l;
    double cpa_ng_ml;
    double bicalutamide_active_r_ng_ml;
    double bicalutamide_inactive_s_ng_ml;
    double spiro_parent_ng_ml;
    double spiro_7alpha_tms_ng_ml;
    double spiro_canrenone_ng_ml;
    double spiro_active_eq_ng_ml;
    double progesterone_ng_ml;
    double allopregnanolone_index;
    double finasteride_ng_ml;
    double dutasteride_ng_ml;
    double gnrh_peptide_ng_ml;
    double gnrh_hpg_factor;
} OpenHrtTimePointStateC;

typedef struct {
    uint8_t bucket;
    double amplitude_scale;
    double absorption_rate_scale;
    double log_amplitude_sd;
    uint8_t phase_identifiable;
    uint32_t effective_lab_count;
    double peak_mult_lo;
    double peak_mult_hi;
} OpenHrtRouteCalibrationC;

typedef struct {
    int32_t status;
    uint32_t warning_count;
    double log_marginal_penalty;
    OpenHrtRouteCalibrationC estimates[OPENHRT_ROUTE_BUCKET_COUNT];
} OpenHrtCalibrationResultC;

typedef struct {
    double time_hours;
    double p05_pg_ml;
    double p25_pg_ml;
    double p50_pg_ml;
    double p75_pg_ml;
    double p95_pg_ml;
    double mean_pg_ml;
    double geometric_cv_pct;
    double prob_in_target_window;
    double prob_supraphysiologic;
} OpenHrtQuantilePointC;

typedef struct {
    int32_t status;
    uint8_t cpa_risk_tier;
    OpenHrtTimePointStateC *ptr;
    size_t len;
    size_t cap;
    double cumulative_cpa_grams;
} OpenHrtSimBufferC;

typedef struct {
    int32_t status;
    uint8_t is_posterior_calibrated;
    uint32_t sample_count;
    OpenHrtQuantilePointC *ptr;
    size_t len;
    size_t cap;
} OpenHrtQuantileBufferC;

MultiLigandBindingResult openhrt_solve_steroid_binding(
    double total_e2_pg_ml,
    double total_t_ng_dl,
    double shbg_nmol_l,
    double albumin_g_l,
    double dht_suppression_pct);

double openhrt_eval_cpa_oral_ng_ml(
    double dose_mg,
    double tau_hours,
    double body_weight_kg);

BicalutamideEnantiomers openhrt_eval_bicalutamide_ng_ml(
    double racemic_dose_mg,
    double tau_hours,
    double body_weight_kg,
    uint8_t severe_hepatic_impairment); /* 0 = normal, non-zero = severe */

double openhrt_hypoexp4_conc(
    double active_dose_mg,
    double bioavailability,
    double clearance_l_per_h,
    double k1,
    double k2,
    double k3,
    double k4,
    double tau_hours,
    double unit_scale);

double openhrt_halton_sequence(uint32_t index_one_based, uint32_t base);
double openhrt_inv_standard_normal_cdf(double p_input);
LogNormalQuantileBand openhrt_lognormal_band_from_moments(double mu_log, double var_log);

OpenHrtSimBufferC openhrt_simulate_multi_drug_pk(
    const OpenHrtDoseEventC *events_ptr,
    size_t events_len,
    OpenHrtPatientProfileC profile,
    double start_time_hours,
    double end_time_hours,
    uint32_t max_grid_steps);
void openhrt_free_sim_buffer(OpenHrtSimBufferC buf);

OpenHrtCalibrationResultC openhrt_calibrate_personal_pk(
    const OpenHrtDoseEventC *events_ptr,
    size_t events_len,
    const OpenHrtLabObservationC *labs_ptr,
    size_t labs_len,
    OpenHrtPatientProfileC profile);

OpenHrtQuantileBufferC openhrt_compute_prediction_intervals(
    const OpenHrtDoseEventC *events_ptr,
    size_t events_len,
    OpenHrtPatientProfileC profile,
    double start_time_hours,
    double end_time_hours,
    uint8_t method, /* 0 = unscented_ut, 1 = quasi_monte_carlo (others -> OPENHRT_ERR_INVALID_INPUT) */
    uint32_t qmc_sample_count);
void openhrt_free_quantile_buffer(OpenHrtQuantileBufferC buf);

#ifdef __cplusplus
}
#endif

#endif /* OPENHRT_PK_H */
