//! Coupled 6-state RK4 nonlinear integrator for:
//! - Dutasteride Michaelis-Menten saturable elimination
//! - Finasteride / Dutasteride Type-I & Type-II 5alpha-reductase suicide turnover
//! - GnRH agonist PLGA receptor flare-to-castrate downregulation
//! - Hepatic SHBG induction/suppression turnover

use core::f64::consts::LN_2;

use crate::math::{smooth_weight_floor_kg, unit_hypoexponential_kernel};
use crate::{CompoundId, DoseEvent, PatientProfile};

#[derive(Clone, Debug)]
pub struct NonlinearGridSeries {
    pub finasteride_ng_ml: Vec<f64>,
    pub dutasteride_ng_ml: Vec<f64>,
    pub dht_suppression_pct: Vec<f64>,
    pub gnrh_hpg_factor: Vec<f64>,
    pub shbg_nmol_l: Vec<f64>,
}

pub fn integrate_nonlinear_subsystems(
    grid_hours: &[f64],
    events: &[DoseEvent],
    profile: &PatientProfile,
    parenteral_e2_series: &[f64],
    hepatic_e2_series: &[f64],
    exogenous_t_series: &[f64],
    gnrh_peptide_series: &[f64],
) -> NonlinearGridSeries {
    let n = grid_hours.len();
    let base_shbg = profile.baseline_shbg_nmol_l.unwrap_or(45.0);
    let mut fin_out = vec![0.0_f64; n];
    let mut dut_out = vec![0.0_f64; n];
    let mut dht_supp_out = vec![0.0_f64; n];
    let mut hpg_out = vec![1.0_f64; n];
    let mut shbg_out = vec![base_shbg; n];

    if n == 0 {
        return NonlinearGridSeries {
            finasteride_ng_ml: fin_out,
            dutasteride_ng_ml: dut_out,
            dht_suppression_pct: dht_supp_out,
            gnrh_hpg_factor: hpg_out,
            shbg_nmol_l: shbg_out,
        };
    }

    let eff_bw = smooth_weight_floor_kg(profile.body_weight_kg);
    let bw075 = (eff_bw / 70.0).powf(0.75);

    let mut fin_events: Vec<&DoseEvent> = events
        .iter()
        .filter(|e| e.compound == CompoundId::FIN && e.dose_mg > 0.0)
        .collect();
    fin_events.sort_by(|a, b| a.time_hours.total_cmp(&b.time_hours));

    let mut dut_events: Vec<&DoseEvent> = events
        .iter()
        .filter(|e| e.compound == CompoundId::DUT && e.dose_mg > 0.0)
        .collect();
    dut_events.sort_by(|a, b| a.time_hours.total_cmp(&b.time_hours));

    let mut dut_gut_mg = 0.0_f64;
    let mut dut_plasma_ng_ml = 0.0_f64;
    let v_dut_l = 135.0 * (eff_bw / 70.0);
    let ka_dut = 0.65;
    let f_dut = 0.60;
    let k_lin_dut = LN_2 / (38.0 * 24.0);
    let km_dut_ng_ml = 2.2;
    let vmax_dut_ng_ml_per_h = (LN_2 / 77.0 - k_lin_dut) * km_dut_ng_ml;

    let mut enz_type2_active = 1.0_f64;
    let mut enz_type1_active = 1.0_f64;
    let k_syn2 = LN_2 / (21.0 * 24.0);
    let k_syn1 = LN_2 / (14.0 * 24.0);

    let mut gnrh_receptor_density = 1.0_f64;
    let k_rec_recov = LN_2 / (12.0 * 24.0);
    let k_rec_down = 0.028;

    let mut shbg_nmol = base_shbg;
    let k_shbg_turn = LN_2 / (7.0 * 24.0);

    let mut dut_idx = 0_usize;
    while dut_idx < dut_events.len() && dut_events[dut_idx].time_hours <= grid_hours[0] {
        if dut_events[dut_idx].time_hours == grid_hours[0] {
            dut_gut_mg += dut_events[dut_idx].dose_mg * f_dut;
        }
        dut_idx += 1;
    }

    let eval_fin_plasma_at = |t_h: f64| -> f64 {
        let mut c = 0.0_f64;
        let cl_fin_lh = 9.9 * bw075;
        for &ev in &fin_events {
            if ev.time_hours > t_h {
                break;
            }
            let tau = t_h - ev.time_hours;
            if tau > 120.0 {
                continue;
            }
            c += ((ev.dose_mg * 0.65 * 1e3) / cl_fin_lh)
                * unit_hypoexponential_kernel(&[1.3, LN_2 / 6.0], tau);
        }
        c
    };

    for i in 0..n {
        let t_curr = grid_hours[i];
        if i > 0 {
            let t_prev = grid_hours[i - 1];
            let span = t_curr - t_prev;
            let sub_steps = ((span / 0.5).ceil() as usize).max(1);
            let h = span / (sub_steps as f64);

            for s in 0..sub_steps {
                let t_sub0 = t_prev + (s as f64) * h;
                let t_sub1 = t_sub0 + h;

                while dut_idx < dut_events.len() && dut_events[dut_idx].time_hours <= t_sub1 {
                    dut_gut_mg += dut_events[dut_idx].dose_mg * f_dut;
                    dut_idx += 1;
                }

                let frac = (s as f64 + 0.5) / (sub_steps as f64);
                let fin_mid = eval_fin_plasma_at(t_sub0 + 0.5 * h);
                let e2_par_mid = parenteral_e2_series[i - 1]
                    + frac * (parenteral_e2_series[i] - parenteral_e2_series[i - 1]);
                let e2_hep_mid = hepatic_e2_series[i - 1]
                    + frac * (hepatic_e2_series[i] - hepatic_e2_series[i - 1]);
                let t_exo_mid = exogenous_t_series[i - 1]
                    + frac * (exogenous_t_series[i] - exogenous_t_series[i - 1]);
                let gnrh_mid = gnrh_peptide_series[i - 1]
                    + frac * (gnrh_peptide_series[i] - gnrh_peptide_series[i - 1]);

                let deriv = |g_mg: f64,
                             c_dut: f64,
                             e2_act: f64,
                             e1_act: f64,
                             r_gnrh: f64,
                             shbg: f64|
                 -> [f64; 6] {
                    let c_pos = c_dut.max(0.0);
                    let d_gut = -ka_dut * g_mg;
                    let input_ng_ml_h = (ka_dut * g_mg * 1e3) / v_dut_l;
                    let mm_elim = (vmax_dut_ng_ml_per_h * c_pos) / (km_dut_ng_ml + c_pos);
                    let d_dut = input_ng_ml_h - k_lin_dut * c_pos - mm_elim;

                    let k_inact2 = 0.0085 * fin_mid + 0.012 * c_pos;
                    let k_inact1 = 0.0052 * c_pos;
                    let d_e2 = k_syn2 * (1.0 - e2_act) - k_inact2 * e2_act;
                    let d_e1 = k_syn1 * (1.0 - e1_act) - k_inact1 * e1_act;

                    let occ = if gnrh_mid > 0.0 {
                        gnrh_mid / (0.08 + gnrh_mid)
                    } else {
                        0.0
                    };
                    let d_rec = k_rec_recov * (1.0 - r_gnrh) - k_rec_down * occ * (r_gnrh - 0.035);

                    let d_hep = e2_hep_mid / 65.0;
                    let d_par = e2_par_mid / 420.0;
                    let e2_induction = (2.8 * d_hep + 1.6 * d_par) / (1.0 + d_hep + d_par);
                    let t_suppression = 0.38 * (t_exo_mid / (550.0 + t_exo_mid.max(0.0)));
                    let shbg_target = base_shbg * (1.0 + e2_induction) * (1.0 - t_suppression);
                    let d_shbg = k_shbg_turn * (shbg_target - shbg);

                    [d_gut, d_dut, d_e2, d_e1, d_rec, d_shbg]
                };

                let k1 = deriv(
                    dut_gut_mg,
                    dut_plasma_ng_ml,
                    enz_type2_active,
                    enz_type1_active,
                    gnrh_receptor_density,
                    shbg_nmol,
                );
                let k2 = deriv(
                    dut_gut_mg + 0.5 * h * k1[0],
                    dut_plasma_ng_ml + 0.5 * h * k1[1],
                    enz_type2_active + 0.5 * h * k1[2],
                    enz_type1_active + 0.5 * h * k1[3],
                    gnrh_receptor_density + 0.5 * h * k1[4],
                    shbg_nmol + 0.5 * h * k1[5],
                );
                let k3 = deriv(
                    dut_gut_mg + 0.5 * h * k2[0],
                    dut_plasma_ng_ml + 0.5 * h * k2[1],
                    enz_type2_active + 0.5 * h * k2[2],
                    enz_type1_active + 0.5 * h * k2[3],
                    gnrh_receptor_density + 0.5 * h * k2[4],
                    shbg_nmol + 0.5 * h * k2[5],
                );
                let k4 = deriv(
                    dut_gut_mg + h * k3[0],
                    dut_plasma_ng_ml + h * k3[1],
                    enz_type2_active + h * k3[2],
                    enz_type1_active + h * k3[3],
                    gnrh_receptor_density + h * k3[4],
                    shbg_nmol + h * k3[5],
                );

                dut_gut_mg = (dut_gut_mg + (h / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])).max(0.0);
                dut_plasma_ng_ml = (dut_plasma_ng_ml
                    + (h / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1]))
                    .max(0.0);
                enz_type2_active = (enz_type2_active
                    + (h / 6.0) * (k1[2] + 2.0 * k2[2] + 2.0 * k3[2] + k4[2]))
                    .clamp(0.0, 1.0);
                enz_type1_active = (enz_type1_active
                    + (h / 6.0) * (k1[3] + 2.0 * k2[3] + 2.0 * k3[3] + k4[3]))
                    .clamp(0.0, 1.0);
                gnrh_receptor_density = (gnrh_receptor_density
                    + (h / 6.0) * (k1[4] + 2.0 * k2[4] + 2.0 * k3[4] + k4[4]))
                    .clamp(0.035, 1.0);
                shbg_nmol = (shbg_nmol + (h / 6.0) * (k1[5] + 2.0 * k2[5] + 2.0 * k3[5] + k4[5])).max(8.0);
            }
        }

        fin_out[i] = eval_fin_plasma_at(t_curr);
        dut_out[i] = dut_plasma_ng_ml;
        let residual_dht = 0.70 * enz_type2_active + 0.30 * enz_type1_active;
        dht_supp_out[i] = ((1.0 - residual_dht) * 100.0).clamp(0.0, 98.5);

        let gnrh_now = gnrh_peptide_series[i];
        let occ_now = if gnrh_now > 0.0 {
            gnrh_now / (0.08 + gnrh_now)
        } else {
            0.0
        };
        let basal_drive = gnrh_receptor_density * (1.0 - 0.90 * occ_now);
        let agonist_flare_drive = 1.65 * gnrh_receptor_density * gnrh_receptor_density * occ_now;
        hpg_out[i] = if gnrh_now > 1e-4 {
            (basal_drive + agonist_flare_drive).max(0.035)
        } else {
            gnrh_receptor_density
        };

        shbg_out[i] = shbg_nmol;
    }

    NonlinearGridSeries {
        finasteride_ng_ml: fin_out,
        dutasteride_ng_ml: dut_out,
        dht_suppression_pct: dht_supp_out,
        gnrh_hpg_factor: hpg_out,
        shbg_nmol_l: shbg_out,
    }
}
