//! Anti-androgen, progestogen, and GnRH agonist PLGA depot evaluators.

use core::f64::consts::LN_2;

use crate::math::{smooth_weight_floor_kg, unit_hypoexponential_kernel};
use crate::{
    AdministrationRoute, CompoundId, DepotVehicle, DoseEvent, HepaticImpairment,
    MucosalLiningType, RectalPlacementDepth, SuppositoryBase,
};

#[repr(C)]
#[derive(Clone, Copy, Debug, Default)]
pub struct BicalutamideEnantiomers {
    pub active_r_ng_ml: f64,
    pub inactive_s_ng_ml: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct SpironolactoneResult {
    pub parent_ng_ml: f64,
    pub tms_ng_ml: f64,
    pub canrenone_ng_ml: f64,
    pub active_eq_ng_ml: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct ProgesteroneResult {
    pub progesterone_ng_ml: f64,
    pub allopregnanolone_index: f64,
}

pub fn evaluate_cpa_oral_ng_ml(dose_mg: f64, tau_hours: f64, body_weight_kg: f64) -> f64 {
    if dose_mg <= 0.0 || tau_hours <= 0.0 {
        return 0.0;
    }
    let eff_bw = smooth_weight_floor_kg(body_weight_kg);
    let bw075 = (eff_bw / 70.0).powf(0.75);
    let bw100 = eff_bw / 70.0;
    let cl_lh = 9.74 * bw075;

    let ka = 0.42 + 1.45 / (1.0 + dose_mg / 8.0);
    let alpha = LN_2 / 2.80;
    let beta = LN_2 / 43.9;

    let base_fast = 0.115 + 0.25 / (1.0 + dose_mg / 9.0);
    let fast_share = (base_fast * (bw075 / bw100.max(0.5))).min(0.45);
    let slow_share = (1.0 - fast_share).max(0.10);

    let g = fast_share * unit_hypoexponential_kernel(&[ka, alpha], tau_hours)
        + slow_share * unit_hypoexponential_kernel(&[ka, beta], tau_hours);
    ((dose_mg * 0.88 * 1e3) / cl_lh) * g
}

pub fn evaluate_cpa_event_ng_ml(
    ev: &DoseEvent,
    t_hours: f64,
    bw_scale_075: f64,
    bw_scale_100: f64,
) -> f64 {
    if ev.compound != CompoundId::CPA || ev.dose_mg <= 0.0 {
        return 0.0;
    }
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 {
        return 0.0;
    }
    let cl_lh = 9.74 * bw_scale_075;

    if ev.route == AdministrationRoute::InjectionIm || ev.route == AdministrationRoute::InjectionSc
    {
        let g = 0.35 * unit_hypoexponential_kernel(&[0.028, LN_2 / 96.0], tau)
            + 0.65 * unit_hypoexponential_kernel(&[0.016, LN_2 / 104.0], tau);
        return ((ev.dose_mg * 0.92 * 1e3) / cl_lh) * g;
    }

    let ka = 0.42 + 1.45 / (1.0 + ev.dose_mg / 8.0);
    let alpha = LN_2 / 2.80;
    let beta = LN_2 / 43.9;

    let base_fast = 0.115 + 0.25 / (1.0 + ev.dose_mg / 9.0);
    let auc_fast = (base_fast * (bw_scale_075 / bw_scale_100.max(0.5))).min(0.45);
    let auc_slow = (1.0 - auc_fast).max(0.1);

    let g = auc_fast * unit_hypoexponential_kernel(&[ka, alpha], tau)
        + auc_slow * unit_hypoexponential_kernel(&[ka, beta], tau);
    ((ev.dose_mg * 0.88 * 1e3) / cl_lh) * g
}

pub fn evaluate_bicalutamide_ng_ml(
    racemic_dose_mg: f64,
    tau_hours: f64,
    body_weight_kg: f64,
    hepatic: HepaticImpairment,
) -> BicalutamideEnantiomers {
    if racemic_dose_mg <= 0.0 || tau_hours <= 0.0 {
        return BicalutamideEnantiomers::default();
    }
    let bw075 = (smooth_weight_floor_kg(body_weight_kg) / 70.0).powf(0.75);
    let f_rel = if racemic_dose_mg <= 50.0 {
        1.0
    } else {
        1.0 / (1.0 + ((racemic_dose_mg - 50.0) / 190.0).powf(1.15))
    };
    let enant_mg = 0.5 * racemic_dose_mg * f_rel;
    let hep = match hepatic {
        HepaticImpairment::Severe => 5.8 / 10.4,
        HepaticImpairment::MildModerate => 0.85,
        HepaticImpairment::None => 1.0,
    };

    let cl_r = 0.320 * bw075 * hep;
    let ke_r = (LN_2 / 139.2) * hep;
    let r = ((enant_mg * 1e3) / cl_r) * unit_hypoexponential_kernel(&[0.135, ke_r], tau_hours);

    let cl_s = 24.0 * bw075;
    let ke_s = LN_2 / 22.0;
    let s = ((enant_mg * 1e3) / cl_s) * unit_hypoexponential_kernel(&[0.45, ke_s], tau_hours);

    BicalutamideEnantiomers {
        active_r_ng_ml: r,
        inactive_s_ng_ml: s,
    }
}

pub fn evaluate_bicalutamide_event_ng_ml(
    ev: &DoseEvent,
    t_hours: f64,
    bw_scale_075: f64,
    hepatic: HepaticImpairment,
) -> BicalutamideEnantiomers {
    if ev.compound != CompoundId::BICA || ev.dose_mg <= 0.0 {
        return BicalutamideEnantiomers::default();
    }
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 {
        return BicalutamideEnantiomers::default();
    }
    let f_rel = if ev.dose_mg <= 50.0 {
        1.0
    } else {
        1.0 / (1.0 + ((ev.dose_mg - 50.0) / 190.0).powf(1.15))
    };
    let enant_mg = 0.5 * ev.dose_mg * f_rel;
    let hep = match hepatic {
        HepaticImpairment::Severe => 5.8 / 10.4,
        HepaticImpairment::MildModerate => 0.85,
        HepaticImpairment::None => 1.0,
    };

    let cl_r = 0.320 * bw_scale_075 * hep;
    let ke_r = (LN_2 / 139.2) * hep;
    let r = ((enant_mg * 1e3) / cl_r) * unit_hypoexponential_kernel(&[0.135, ke_r], tau);

    let cl_s = 24.0 * bw_scale_075;
    let ke_s = LN_2 / 22.0;
    let s = ((enant_mg * 1e3) / cl_s) * unit_hypoexponential_kernel(&[0.45, ke_s], tau);

    BicalutamideEnantiomers {
        active_r_ng_ml: r,
        inactive_s_ng_ml: s,
    }
}

pub fn evaluate_spironolactone_event_ng_ml(
    ev: &DoseEvent,
    t_hours: f64,
    eff_bw_kg: f64,
    bw_scale_075: f64,
) -> SpironolactoneResult {
    if ev.compound != CompoundId::SPIRO || ev.dose_mg <= 0.0 {
        return SpironolactoneResult::default();
    }
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 {
        return SpironolactoneResult::default();
    }

    let food_mult = if ev.with_food.unwrap_or(false) {
        1.95
    } else {
        1.00
    };
    let f_base = 0.62 * food_mult;
    let f_abs = (0.50_f64 * food_mult).min(0.96);

    let ka = 1.15;
    let k_parent = LN_2 / 1.4;
    let v_parent_l = 2.81 * eff_bw_kg;
    let cl_parent_lh = k_parent * v_parent_l;

    let parent_ng_ml =
        ((ev.dose_mg * f_abs * 1e3) / cl_parent_lh) * unit_hypoexponential_kernel(&[ka, k_parent], tau);

    let k_tms = LN_2 / 13.8;
    let cl_tms_lh = k_tms * (2.18 * 70.0) * bw_scale_075;
    let dose_tms_mg = ev.dose_mg * f_base * 0.741 * (388.56 / CompoundId::SPIRO.molecular_weight());
    let tms_ng_ml = ((dose_tms_mg * 1e3) / cl_tms_lh)
        * unit_hypoexponential_kernel(&[ka, k_parent, k_tms], tau);

    let k_can = LN_2 / 16.5;
    let cl_can_lh = k_can * (2.53 * 70.0) * bw_scale_075;
    let dose_can_mg = ev.dose_mg * f_base * 0.259 * (340.46 / CompoundId::SPIRO.molecular_weight());
    let canrenone_ng_ml = ((dose_can_mg * 1e3) / cl_can_lh)
        * unit_hypoexponential_kernel(&[ka, k_parent, k_can], tau);

    let active_eq_ng_ml = 0.35 * parent_ng_ml + 1.00 * tms_ng_ml + 0.65 * canrenone_ng_ml;
    SpironolactoneResult {
        parent_ng_ml,
        tms_ng_ml,
        canrenone_ng_ml,
        active_eq_ng_ml,
    }
}

pub fn evaluate_progesterone_event(
    ev: &DoseEvent,
    t_hours: f64,
    bw_scale_075: f64,
) -> ProgesteroneResult {
    if ev.compound != CompoundId::P4 || ev.dose_mg <= 0.0 {
        return ProgesteroneResult::default();
    }
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 {
        return ProgesteroneResult::default();
    }

    let cl_sys_lh = 95.0 * bw_scale_075;
    match ev.route {
        AdministrationRoute::Sublingual => {
            let g = unit_hypoexponential_kernel(&[1.6, LN_2 / 6.5], tau);
            ProgesteroneResult {
                progesterone_ng_ml: ((ev.dose_mg * 0.08 * 1e3) / cl_sys_lh) * g,
                allopregnanolone_index: 0.15 * g,
            }
        }
        AdministrationRoute::Oral => {
            let food_mult = if ev.with_food.unwrap_or(false) {
                2.40
            } else {
                1.00
            };
            let f_oral = 0.019 * food_mult;
            let g_p4 = unit_hypoexponential_kernel(&[1.25, LN_2 / 5.8], tau);
            let p4 = ((ev.dose_mg * f_oral * 1e3) / cl_sys_lh) * g_p4;
            let allo = (ev.dose_mg / 100.0) * 12.0 * unit_hypoexponential_kernel(&[1.1, LN_2 / 4.2], tau);
            ProgesteroneResult {
                progesterone_ng_ml: p4,
                allopregnanolone_index: allo,
            }
        }
        AdministrationRoute::Rectal | AdministrationRoute::Vaginal => {
            let dose_sat = if ev.dose_mg <= 100.0 {
                1.0
            } else {
                (ev.dose_mg / 100.0).powf(-0.54)
            };
            let s_base = ev.suppository_base.unwrap_or(if ev.route == AdministrationRoute::Rectal {
                SuppositoryBase::OilSoftgelCapsule
            } else {
                SuppositoryBase::HardFatWitepsol
            });
            let (ka, t_half_h, fa) = match s_base {
                SuppositoryBase::PegMacrogol => (0.85, 7.5, 0.30),
                SuppositoryBase::HardFatWitepsol => (0.62, 9.2, 0.28),
                SuppositoryBase::CocoaButter => (0.44, 9.8, 0.26),
                SuppositoryBase::OilSoftgelCapsule => (0.52, 9.5, 0.27),
                SuppositoryBase::EmulsifyingFat => (0.28, 14.0, 0.20),
            };
            let lining = ev.mucosal_lining.unwrap_or(MucosalLiningType::NativeMucosa);
            let is_vag = ev.route == AdministrationRoute::Vaginal;

            let ka_eff = if lining == MucosalLiningType::KeratinizedLining {
                0.14
            } else if is_vag {
                ka * 0.55
            } else {
                ka
            };
            let ke_eff = LN_2 / if is_vag { (t_half_h * 1.6_f64).max(13.5) } else { t_half_h };
            let f_sys = if is_vag {
                if lining == MucosalLiningType::ColonicLining {
                    0.48
                } else {
                    0.92
                }
            } else if ev.rectal_depth == Some(RectalPlacementDepth::UpperPortal) {
                0.28
            } else {
                0.68
            };
            let f_eff = fa
                * dose_sat
                * (f_sys + (1.0 - f_sys) * 0.025)
                * if lining == MucosalLiningType::KeratinizedLining {
                    0.45
                } else {
                    1.0
                };

            let g = match ev.retention_hours {
                Some(ret) if ret > 0.0 && tau > ret => {
                    let g_at_ret = unit_hypoexponential_kernel(&[ka_eff, ke_eff], ret);
                    g_at_ret * (-ke_eff * (tau - ret)).exp()
                }
                _ => unit_hypoexponential_kernel(&[ka_eff, ke_eff], tau),
            };

            let p4 = ((ev.dose_mg * f_eff * 1e3) / cl_sys_lh) * g;
            let portal_fraction = (1.0 - f_sys) * fa * dose_sat;
            let allo = (ev.dose_mg / 100.0) * (0.35 + 11.0 * portal_fraction) * g;
            ProgesteroneResult {
                progesterone_ng_ml: p4,
                allopregnanolone_index: allo,
            }
        }
        AdministrationRoute::InjectionIm | AdministrationRoute::InjectionSc => {
            if ev.vehicle == Some(DepotVehicle::AqueousCyclodextrin) {
                let g_cd = unit_hypoexponential_kernel(&[1.85, LN_2 / 7.5], tau);
                return ProgesteroneResult {
                    progesterone_ng_ml: ((ev.dose_mg * 0.92 * 1e3) / cl_sys_lh) * g_cd,
                    allopregnanolone_index: 0.6 * g_cd,
                };
            }
            let veh_mod = ev
                .vehicle
                .map(|v| v.rate_factor_relative_to(DepotVehicle::SesameOil))
                .unwrap_or(1.0);
            let g = unit_hypoexponential_kernel(&[0.11 * veh_mod, LN_2 / 24.0], tau);
            ProgesteroneResult {
                progesterone_ng_ml: ((ev.dose_mg * 0.88 * 1e3) / cl_sys_lh) * g,
                allopregnanolone_index: 0.5 * g,
            }
        }
        _ => ProgesteroneResult::default(),
    }
}

pub fn evaluate_gnrh_peptide_event_ng_ml(ev: &DoseEvent, t_hours: f64, bw_scale_075: f64) -> f64 {
    if (ev.compound != CompoundId::LEUP && ev.compound != CompoundId::TRIP) || ev.dose_mg <= 0.0 {
        return 0.0;
    }
    let tau = t_hours - ev.time_hours;
    if tau <= 0.0 {
        return 0.0;
    }

    let is_leup = ev.compound == CompoundId::LEUP;
    let cl_peptide_lh = (if is_leup { 7.6 } else { 5.4 }) * bw_scale_075;
    let k_peptide_elim = if is_leup { LN_2 / 3.0 } else { LN_2 / 5.0 };

    let depot_days = if ev.dose_mg >= 28.0 {
        168.0
    } else if ev.dose_mg >= 10.5 {
        84.0
    } else {
        28.0
    };
    let depot_hours = depot_days * 24.0;

    let burst_bio_mass_mg = ev.dose_mg * 0.175 * (28.0 / depot_days);
    let burst_ng_ml = ((burst_bio_mass_mg * 1e3) / cl_peptide_lh)
        * unit_hypoexponential_kernel(&[0.48, k_peptide_elim], tau);

    let erosion_bio_mass_mg = ev.dose_mg * 0.305;
    let onset_gate = 1.0 / (1.0 + (-(tau - 60.0) / 16.0).exp());
    let end_gate = 1.0 / (1.0 + ((tau - depot_hours) / 36.0).exp());
    let mean_erosion_rate_mg_h = erosion_bio_mass_mg / depot_hours;
    let plateau_ng_ml = ((mean_erosion_rate_mg_h * 1e3) / cl_peptide_lh) * onset_gate * end_gate;

    let tail_ng_ml = if tau > depot_hours {
        ((mean_erosion_rate_mg_h * 1e3) / cl_peptide_lh) * 0.15 * (-(tau - depot_hours) / 72.0).exp()
    } else {
        0.0
    };

    burst_ng_ml + plateau_ng_ml + tail_ng_ml
}
