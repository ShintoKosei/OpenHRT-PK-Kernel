//! Simultaneous 3-ligand (`E2 + T + DHT`) competitive mass-action binding to `SHBG + Albumin`
//! at 37 C (Vermeulen et al. 1999) via 1D safeguarded Newton-bisection on free `[SHBG]`.

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct MultiLigandBindingResult {
    pub free_e2_pg_ml: f64,
    pub free_e2_pct: f64,
    pub non_shbg_e2_fraction: f64,
    pub free_t_ng_dl: f64,
    pub free_t_pct: f64,
}

pub fn solve_competitive_steroid_binding(
    total_e2_pg_ml: f64,
    total_t_ng_dl: f64,
    shbg_nmol_l: f64,
    albumin_g_l: f64,
    dht_suppression_pct: f64,
) -> MultiLigandBindingResult {
    let e2_mol = total_e2_pg_ml.max(0.0) * 1e-9 / 272.38;
    let t_mol = total_t_ng_dl.max(0.0) * 1e-8 / 288.42;
    let dht_mol = t_mol * 0.085 * (1.0 - (dht_suppression_pct / 100.0).clamp(0.0, 0.98));

    let s_tot = shbg_nmol_l.max(1.0) * 1e-9;
    let alb_mol = albumin_g_l.max(20.0) / 66_500.0;

    let k_s_e2 = 0.68e9;
    let k_s_t = 1.60e9;
    let k_s_dht = 5.50e9;

    let c_alb_e2 = 1.0 + 4.21e4 * alb_mol;
    let c_alb_t = 1.0 + 4.06e4 * alb_mol;
    let c_alb_dht = 1.0 + 3.60e4 * alb_mol;

    let mut lo = 0.0;
    let mut hi = s_tot;
    let mut s = 0.5 * s_tot;

    for _ in 0..32 {
        let d_e2 = c_alb_e2 + k_s_e2 * s;
        let d_t = c_alb_t + k_s_t * s;
        let d_dht = c_alb_dht + k_s_dht * s;

        let occ_e2 = (k_s_e2 * e2_mol) / d_e2;
        let occ_t = (k_s_t * t_mol) / d_t;
        let occ_dht = (k_s_dht * dht_mol) / d_dht;

        let f_val = s * (1.0 + occ_e2 + occ_t + occ_dht) - s_tot;
        if f_val.abs() <= 1e-15 * s_tot {
            break;
        }
        if f_val < 0.0 {
            lo = s;
        } else {
            hi = s;
        }

        let df = 1.0
            + (c_alb_e2 * occ_e2) / d_e2
            + (c_alb_t * occ_t) / d_t
            + (c_alb_dht * occ_dht) / d_dht;
        let next = s - f_val / df;
        s = if next > lo && next < hi {
            next
        } else {
            0.5 * (lo + hi)
        };
    }

    let free_e2_frac = 1.0 / (c_alb_e2 + k_s_e2 * s);
    let non_shbg_e2 = c_alb_e2 * free_e2_frac;
    let free_t_frac = 1.0 / (c_alb_t + k_s_t * s);

    MultiLigandBindingResult {
        free_e2_pg_ml: total_e2_pg_ml * free_e2_frac,
        free_e2_pct: free_e2_frac * 100.0,
        non_shbg_e2_fraction: non_shbg_e2,
        free_t_ng_dl: total_t_ng_dl * free_t_frac,
        free_t_pct: free_t_frac * 100.0,
    }
}
