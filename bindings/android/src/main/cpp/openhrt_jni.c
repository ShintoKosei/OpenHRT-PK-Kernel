/*
 * OpenHRT-PK-Kernel v1.2.0 — Zero-Reflection C99 JNI Bridge for Android
 *
 * Crosses JNI via flat binary wire buffers (168B OpenHrtDoseEventC, 48B OpenHrtLabObservationC)
 * and contiguous jdoubleArray bulk transfers (SetDoubleArrayRegion) so 120fps Compose/Miuix
 * charts incur zero per-point JNI object allocation or reflection overhead.
 *
 * SPDX-License-Identifier: MIT OR Apache-2.0
 */

#include <jni.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "openhrt_pk.h"

#define WIRE_DOSE_EVENT_STRIDE 168u
#define WIRE_LAB_OBS_STRIDE    48u
#define SIM_HEADER_DOUBLES     3
#define SIM_POINT_DOUBLES      22
#define PI_HEADER_DOUBLES      3
#define PI_POINT_DOUBLES       10
#define CAL_HEADER_DOUBLES     3
#define CAL_BUCKET_DOUBLES     8

/* Compile-time layout assertions guaranteeing contiguous double-array bulk copy safety */
typedef char assert_timepoint_is_22_doubles[
    (sizeof(OpenHrtTimePointStateC) == (size_t)(SIM_POINT_DOUBLES * sizeof(double))) ? 1 : -1
];
typedef char assert_quantile_is_10_doubles[
    (sizeof(OpenHrtQuantilePointC) == (size_t)(PI_POINT_DOUBLES * sizeof(double))) ? 1 : -1
];
typedef char assert_bucket_count_is_8[
    (OPENHRT_ROUTE_BUCKET_COUNT == 8) ? 1 : -1
];

#if UINTPTR_MAX == 0xffffffffffffffffULL
typedef char assert_64bit_dose_event_168b[
    (sizeof(OpenHrtDoseEventC) == WIRE_DOSE_EVENT_STRIDE) ? 1 : -1
];
typedef char assert_64bit_lab_obs_48b[
    (sizeof(OpenHrtLabObservationC) == WIRE_LAB_OBS_STRIDE) ? 1 : -1
];
#endif

static uint64_t read_u64_le(const uint8_t *p) {
    uint64_t v = 0;
    memcpy(&v, p, sizeof(uint64_t));
    return v;
}

static double read_f64_le(const uint8_t *p) {
    double v = 0.0;
    memcpy(&v, p, sizeof(double));
    return v;
}

static uint8_t clamp_jint_to_u8_fail_closed(jint v) {
    if (v < 0 || v > 255) {
        return 255u;
    }
    return (uint8_t)v;
}

/*
 * Unpacks a 168-byte little-endian wire record into OpenHrtDoseEventC.
 * Using explicit canonical offsets guarantees identical behavior across 64-bit (arm64-v8a, x86_64)
 * and 32-bit (armeabi-v7a, x86) ABIs without unaligned pointer casts.
 */
static void unpack_dose_event_wire(const uint8_t *src, OpenHrtDoseEventC *dst) {
    memset(dst, 0, sizeof(*dst));
    dst->id_num                   = read_u64_le(src + 0);
    dst->time_hours               = read_f64_le(src + 8);
    dst->compound                 = src[16];
    dst->route                    = src[17];
    dst->dose_mg                  = read_f64_le(src + 24);
    dst->vehicle                  = src[32];
    dst->injection_site           = src[33];
    dst->injection_volume_ml      = read_f64_le(src + 40);
    dst->benzyl_alcohol_fraction  = read_f64_le(src + 48);
    dst->benzyl_benzoate_fraction = read_f64_le(src + 56);
    dst->with_food                = (int8_t)src[64];
    dst->sublingual_hold_minutes  = read_f64_le(src + 72);
    dst->saliva_flow              = src[80];
    dst->skin_site                = src[81];
    dst->area_cm2                 = read_f64_le(src + 88);
    dst->wash_after_hours         = read_f64_le(src + 96);
    dst->co_application           = src[104];
    dst->patch_release_ug_per_day = read_f64_le(src + 112);
    dst->patch_id_num             = read_u64_le(src + 120);
    dst->concentration_mg_ml      = read_f64_le(src + 128);
    dst->crystal_particle_um      = read_f64_le(src + 136);
    dst->gel_concentration_pct    = read_f64_le(src + 144);
    dst->retention_hours          = read_f64_le(src + 152);
    dst->transdermal_base         = src[160];
    dst->suppository_base         = src[161];
    dst->rectal_depth             = src[162];
    dst->mucosal_lining           = src[163];
}

