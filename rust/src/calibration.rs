//! Assay-aware, prior-regularized 8-route coordinate-MAP calibrator (`E2` analyte, Student-t `nu = 4`,
//! 1D log-sensitivity variance phase-identifiability gate `Var(d ln C / d ln k1) >= 0.08`).

use std::collections::HashMap;

use crate::esters::{classify_e2_route_bucket, evaluate_estrogen_event_at, pair_patch_windows};
use crate::{
    simulate_multi_drug_pk, AssayPlatform, CalibrationResult, CalibrationRouteBucket, DoseEvent,
    LabObservation, PatientProfile, RouteCalibrationEstimate, SimulationOptions,
};

pub const ALL_BUCKETS: [CalibrationRouteBucket; 8] = [
    CalibrationRouteBucket::E2InjectionOil,
    CalibrationRouteBucket::E2InjectionAqueous,
    CalibrationRouteBucket::E2Pellet,
    CalibrationRouteBucket::E2Patch,
    CalibrationRouteBucket::E2Gel,
    CalibrationRouteBucket::E2Oral,
    CalibrationRouteBucket::E2Sublingual,
    CalibrationRouteBucket::E2Suppository,
];

#[derive(Clone, Copy, Debug)]
pub struct AssayBiasSpec {
    pub multiplicative_bias: f64,
    pub floor_pg_ml: f64,
    pub base_log_sd: f64,
}

pub fn assay_bias_and_floor(
    assay: AssayPlatform,
    dominant_bucket: Option<CalibrationRouteBucket>,
) -> AssayBiasSpec {
    let is_oral_or_sl = matches!(
        dominant_bucket,
        Some(CalibrationRouteBucket::E2Oral | CalibrationRouteBucket::E2Sublingual)
    );
    let is_transdermal = matches!(
        dominant_bucket,
        Some(CalibrationRouteBucket::E2Patch | CalibrationRouteBucket::E2Gel)
    );

    match assay {
        AssayPlatform::LcMsMs => AssayBiasSpec {
            multiplicative_bias: 1.00,
            floor_pg_ml: 2.0,
            base_log_sd: 0.10,
        },
        AssayPlatform::RocheElecsysIii => AssayBiasSpec {
            multiplicative_bias: if is_oral_or_sl {
                0.86
            } else if is_transdermal {
                0.87
            } else {
                0.97
            },
            floor_pg_ml: 5.0,
            base_log_sd: 0.13,
        },
        AssayPlatform::BeckmanAccessSensitive => AssayBiasSpec {
            multiplicative_bias: if is_oral_or_sl {
                0.60
            } else if is_transdermal {
                0.78
            } else {
                0.90
            },
            floor_pg_ml: 6.0,
            base_log_sd: 0.15,
        },
        AssayPlatform::BeckmanAccessLegacy => AssayBiasSpec {
            multiplicative_bias: if is_oral_or_sl {
                1.23
            } else if is_transdermal {
                0.83
            } else {
                1.08
            },
            floor_pg_ml: 8.0,
            base_log_sd: 0.17,
        },
        AssayPlatform::UnknownImmunoassay => AssayBiasSpec {
            multiplicative_bias: 1.00,
            floor_pg_ml: 6.5,
            base_log_sd: 0.18,
        },
    }
}

