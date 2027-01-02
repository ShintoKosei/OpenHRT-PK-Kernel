//! Population & posterior-calibrated Estradiol prediction intervals
//! via Unscented Transform (`2L + 1`) and deterministic Halton Quasi-Monte Carlo.

use crate::esters::{classify_e2_route_bucket, evaluate_estrogen_event_at, pair_patch_windows};
use crate::math::{
    halton_sequence, inverse_standard_normal_cdf, linear_quantile_sorted, standard_normal_cdf,
};
use crate::provenance::{evaluate_dose_event_provenance, EvidenceTier};
use crate::{
    simulate_multi_drug_pk, CalibrationRouteBucket, DoseEvent, EstradiolQuantilePoint,
    PatientProfile, PredictionIntervalOptions, PredictionIntervalSummary, SimulationOptions,
    UncertaintyEngineMethod,
};

#[inline]
const fn epistemic_log_sds(tier: EvidenceTier) -> (f64, f64) {
    match tier {
        EvidenceTier::TierAHumanPk => (0.0, 0.0),
        EvidenceTier::TierBAnimalOrIvpt => (0.12, 0.14),
        EvidenceTier::TierCIndirectLiterature => (0.22, 0.24),
        EvidenceTier::TierDMechanisticPrior => (0.36, 0.38),
    }
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct LogNormalQuantileBand {
    pub p05: f64,
    pub p25: f64,
    pub p50: f64,
    pub p75: f64,
    pub p95: f64,
    pub mean: f64,
    pub geometric_cv_pct: f64,
}

#[derive(Clone, Copy, Debug)]
struct RouteUncertaintyPrior {
    sigma_log_amp: f64,
    sigma_log_k1: f64,
    rho_amp_k1: f64,
    sigma_intra_log: f64,
}

fn route_uncertainty_prior(bucket: CalibrationRouteBucket) -> RouteUncertaintyPrior {
    match bucket {
        CalibrationRouteBucket::E2InjectionOil => RouteUncertaintyPrior {
            sigma_log_amp: 0.44,
            sigma_log_k1: 0.36,
            rho_amp_k1: -0.15,
            sigma_intra_log: 0.11,
        },
        CalibrationRouteBucket::E2InjectionAqueous => RouteUncertaintyPrior {
            sigma_log_amp: 0.38,
            sigma_log_k1: 0.40,
            rho_amp_k1: -0.15,
            sigma_intra_log: 0.12,
        },
        CalibrationRouteBucket::E2Pellet => RouteUncertaintyPrior {
            sigma_log_amp: 0.36,
            sigma_log_k1: 0.25,
            rho_amp_k1: -0.10,
            sigma_intra_log: 0.09,
        },
        CalibrationRouteBucket::E2Patch => RouteUncertaintyPrior {
            sigma_log_amp: 0.72,
            sigma_log_k1: 0.28,
            rho_amp_k1: -0.10,
            sigma_intra_log: 0.20,
        },
        CalibrationRouteBucket::E2Gel => RouteUncertaintyPrior {
            sigma_log_amp: 0.62,
            sigma_log_k1: 0.34,
            rho_amp_k1: -0.12,
            sigma_intra_log: 0.19,
        },
        CalibrationRouteBucket::E2Oral => RouteUncertaintyPrior {
            sigma_log_amp: 0.56,
            sigma_log_k1: 0.26,
            rho_amp_k1: -0.08,
            sigma_intra_log: 0.16,
        },
        CalibrationRouteBucket::E2Sublingual => RouteUncertaintyPrior {
            sigma_log_amp: 0.50,
            sigma_log_k1: 0.46,
            rho_amp_k1: -0.20,
            sigma_intra_log: 0.24,
        },
        CalibrationRouteBucket::E2Suppository => RouteUncertaintyPrior {
            sigma_log_amp: 0.54,
            sigma_log_k1: 0.40,
            rho_amp_k1: -0.18,
            sigma_intra_log: 0.22,
        },
    }
}

pub fn lognormal_band_from_moments(mu_log: f64, var_log: f64) -> LogNormalQuantileBand {
    let v = var_log.max(1e-12);
    let sd = v.sqrt();
    LogNormalQuantileBand {
        p05: (mu_log - 1.6448536 * sd).exp(),
        p25: (mu_log - 0.6744898 * sd).exp(),
        p50: mu_log.exp(),
        p75: (mu_log + 0.6744898 * sd).exp(),
        p95: (mu_log + 1.6448536 * sd).exp(),
        mean: (mu_log + 0.5 * v).exp(),
        geometric_cv_pct: (v.exp() - 1.0).max(0.0).sqrt() * 100.0,
    }
}

#[derive(Clone, Copy, Debug)]
struct BucketCholesky {
    bucket: CalibrationRouteBucket,
    mean_amp: f64,
    mean_k1: f64,
    l11: f64,
    l21: f64,
    l22: f64,
    anchor_sensitivity: f64,
    sigma_intra: f64,
}

pub fn compute_prediction_intervals(
    events: &[DoseEvent],
    profile: &PatientProfile,
    options: &PredictionIntervalOptions<'_>,
) -> PredictionIntervalSummary {
    let method = options.method;
    let target_win = options.target_window_pg_ml;
    let supra_thresh = options.supraphysiologic_threshold_pg_ml;
    let is_calibrated = options.calibration.is_some();

    let base_sim = simulate_multi_drug_pk(
        events,
        profile,
        &SimulationOptions {
            start_time_hours: options.start_time_hours,
            end_time_hours: options.end_time_hours,
            max_grid_steps: Some(options.max_grid_steps.unwrap_or(600)),
            calibration: options.calibration,
        },
    );

    if base_sim.timeline.is_empty() {
        return PredictionIntervalSummary {
            method,
            sample_count: 0,
            is_posterior_calibrated: is_calibrated,
            governing_evidence_tier: base_sim.provenance.governing_tier,
            out_of_validated_bounds: base_sim.provenance.out_of_validated_bounds_count > 0,
            points: Vec::new(),
        };
    }

    let patch_windows = pair_patch_windows(events);

    // Preserve first-seen event order to match JS Set iteration order for Halton prime assignment,
    // while tracking worst EvidenceTier & out-of-bounds status per E2 route bucket for orthogonal epistemic variance.
    let mut active_buckets: Vec<CalibrationRouteBucket> = Vec::new();
    let mut seen = [false; 8];
    let mut bucket_worst_tier = [EvidenceTier::TierAHumanPk; 8];
    let mut bucket_any_oob = [false; 8];
    let mut governing_evidence_tier = EvidenceTier::TierAHumanPk;
    let mut any_e2_out_of_bounds = false;

    for ev in events {
        if ev.dose_mg > 0.0 {
            if let Some(b) = classify_e2_route_bucket(ev) {
                let idx = b.index();
                if !seen[idx] {
                    seen[idx] = true;
                    active_buckets.push(b);
                }
                let rep = evaluate_dose_event_provenance(ev);
                if rep.governing_tier > bucket_worst_tier[idx] {
                    bucket_worst_tier[idx] = rep.governing_tier;
                }
                if rep.out_of_validated_bounds {
                    bucket_any_oob[idx] = true;
                    any_e2_out_of_bounds = true;
                }
                if rep.governing_tier > governing_evidence_tier {
                    governing_evidence_tier = rep.governing_tier;
                }
            }
        }
    }

    if active_buckets.is_empty() {
        let points = base_sim
            .timeline
            .iter()
            .map(|pt| {
                let c = pt.estradiol_pg_ml;
                EstradiolQuantilePoint {
                    time_hours: pt.time_hours,
                    p05_pg_ml: c,
                    p25_pg_ml: c,
                    p50_pg_ml: c,
                    p75_pg_ml: c,
                    p95_pg_ml: c,
                    mean_pg_ml: c,
                    geometric_cv_pct: 0.0,
                    prob_in_target_window: if c >= target_win[0] && c <= target_win[1] {
                        1.0
                    } else {
                        0.0
                    },
                    prob_supraphysiologic: if c > supra_thresh { 1.0 } else { 0.0 },
                }
            })
            .collect();
        return PredictionIntervalSummary {
            method,
            sample_count: 1,
            is_posterior_calibrated: is_calibrated,
            governing_evidence_tier: base_sim.provenance.governing_tier,
            out_of_validated_bounds: base_sim.provenance.out_of_validated_bounds_count > 0,
            points,
        };
    }

    let epi_scale = options.epistemic_variance_scale.unwrap_or(1.0).max(0.0);

    let bucket_models: Vec<BucketCholesky> = active_buckets
        .iter()
        .map(|&b| {
            let prior = route_uncertainty_prior(b);
            let cal_est = options.calibration.map(|c| c.estimates[b.index()]);
            let (epi_amp_raw, epi_k1_raw) = epistemic_log_sds(bucket_worst_tier[b.index()]);
            let oob_sd = if bucket_any_oob[b.index()] { 0.12 } else { 0.0 };
            let e_amp_sq = (epi_scale * epi_amp_raw).powi(2) + (epi_scale * oob_sd).powi(2);
            let e_k1_sq = (epi_scale * epi_k1_raw).powi(2) + (epi_scale * oob_sd).powi(2);

            match cal_est {
                None => {
                    let s1 = (prior.sigma_log_amp * prior.sigma_log_amp + e_amp_sq).sqrt();
                    let s2 = (prior.sigma_log_k1 * prior.sigma_log_k1 + e_k1_sq).sqrt();
                    let rho = prior.rho_amp_k1;
                    BucketCholesky {
                        bucket: b,
                        mean_amp: 1.0,
                        mean_k1: 1.0,
                        l11: s1,
                        l21: rho * s2,
                        l22: (1.0 - rho * rho).max(0.0).sqrt() * s2,
                        anchor_sensitivity: 0.0,
                        sigma_intra: prior.sigma_intra_log,
                    }
                }
                Some(est) if est.effective_lab_count == 0 => {
                    let s1 = (prior.sigma_log_amp * prior.sigma_log_amp + e_amp_sq).sqrt();
                    let s2 = (prior.sigma_log_k1 * prior.sigma_log_k1 + e_k1_sq).sqrt();
                    let rho = prior.rho_amp_k1;
                    BucketCholesky {
                        bucket: b,
                        mean_amp: 1.0,
                        mean_k1: 1.0,
                        l11: s1,
                        l21: rho * s2,
                        l22: (1.0 - rho * rho).max(0.0).sqrt() * s2,
                        anchor_sensitivity: 0.0,
                        sigma_intra: prior.sigma_intra_log,
                    }
                }
                Some(est) if est.phase_identifiable => {
                    let base_s1 = est.log_amplitude_sd.max(0.08);
                    let base_s2 = (prior.sigma_log_k1 * 0.42).max(0.10);
                    let s1 = (base_s1 * base_s1 + 0.1225 * e_amp_sq).sqrt();
                    let s2 = (base_s2 * base_s2 + 0.1225 * e_k1_sq).sqrt();
                    let rho = -0.25;
                    BucketCholesky {
                        bucket: b,
                        mean_amp: est.amplitude_scale,
                        mean_k1: est.absorption_rate_scale,
                        l11: s1,
                        l21: rho * s2,
                        l22: (1.0 - rho * rho).sqrt() * s2,
                        anchor_sensitivity: 0.0,
                        sigma_intra: prior.sigma_intra_log * 0.85,
                    }
                }
                Some(est) => {
                    let s1 = est.log_amplitude_sd.max(0.08);
                    let s2 = (prior.sigma_log_k1 * prior.sigma_log_k1 + e_k1_sq).sqrt();
                    let s_trough = if matches!(
                        b,
                        CalibrationRouteBucket::E2InjectionOil
                            | CalibrationRouteBucket::E2InjectionAqueous
                    ) {
                        -0.95
                    } else {
                        -0.35
                    };
                    BucketCholesky {
                        bucket: b,
                        mean_amp: est.amplitude_scale,
                        mean_k1: est.absorption_rate_scale,
                        l11: s1,
                        l21: 0.0,
                        l22: s2,
                        anchor_sensitivity: s_trough,
                        sigma_intra: prior.sigma_intra_log * 0.90,
                    }
                }
            }
        })
        .collect();

    let n_grid = base_sim.timeline.len();
    let grid: Vec<f64> = base_sim.timeline.iter().map(|p| p.time_hours).collect();
    let base_endo = profile.endogenous_e2_pg_ml.unwrap_or(0.0).max(0.0);

    let mut bucket_events: Vec<Vec<&DoseEvent>> = vec![Vec::new(); bucket_models.len()];
    for ev in events {
        if let Some(b) = classify_e2_route_bucket(ev) {
            if let Some(m) = bucket_models.iter().position(|bm| bm.bucket == b) {
                bucket_events[m].push(ev);
            }
        }
    }

    let mut mcr_mult_grid = vec![1.0_f64; n_grid];
    for i in 0..n_grid {
        let t_h = grid[i];
        let mut raw_cal = base_endo;
        for (m, bm) in bucket_models.iter().enumerate() {
            for &ev in &bucket_events[m] {
                if ev.time_hours >= t_h {
                    continue;
                }
                raw_cal += evaluate_estrogen_event_at(
                    ev,
                    t_h,
                    profile,
                    &patch_windows,
                    bm.mean_amp,
                    bm.mean_k1,
                )
                .estradiol_pg_ml;
            }
        }
        mcr_mult_grid[i] = if raw_cal > 0.5 {
            base_sim.timeline[i].estradiol_pg_ml / raw_cal
        } else {
            1.0
        };
    }

    let eval_trajectory_grid = |z_vec: &[f64]| -> Vec<f64> {
        let mut out = vec![0.0_f64; n_grid];
        let mut amp_by_b = vec![1.0_f64; bucket_models.len()];
        let mut k1_by_b = vec![1.0_f64; bucket_models.len()];
        for (m, bm) in bucket_models.iter().enumerate() {
            let z1 = z_vec[2 * m];
            let z2 = z_vec[2 * m + 1];
            let d_alpha = bm.l21 * z1 + bm.l22 * z2;
            let d_beta = bm.l11 * z1 - bm.anchor_sensitivity * d_alpha;
            amp_by_b[m] = bm.mean_amp * d_beta.exp();
            k1_by_b[m] = bm.mean_k1 * d_alpha.exp();
        }
        let z_shbg = z_vec.get(2 * bucket_models.len()).copied().unwrap_or(0.0);
        let shbg_mcr_perturb = (0.11 * z_shbg).exp();

        for i in 0..n_grid {
            let t_h = grid[i];
            let mut sum = base_endo;
            for m in 0..bucket_models.len() {
                let amp = amp_by_b[m];
                let k1s = k1_by_b[m];
                for &ev in &bucket_events[m] {
                    if ev.time_hours >= t_h {
                        continue;
                    }
                    sum += evaluate_estrogen_event_at(ev, t_h, profile, &patch_windows, amp, k1s)
                        .estradiol_pg_ml;
                }
            }
            out[i] = sum * mcr_mult_grid[i] * shbg_mcr_perturb;
        }
        out
    };

    let dim = 2 * bucket_models.len() + 1;
    let avg_sigma_intra = bucket_models.iter().map(|b| b.sigma_intra).sum::<f64>()
        / (bucket_models.len().max(1) as f64);

    if method == UncertaintyEngineMethod::UnscentedUt {
        let kappa = 1.0_f64;
        let step = (dim as f64 + kappa).sqrt();
        let w0 = kappa / (dim as f64 + kappa);
        let wi = 0.5 / (dim as f64 + kappa);

        let mut sigma_curves = Vec::with_capacity(2 * dim + 1);
        let mut weights = Vec::with_capacity(2 * dim + 1);

        sigma_curves.push(eval_trajectory_grid(&vec![0.0; dim]));
        weights.push(w0);

        for d in 0..dim {
            let mut zp = vec![0.0; dim];
            zp[d] = step;
            sigma_curves.push(eval_trajectory_grid(&zp));
            weights.push(wi);

            let mut zm = vec![0.0; dim];
            zm[d] = -step;
            sigma_curves.push(eval_trajectory_grid(&zm));
            weights.push(wi);
        }

        let mut points = Vec::with_capacity(n_grid);
        for i in 0..n_grid {
            let mut mu_log = 0.0_f64;
            for (s, curve) in sigma_curves.iter().enumerate() {
                mu_log += weights[s] * curve[i].max(0.1).ln();
            }
            let mut var_log = avg_sigma_intra * avg_sigma_intra;
            for (s, curve) in sigma_curves.iter().enumerate() {
                let diff = curve[i].max(0.1).ln() - mu_log;
                var_log += weights[s] * diff * diff;
            }
            let sd_log = var_log.max(1e-8).sqrt();
            let band = lognormal_band_from_moments(mu_log, var_log);
            let z_low = (target_win[0].max(0.1).ln() - mu_log) / sd_log;
            let z_high = (target_win[1].max(0.1).ln() - mu_log) / sd_log;
            let z_supra = (supra_thresh.max(0.1).ln() - mu_log) / sd_log;

            points.push(EstradiolQuantilePoint {
                time_hours: grid[i],
                p05_pg_ml: (mu_log - 1.6448536 * sd_log).exp(),
                p25_pg_ml: (mu_log - 0.6744898 * sd_log).exp(),
                p50_pg_ml: band.p50,
                p75_pg_ml: (mu_log + 0.6744898 * sd_log).exp(),
                p95_pg_ml: (mu_log + 1.6448536 * sd_log).exp(),
                mean_pg_ml: (mu_log + 0.5 * var_log).exp(),
                geometric_cv_pct: (var_log.exp() - 1.0).max(0.0).sqrt() * 100.0,
                prob_in_target_window: (standard_normal_cdf(z_high) - standard_normal_cdf(z_low))
                    .clamp(0.0, 1.0),
                prob_supraphysiologic: (1.0 - standard_normal_cdf(z_supra)).clamp(0.0, 1.0),
            });
        }

        return PredictionIntervalSummary {
            method,
            sample_count: sigma_curves.len(),
            is_posterior_calibrated: is_calibrated,
            governing_evidence_tier,
            out_of_validated_bounds: any_e2_out_of_bounds,
            points,
        };
    }

    const PRIMES: [u32; 17] = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59];
    let n_samples = options.qmc_sample_count.unwrap_or(128).clamp(32, 1024);
    let mut trajectories: Vec<Vec<f64>> = Vec::with_capacity(n_samples);

    for s in 0..n_samples {
        let mut z_vec = vec![0.0_f64; dim];
        let h_idx = (s + 17) as u32;
        for d in 0..dim {
            let u = halton_sequence(h_idx, PRIMES[d % PRIMES.len()]);
            z_vec[d] = inverse_standard_normal_cdf(u);
        }
        let mut curve = eval_trajectory_grid(&z_vec);
        let z_intra = inverse_standard_normal_cdf(halton_sequence(
            h_idx,
            PRIMES[(dim + 1) % PRIMES.len()],
        ));
        let intra_mult = (avg_sigma_intra * z_intra).exp();
        for v in &mut curve {
            *v *= intra_mult;
        }
        trajectories.push(curve);
    }

    let mut points = Vec::with_capacity(n_grid);
    let mut col = vec![0.0_f64; n_samples];
    for i in 0..n_grid {
        let mut sum = 0.0_f64;
        let mut sum_log = 0.0_f64;
        let mut sum_log2 = 0.0_f64;
        let mut in_win = 0_usize;
        let mut supra = 0_usize;

        for s in 0..n_samples {
            let val = trajectories[s][i];
            col[s] = val;
            sum += val;
            let lv = val.max(0.1).ln();
            sum_log += lv;
            sum_log2 += lv * lv;
            if val >= target_win[0] && val <= target_win[1] {
                in_win += 1;
            }
            if val > supra_thresh {
                supra += 1;
            }
        }
        col.sort_by(|a, b| a.total_cmp(b));

        let n_f = n_samples as f64;
        let mean_log = sum_log / n_f;
        let var_log = (sum_log2 / n_f - mean_log * mean_log).max(0.0);
        let g_cv = (var_log.exp() - 1.0).max(0.0).sqrt() * 100.0;

        points.push(EstradiolQuantilePoint {
            time_hours: grid[i],
            p05_pg_ml: linear_quantile_sorted(&col, 0.05),
            p25_pg_ml: linear_quantile_sorted(&col, 0.25),
            p50_pg_ml: linear_quantile_sorted(&col, 0.50),
            p75_pg_ml: linear_quantile_sorted(&col, 0.75),
            p95_pg_ml: linear_quantile_sorted(&col, 0.95),
            mean_pg_ml: sum / n_f,
            geometric_cv_pct: g_cv,
            prob_in_target_window: (in_win as f64) / n_f,
            prob_supraphysiologic: (supra as f64) / n_f,
        });
    }

    PredictionIntervalSummary {
        method,
        sample_count: n_samples,
        is_posterior_calibrated: is_calibrated,
        governing_evidence_tier,
        out_of_validated_bounds: any_e2_out_of_bounds,
        points,
    }
}