static void unpack_lab_obs_wire(const uint8_t *src, OpenHrtLabObservationC *dst) {
    memset(dst, 0, sizeof(*dst));
    dst->id_num                      = read_u64_le(src + 0);
    dst->time_hours                  = read_f64_le(src + 8);
    dst->measured_value              = read_f64_le(src + 16);
    dst->assay                       = src[24];
    dst->draw_time_uncertainty_hours = read_f64_le(src + 32);
    dst->biotin_within_48h           = src[40];
}

static OpenHrtPatientProfileC make_profile(
    jdouble body_weight_kg,
    jdouble age_years,
    jdouble albumin_g_l,
    jdouble baseline_shbg_nmol_l,
    jdouble endogenous_e2_pg_ml,
    jdouble endogenous_t_ng_dl,
    jint hepatic_impairment
) {
    OpenHrtPatientProfileC p;
    memset(&p, 0, sizeof(p));
    p.body_weight_kg       = (double)body_weight_kg;
    p.age_years            = (double)age_years;
    p.albumin_g_l          = (double)albumin_g_l;
    p.baseline_shbg_nmol_l = (double)baseline_shbg_nmol_l;
    p.endogenous_e2_pg_ml  = (double)endogenous_e2_pg_ml;
    p.endogenous_t_ng_dl   = (double)endogenous_t_ng_dl;
    p.hepatic_impairment   = clamp_jint_to_u8_fail_closed(hepatic_impairment);
    return p;
}

static jdoubleArray make_error_double_array(JNIEnv *env, int32_t status) {
    jdoubleArray arr = (*env)->NewDoubleArray(env, 3);
    if (arr == NULL) return NULL;
    jdouble hdr[3];
    hdr[0] = (jdouble)status;
    hdr[1] = 0.0;
    hdr[2] = 0.0;
    (*env)->SetDoubleArrayRegion(env, arr, 0, 3, hdr);
    return arr;
}

static int decode_events_byte_array(
    JNIEnv *env,
    jbyteArray events_wire,
    jint events_count,
    OpenHrtDoseEventC **out_events
) {
    *out_events = NULL;
    if (events_count < 0) return OPENHRT_ERR_INVALID_INPUT;
    if (events_count == 0) return OPENHRT_OK;
    if (events_wire == NULL) return OPENHRT_ERR_INVALID_INPUT;

    jsize byte_len = (*env)->GetArrayLength(env, events_wire);
    size_t required = (size_t)events_count * WIRE_DOSE_EVENT_STRIDE;
    if ((size_t)byte_len < required) return OPENHRT_ERR_INVALID_INPUT;

    OpenHrtDoseEventC *buf = (OpenHrtDoseEventC *)malloc((size_t)events_count * sizeof(OpenHrtDoseEventC));
    if (buf == NULL) return OPENHRT_ERR_PANIC;

    jbyte *raw = (*env)->GetByteArrayElements(env, events_wire, NULL);
    if (raw == NULL) {
        free(buf);
        return OPENHRT_ERR_PANIC;
    }

    const uint8_t *u8 = (const uint8_t *)raw;
    for (jint i = 0; i < events_count; ++i) {
        unpack_dose_event_wire(u8 + ((size_t)i * WIRE_DOSE_EVENT_STRIDE), &buf[i]);
    }
    (*env)->ReleaseByteArrayElements(env, events_wire, raw, JNI_ABORT);
    *out_events = buf;
    return OPENHRT_OK;
}