pub fn calibrate_personal_pk(
    events: &[DoseEvent],
    labs: &[LabObservation],
    profile: &PatientProfile,
) -> CalibrationResult {
    let mut warnings = Vec::new();
    let patch_windows = pair_patch_windows(events);
    let base_endogenous = profile.endogenous_e2_pg_ml.unwrap_or(0.0).max(0.0);

    let mut estimates = [RouteCalibrationEstimate::default_for(ALL_BUCKETS[0]); 8];
    for (i, &b) in ALL_BUCKETS.iter().enumerate() {
        estimates[i] = RouteCalibrationEstimate::default_for(b);
    }

    let mut usable_labs: Vec<&LabObservation> = Vec::new();
    for lab in labs {
        if lab.measured_value <= 0.0 {
            continue;
        }
        if lab.biotin_within_48h.unwrap_or(false) && lab.assay != AssayPlatform::LcMsMs {
            warnings.push(format!(
                "Lab {} excluded from MAP fit: high-dose biotin within 48h causes false elevation on streptavidin immunoassays.",
                lab.id
            ));
            continue;
        }
        usable_labs.push(lab);
    }

    if usable_labs.is_empty() {
        return CalibrationResult {
            estimates,
            warnings,
            log_marginal_penalty: 0.0,
        };
    }

    let mut events_by_bucket: [Vec<&DoseEvent>; 8] = Default::default();
    for ev in events {
        if let Some(b) = classify_e2_route_bucket(ev) {
            events_by_bucket[b.index()].push(ev);
        }
    }

    let min_lab_t = usable_labs
        .iter()
        .map(|l| l.time_hours)
        .fold(f64::INFINITY, f64::min);
    let max_lab_t = usable_labs
        .iter()
        .map(|l| l.time_hours)
        .fold(f64::NEG_INFINITY, f64::max);

    let base_sim = simulate_multi_drug_pk(
        events,
        profile,
        &SimulationOptions {
            start_time_hours: Some(min_lab_t - 1.0),
            end_time_hours: Some(max_lab_t + 1.0),
            max_grid_steps: Some(600),
            calibration: None,
        },
    );

    let shbg_mcr_at = |t_h: f64| -> f64 {
        let mut raw = base_endogenous;
        for ev in events {
            if classify_e2_route_bucket(ev).is_some() && ev.time_hours < t_h {
                raw += evaluate_estrogen_event_at(ev, t_h, profile, &patch_windows, 1.0, 1.0)
                    .estradiol_pg_ml;
            }
        }
        if raw < 1.0 || base_sim.timeline.is_empty() {
            return 1.0;
        }
        let mut nearest = &base_sim.timeline[0];
        let mut best_dist = (nearest.time_hours - t_h).abs();
        for pt in &base_sim.timeline {
            let d = (pt.time_hours - t_h).abs();
            if d < best_dist {
                best_dist = d;
                nearest = pt;
            }
        }
        (nearest.estradiol_pg_ml / raw).clamp(0.7, 1.45)
    };

    let mut lab_mcr_map: HashMap<u64, f64> = HashMap::new();
    for lab in &usable_labs {
        lab_mcr_map.insert(lab.time_hours.to_bits(), shbg_mcr_at(lab.time_hours));
        let t_dt = lab.time_hours + 0.25;
        lab_mcr_map.insert(t_dt.to_bits(), shbg_mcr_at(t_dt));
    }

    let eval_bucket_at = |b: CalibrationRouteBucket, t_h: f64, k1_scale: f64| -> f64 {
        let mut sum = 0.0_f64;
        for &ev in &events_by_bucket[b.index()] {
            if ev.time_hours >= t_h {
                continue;
            }
            sum += evaluate_estrogen_event_at(ev, t_h, profile, &patch_windows, 1.0, k1_scale)
                .estradiol_pg_ml;
        }
        sum * lab_mcr_map.get(&t_h.to_bits()).copied().unwrap_or(1.0)
    };

    // Preserve first-seen insertion order to match JS Set iteration order.
    let mut supported_buckets: Vec<CalibrationRouteBucket> = Vec::new();
    let mut supported_flags = [false; 8];
    let mut lab_dominant_bucket: Vec<Option<CalibrationRouteBucket>> =
        Vec::with_capacity(usable_labs.len());

    for lab in &usable_labs {
        let mut total_pred = base_endogenous;
        let mut best_b: Option<CalibrationRouteBucket> = None;
        let mut best_val = 0.0_f64;
        let mut per_b = [0.0_f64; 8];
        for &b in &ALL_BUCKETS {
            let val = eval_bucket_at(b, lab.time_hours, 1.0);
            per_b[b.index()] = val;
            total_pred += val;
            if val > best_val {
                best_val = val;
                best_b = Some(b);
            }
        }
        lab_dominant_bucket.push(best_b);
        if total_pred >= 8.0 {
            for &b in &ALL_BUCKETS {
                if per_b[b.index()] / total_pred >= 0.25 && !supported_flags[b.index()] {
                    supported_flags[b.index()] = true;
                    supported_buckets.push(b);
                }
            }
        }
    }

    let mut alpha_unlocked = [false; 8];
    let mut bucket_lab_counts = [0_usize; 8];

    for &b in &supported_buckets {
        let mut sensitivities: Vec<f64> = Vec::new();
        let mut lab_times: Vec<f64> = Vec::new();
        for lab in &usable_labs {
            let c0 = eval_bucket_at(b, lab.time_hours, 1.0);
            if c0 < 8.0 {
                continue;
            }
            if lab_times.iter().any(|&prev_t| (lab.time_hours - prev_t).abs() < 10.0) {
                continue;
            }
            lab_times.push(lab.time_hours);

            let c_plus = eval_bucket_at(b, lab.time_hours, 1.08);
            let c_minus = eval_bucket_at(b, lab.time_hours, 0.92);
            let d_ln_c_d_ln_k1 =
                (c_plus.max(1e-6).ln() - c_minus.max(1e-6).ln()) / (1.08_f64 / 0.92_f64).ln();
            sensitivities.push(d_ln_c_d_ln_k1);
        }
        bucket_lab_counts[b.index()] = lab_times.len();

        if matches!(
            b,
            CalibrationRouteBucket::E2InjectionOil | CalibrationRouteBucket::E2InjectionAqueous
        ) && sensitivities.len() >= 2
        {
            let mean_s = sensitivities.iter().sum::<f64>() / (sensitivities.len() as f64);
            let var_s = sensitivities
                .iter()
                .map(|x| (x - mean_s) * (x - mean_s))
                .sum::<f64>()
                / (sensitivities.len() as f64);
            if var_s >= 0.08 {
                alpha_unlocked[b.index()] = true;
            }
        }
    }

    let mut beta = [0.0_f64; 8];
    let mut alpha = [0.0_f64; 8];
    let nu = 4.0_f64;
    let prior_sd_beta = 0.42_f64;
    let prior_sd_alpha = 0.35_f64;

    let compute_total_objective = |beta_v: &[f64; 8], alpha_v: &[f64; 8]| -> f64 {
        let mut obj = 0.0_f64;
        for &b in &supported_buckets {
            let idx = b.index();
            let br = beta_v[idx];
            obj += 0.5 * (br * br) / (prior_sd_beta * prior_sd_beta);
            if alpha_unlocked[idx] {
                let ar = alpha_v[idx];
                obj += 0.5 * (ar * ar) / (prior_sd_alpha * prior_sd_alpha);
            }
        }
        for (i, lab) in usable_labs.iter().enumerate() {
            let dom = lab_dominant_bucket[i];
            let spec = assay_bias_and_floor(lab.assay, dom);
            let mut c_sys = base_endogenous;
            let mut c_plus_dt = base_endogenous;
            let dt = 0.25;
            for &b in &ALL_BUCKETS {
                let idx = b.index();
                let scale = if supported_flags[idx] {
                    beta_v[idx].exp()
                } else {
                    1.0
                };
                let k_scale = if alpha_unlocked[idx] {
                    alpha_v[idx].exp()
                } else {
                    1.0
                };
                c_sys += scale * eval_bucket_at(b, lab.time_hours, k_scale);
                c_plus_dt += scale * eval_bucket_at(b, lab.time_hours + dt, k_scale);
            }
            let pred_assay = (spec.multiplicative_bias * c_sys).max(1.0);
            let d_ln_c_dt = ((spec.multiplicative_bias * c_plus_dt).max(1.0).ln() - pred_assay.ln()) / dt;
            let sigma_time = lab.draw_time_uncertainty_hours.unwrap_or(0.35);

            let var_log = spec.base_log_sd * spec.base_log_sd
                + (spec.floor_pg_ml / pred_assay).powi(2)
                + (sigma_time * d_ln_c_dt).powi(2).min(1.8);

            let resid = lab.measured_value.ln() - pred_assay.ln();
            obj += 0.5 * (nu + 1.0) * (1.0 + (resid * resid) / (nu * var_log)).ln();
        }
        obj
    };

    for _pass in 0..18 {
        for &b in &supported_buckets {
            let idx = b.index();
            let cur_b = beta[idx];
            let h = 1e-3;
            let f0 = compute_total_objective(&beta, &alpha);
            beta[idx] = cur_b + h;
            let fp = compute_total_objective(&beta, &alpha);
            beta[idx] = cur_b - h;
            let fm = compute_total_objective(&beta, &alpha);
            beta[idx] = cur_b;

            let grad = (fp - fm) / (2.0 * h);
            let hess = ((fp - 2.0 * f0 + fm) / (h * h)).max(1.0 / (prior_sd_beta * prior_sd_beta));
            let mut step = (-grad / hess).clamp(-0.5, 0.5);

            let mut accepted = false;
            for _ls in 0..6 {
                let cand = (cur_b + step).clamp(-1.6, 1.6);
                beta[idx] = cand;
                if compute_total_objective(&beta, &alpha) <= f0 + 1e-12 {
                    accepted = true;
                    break;
                }
                step *= 0.5;
            }
            if !accepted {
                beta[idx] = cur_b;
            }

            if alpha_unlocked[idx] {
                let cur_a = alpha[idx];
                let f0_a = compute_total_objective(&beta, &alpha);
                alpha[idx] = cur_a + h;
                let fp_a = compute_total_objective(&beta, &alpha);
                alpha[idx] = cur_a - h;
                let fm_a = compute_total_objective(&beta, &alpha);
                alpha[idx] = cur_a;

                let grad_a = (fp_a - fm_a) / (2.0 * h);
                let hess_a = ((fp_a - 2.0 * f0_a + fm_a) / (h * h))
                    .max(1.0 / (prior_sd_alpha * prior_sd_alpha));
                let mut step_a = (-grad_a / hess_a).clamp(-0.35, 0.35);

                let mut ok_a = false;
                for _ls in 0..6 {
                    let cand_a = (cur_a + step_a).clamp(-0.85, 0.95);
                    alpha[idx] = cand_a;
                    if compute_total_objective(&beta, &alpha) <= f0_a + 1e-12 {
                        ok_a = true;
                        break;
                    }
                    step_a *= 0.5;
                }
                if !ok_a {
                    alpha[idx] = cur_a;
                }
            }
        }
    }

    let final_obj = compute_total_objective(&beta, &alpha);
    for &b in &supported_buckets {
        let idx = b.index();
        let br = beta[idx];
        let ar = alpha[idx];
        let h = 1e-3;
        beta[idx] = br + h;
        let fp = compute_total_objective(&beta, &alpha);
        beta[idx] = br - h;
        let fm = compute_total_objective(&beta, &alpha);
        beta[idx] = br;

        let hess = ((fp - 2.0 * final_obj + fm) / (h * h)).max(1.0 / (prior_sd_beta * prior_sd_beta));
        let post_sd = 1.0 / hess.sqrt();

        let amp_scale = br.exp();
        let identifiable = alpha_unlocked[idx];
        let k1_scale = if identifiable { ar.exp() } else { 1.0 };

        let mut peak_bounds = [0.85, 1.25];
        if !identifiable
            && matches!(
                b,
                CalibrationRouteBucket::E2InjectionOil | CalibrationRouteBucket::E2InjectionAqueous
            )
        {
            peak_bounds = if amp_scale < 0.68 {
                [0.82, (1.35 / amp_scale.max(0.35)).min(3.4)]
            } else {
                [0.80, 1.55]
            };
            if amp_scale < 0.68 {
                warnings.push(format!(
                    "Route {}: low calibrated amplitude ({:.2}x) from single-phase/trough sampling cannot distinguish low systemic bioavailability from a fast-absorbing depot. True Cmax may be up to {:.1}x higher than the scaled curve.",
                    b.as_str(),
                    amp_scale,
                    peak_bounds[1]
                ));
            }
        }

        estimates[idx] = RouteCalibrationEstimate {
            bucket: b,
            amplitude_scale: amp_scale,
            absorption_rate_scale: k1_scale,
            log_amplitude_sd: post_sd,
            phase_identifiable: identifiable,
            effective_lab_count: bucket_lab_counts[idx],
            unidentifiable_peak_multiplier_bounds: peak_bounds,
        };
    }

    CalibrationResult {
        estimates,
        warnings,
        log_marginal_penalty: final_obj,
    }
}