static int decode_labs_byte_array(
    JNIEnv *env,
    jbyteArray labs_wire,
    jint labs_count,
    OpenHrtLabObservationC **out_labs
) {
    *out_labs = NULL;
    if (labs_count < 0) return OPENHRT_ERR_INVALID_INPUT;
    if (labs_count == 0) return OPENHRT_OK;
    if (labs_wire == NULL) return OPENHRT_ERR_INVALID_INPUT;

    jsize byte_len = (*env)->GetArrayLength(env, labs_wire);
    size_t required = (size_t)labs_count * WIRE_LAB_OBS_STRIDE;
    if ((size_t)byte_len < required) return OPENHRT_ERR_INVALID_INPUT;

    OpenHrtLabObservationC *buf = (OpenHrtLabObservationC *)malloc((size_t)labs_count * sizeof(OpenHrtLabObservationC));
    if (buf == NULL) return OPENHRT_ERR_PANIC;

    jbyte *raw = (*env)->GetByteArrayElements(env, labs_wire, NULL);
    if (raw == NULL) {
        free(buf);
        return OPENHRT_ERR_PANIC;
    }

    const uint8_t *u8 = (const uint8_t *)raw;
    for (jint i = 0; i < labs_count; ++i) {
        unpack_lab_obs_wire(u8 + ((size_t)i * WIRE_LAB_OBS_STRIDE), &buf[i]);
    }
    (*env)->ReleaseByteArrayElements(env, labs_wire, raw, JNI_ABORT);
    *out_labs = buf;
    return OPENHRT_OK;
}

JNIEXPORT jdoubleArray JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeSimulateMultiDrugPk(
    JNIEnv *env,
    jclass clazz,
    jbyteArray events_wire,
    jint events_count,
    jdouble body_weight_kg,
    jdouble age_years,
    jdouble albumin_g_l,
    jdouble baseline_shbg_nmol_l,
    jdouble endogenous_e2_pg_ml,
    jdouble endogenous_t_ng_dl,
    jint hepatic_impairment,
    jdouble start_time_hours,
    jdouble end_time_hours,
    jint max_grid_steps
) {
    (void)clazz;
    if (max_grid_steps < 0) {
        return make_error_double_array(env, OPENHRT_ERR_INVALID_INPUT);
    }
    OpenHrtDoseEventC *events = NULL;
    int rc = decode_events_byte_array(env, events_wire, events_count, &events);
    if (rc != OPENHRT_OK) {
        return make_error_double_array(env, rc);
    }

    OpenHrtPatientProfileC profile = make_profile(
        body_weight_kg, age_years, albumin_g_l, baseline_shbg_nmol_l,
        endogenous_e2_pg_ml, endogenous_t_ng_dl, hepatic_impairment
    );

    OpenHrtSimBufferC sim = openhrt_simulate_multi_drug_pk(
        events,
        (size_t)events_count,
        profile,
        (double)start_time_hours,
        (double)end_time_hours,
        (uint32_t)max_grid_steps
    );
    free(events);

    if (sim.status != OPENHRT_OK) {
        int32_t st = sim.status;
        openhrt_free_sim_buffer(sim);
        return make_error_double_array(env, st);
    }

    size_t payload_doubles = sim.len * (size_t)SIM_POINT_DOUBLES;
    jsize total_doubles = (jsize)((size_t)SIM_HEADER_DOUBLES + payload_doubles);
    jdoubleArray out = (*env)->NewDoubleArray(env, total_doubles);
    if (out == NULL) {
        openhrt_free_sim_buffer(sim);
        return NULL;
    }

    jdouble hdr[SIM_HEADER_DOUBLES];
    hdr[0] = (jdouble)sim.status;
    hdr[1] = (jdouble)sim.cpa_risk_tier;
    hdr[2] = (jdouble)sim.cumulative_cpa_grams;
    (*env)->SetDoubleArrayRegion(env, out, 0, SIM_HEADER_DOUBLES, hdr);

    if (sim.len > 0 && sim.ptr != NULL) {
        (*env)->SetDoubleArrayRegion(
            env,
            out,
            SIM_HEADER_DOUBLES,
            (jsize)payload_doubles,
            (const jdouble *)sim.ptr
        );
    }

    openhrt_free_sim_buffer(sim);
    return out;
}

JNIEXPORT jdoubleArray JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeCalibratePersonalPk(
    JNIEnv *env,
    jclass clazz,
    jbyteArray events_wire,
    jint events_count,
    jbyteArray labs_wire,
    jint labs_count,
    jdouble body_weight_kg,
    jdouble age_years,
    jdouble albumin_g_l,
    jdouble baseline_shbg_nmol_l,
    jdouble endogenous_e2_pg_ml,
    jdouble endogenous_t_ng_dl,
    jint hepatic_impairment
) {
    (void)clazz;
    OpenHrtDoseEventC *events = NULL;
    int rc_ev = decode_events_byte_array(env, events_wire, events_count, &events);
    if (rc_ev != OPENHRT_OK) {
        return make_error_double_array(env, rc_ev);
    }

    OpenHrtLabObservationC *labs = NULL;
    int rc_lab = decode_labs_byte_array(env, labs_wire, labs_count, &labs);
    if (rc_lab != OPENHRT_OK) {
        free(events);
        return make_error_double_array(env, rc_lab);
    }

    OpenHrtPatientProfileC profile = make_profile(
        body_weight_kg, age_years, albumin_g_l, baseline_shbg_nmol_l,
        endogenous_e2_pg_ml, endogenous_t_ng_dl, hepatic_impairment
    );

    OpenHrtCalibrationResultC cal = openhrt_calibrate_personal_pk(
        events,
        (size_t)events_count,
        labs,
        (size_t)labs_count,
        profile
    );
    free(events);
    free(labs);

    if (cal.status != OPENHRT_OK) {
        return make_error_double_array(env, cal.status);
    }

    enum { TOTAL_LEN = CAL_HEADER_DOUBLES + OPENHRT_ROUTE_BUCKET_COUNT * CAL_BUCKET_DOUBLES };
    jdouble flat[TOTAL_LEN];
    flat[0] = (jdouble)cal.status;
    flat[1] = (jdouble)cal.warning_count;
    flat[2] = (jdouble)cal.log_marginal_penalty;

    for (int i = 0; i < OPENHRT_ROUTE_BUCKET_COUNT; ++i) {
        int base = CAL_HEADER_DOUBLES + i * CAL_BUCKET_DOUBLES;
        const OpenHrtRouteCalibrationC *e = &cal.estimates[i];
        flat[base + 0] = (jdouble)e->bucket;
        flat[base + 1] = (jdouble)e->amplitude_scale;
        flat[base + 2] = (jdouble)e->absorption_rate_scale;
        flat[base + 3] = (jdouble)e->log_amplitude_sd;
        flat[base + 4] = (jdouble)e->phase_identifiable;
        flat[base + 5] = (jdouble)e->effective_lab_count;
        flat[base + 6] = (jdouble)e->peak_mult_lo;
        flat[base + 7] = (jdouble)e->peak_mult_hi;
    }

    jdoubleArray out = (*env)->NewDoubleArray(env, TOTAL_LEN);
    if (out == NULL) return NULL;
    (*env)->SetDoubleArrayRegion(env, out, 0, TOTAL_LEN, flat);
    return out;
}

JNIEXPORT jdoubleArray JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeComputePredictionIntervals(
    JNIEnv *env,
    jclass clazz,
    jbyteArray events_wire,
    jint events_count,
    jdouble body_weight_kg,
    jdouble age_years,
    jdouble albumin_g_l,
    jdouble baseline_shbg_nmol_l,
    jdouble endogenous_e2_pg_ml,
    jdouble endogenous_t_ng_dl,
    jint hepatic_impairment,
    jdouble start_time_hours,
    jdouble end_time_hours,
    jint method,
    jint qmc_sample_count
) {
    (void)clazz;
    if (qmc_sample_count < 0) {
        return make_error_double_array(env, OPENHRT_ERR_INVALID_INPUT);
    }
    OpenHrtDoseEventC *events = NULL;
    int rc = decode_events_byte_array(env, events_wire, events_count, &events);
    if (rc != OPENHRT_OK) {
        return make_error_double_array(env, rc);
    }

    OpenHrtPatientProfileC profile = make_profile(
        body_weight_kg, age_years, albumin_g_l, baseline_shbg_nmol_l,
        endogenous_e2_pg_ml, endogenous_t_ng_dl, hepatic_impairment
    );

    OpenHrtQuantileBufferC pi = openhrt_compute_prediction_intervals(
        events,
        (size_t)events_count,
        profile,
        (double)start_time_hours,
        (double)end_time_hours,
        clamp_jint_to_u8_fail_closed(method),
        (uint32_t)qmc_sample_count
    );
    free(events);

    if (pi.status != OPENHRT_OK) {
        int32_t st = pi.status;
        openhrt_free_quantile_buffer(pi);
        return make_error_double_array(env, st);
    }

    size_t payload_doubles = pi.len * (size_t)PI_POINT_DOUBLES;
    jsize total_doubles = (jsize)((size_t)PI_HEADER_DOUBLES + payload_doubles);
    jdoubleArray out = (*env)->NewDoubleArray(env, total_doubles);
    if (out == NULL) {
        openhrt_free_quantile_buffer(pi);
        return NULL;
    }

    jdouble hdr[PI_HEADER_DOUBLES];
    hdr[0] = (jdouble)pi.status;
    hdr[1] = (jdouble)pi.is_posterior_calibrated;
    hdr[2] = (jdouble)pi.sample_count;
    (*env)->SetDoubleArrayRegion(env, out, 0, PI_HEADER_DOUBLES, hdr);

    if (pi.len > 0 && pi.ptr != NULL) {
        (*env)->SetDoubleArrayRegion(
            env,
            out,
            PI_HEADER_DOUBLES,
            (jsize)payload_doubles,
            (const jdouble *)pi.ptr
        );
    }

    openhrt_free_quantile_buffer(pi);
    return out;
}

JNIEXPORT jdoubleArray JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeSolveSteroidBinding(
    JNIEnv *env,
    jclass clazz,
    jdouble total_e2_pg_ml,
    jdouble total_t_ng_dl,
    jdouble shbg_nmol_l,
    jdouble albumin_g_l,
    jdouble dht_suppression_pct
) {
    (void)clazz;
    MultiLigandBindingResult r = openhrt_solve_steroid_binding(
        (double)total_e2_pg_ml,
        (double)total_t_ng_dl,
        (double)shbg_nmol_l,
        (double)albumin_g_l,
        (double)dht_suppression_pct
    );
    jdouble vals[5];
    vals[0] = (jdouble)r.free_e2_pg_ml;
    vals[1] = (jdouble)r.free_e2_pct;
    vals[2] = (jdouble)r.non_shbg_e2_fraction;
    vals[3] = (jdouble)r.free_t_ng_dl;
    vals[4] = (jdouble)r.free_t_pct;

    jdoubleArray out = (*env)->NewDoubleArray(env, 5);
    if (out == NULL) return NULL;
    (*env)->SetDoubleArrayRegion(env, out, 0, 5, vals);
    return out;
}

JNIEXPORT jdouble JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeEvalCpaOralNgMl(
    JNIEnv *env,
    jclass clazz,
    jdouble dose_mg,
    jdouble tau_hours,
    jdouble body_weight_kg
) {
    (void)env;
    (void)clazz;
    return (jdouble)openhrt_eval_cpa_oral_ng_ml(
        (double)dose_mg,
        (double)tau_hours,
        (double)body_weight_kg
    );
}

JNIEXPORT jdoubleArray JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeEvalBicalutamideNgMl(
    JNIEnv *env,
    jclass clazz,
    jdouble racemic_dose_mg,
    jdouble tau_hours,
    jdouble body_weight_kg,
    jboolean severe_hepatic_impairment
) {
    (void)clazz;
    BicalutamideEnantiomers r = openhrt_eval_bicalutamide_ng_ml(
        (double)racemic_dose_mg,
        (double)tau_hours,
        (double)body_weight_kg,
        severe_hepatic_impairment ? 1u : 0u
    );
    jdouble vals[2];
    vals[0] = (jdouble)r.active_r_ng_ml;
    vals[1] = (jdouble)r.inactive_s_ng_ml;

    jdoubleArray out = (*env)->NewDoubleArray(env, 2);
    if (out == NULL) return NULL;
    (*env)->SetDoubleArrayRegion(env, out, 0, 2, vals);
    return out;
}

JNIEXPORT jdouble JNICALL
Java_org_openhrt_pk_OpenHrtNative_nativeEvalHypoexp4Conc(
    JNIEnv *env,
    jclass clazz,
    jdouble active_dose_mg,
    jdouble bioavailability,
    jdouble clearance_l_per_h,
    jdouble k1,
    jdouble k2,
    jdouble k3,
    jdouble k4,
    jdouble tau_hours,
    jdouble unit_scale
) {
    (void)env;
    (void)clazz;
    return (jdouble)openhrt_hypoexp4_conc(
        (double)active_dose_mg,
        (double)bioavailability,
        (double)clearance_l_per_h,
        (double)k1,
        (double)k2,
        (double)k3,
        (double)k4,
        (double)tau_hours,
        (double)unit_scale
    );
}
