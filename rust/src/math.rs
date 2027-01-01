//! Singularity-free divided differences, unit-area hypoexponential transit PDFs,
//! smooth body-weight flooring, Halton QMC sequences, and normal quantile utilities.

const FACTORIALS: [f64; 27] = [
    1.0,
    1.0,
    2.0,
    6.0,
    24.0,
    120.0,
    720.0,
    5040.0,
    40320.0,
    362880.0,
    3628800.0,
    39916800.0,
    479001600.0,
    6227020800.0,
    87178291200.0,
    1307674368000.0,
    20922789888000.0,
    355687428096000.0,
    6402373705728000.0,
    121645100408832000.0,
    2432902008176640000.0,
    51090942171709440000.0,
    1124000727777607680000.0,
    25852016738884976640000.0,
    620448401733239439360000.0,
    15511210043330985984000000.0,
    403291461126605635584000000.0,
];

/// Smooth C^1 cubic Hermite floor clamping body weight smoothly across `[45, 48]` kg.
#[inline]
pub fn smooth_weight_floor_kg(weight_kg: f64) -> f64 {
    smooth_weight_floor_kg_with(weight_kg, 45.0, 3.0)
}

/// Smooth C^1 cubic Hermite floor clamping body weight smoothly across `[floor_kg, floor_kg + blend_width]`.
#[inline]
pub fn smooth_weight_floor_kg_with(weight_kg: f64, floor_kg: f64, blend_width: f64) -> f64 {
    if weight_kg <= floor_kg {
        return floor_kg;
    }
    let upper = floor_kg + blend_width;
    if weight_kg >= upper {
        return weight_kg;
    }
    let u = (weight_kg - floor_kg) / blend_width;
    floor_kg + blend_width * (u * u * (2.0 - u))
}

/// First divided difference `D_1(a, b; tau) = (e^{-a*tau} - e^{-b*tau}) / (b - a) >= 0`.
#[inline]
pub fn exp_div_diff1(a: f64, b: f64, tau: f64) -> f64 {
    if tau <= 0.0 {
        return 0.0;
    }
    let mean = 0.5 * (a + b);
    let half_diff = 0.5 * (b - a) * tau;
    if half_diff.abs() >= 0.5 {
        return ((-a * tau).exp() - (-b * tau).exp()) / (b - a);
    }
    let z2 = half_diff * half_diff;
    let mut sinhc = 1.0;
    let mut term = 1.0;
    for k in 1..=8 {
        let denom = ((2 * k) * (2 * k + 1)) as f64;
        term *= z2 / denom;
        sinhc += term;
    }
    tau * (-mean * tau).exp() * sinhc
}

fn homogeneous_poly<const P: usize>(v: &[f64; P]) -> [f64; 21] {
    let mut h = [0.0_f64; 21];
    h[0] = 1.0;
    for &vi in v.iter() {
        for deg in 1..=20 {
            h[deg] += vi * h[deg - 1];
        }
    }
    h
}

/// Second divided difference `D_2(k1, k2, k3; tau) >= 0` (singularity-free across `k1 == k2 == k3`).
pub fn exp_div_diff2(k1: f64, k2: f64, k3: f64, tau: f64) -> f64 {
    if tau <= 0.0 {
        return 0.0;
    }
    let mut s = [k1, k2, k3];
    if s[0] > s[1] {
        s.swap(0, 1);
    }
    if s[1] > s[2] {
        s.swap(1, 2);
    }
    if s[0] > s[1] {
        s.swap(0, 1);
    }
    if (s[2] - s[0]) * tau >= 0.65 {
        return (exp_div_diff1(s[0], s[1], tau) - exp_div_diff1(s[1], s[2], tau)) / (s[2] - s[0]);
    }
    let mu = (s[0] + s[1] + s[2]) / 3.0;
    let v = [(mu - s[0]) * tau, (mu - s[1]) * tau, (mu - s[2]) * tau];
    let h = homogeneous_poly(&v);
    let mut sum = 0.0;
    for m in 0..=20 {
        sum += h[m] / FACTORIALS[m + 2];
    }
    tau * tau * (-mu * tau).exp() * sum.max(0.0)
}

/// Third divided difference `D_3(k1, k2, k3, k4; tau) >= 0` for 4-stage depot-lymph-esterase-systemic chains.
pub fn exp_div_diff3(k1: f64, k2: f64, k3: f64, k4: f64, tau: f64) -> f64 {
    if tau <= 0.0 {
        return 0.0;
    }
    let mut s = [k1, k2, k3, k4];
    s.sort_by(|a, b| a.total_cmp(b));
    if (s[3] - s[0]) * tau >= 0.85 {
        return (exp_div_diff2(s[0], s[1], s[2], tau) - exp_div_diff2(s[1], s[2], s[3], tau))
            / (s[3] - s[0]);
    }
    let mu = 0.25 * (s[0] + s[1] + s[2] + s[3]);
    let v = [
        (mu - s[0]) * tau,
        (mu - s[1]) * tau,
        (mu - s[2]) * tau,
        (mu - s[3]) * tau,
    ];
    let h = homogeneous_poly(&v);
    let mut sum = 0.0;
    for m in 0..=20 {
        sum += h[m] / FACTORIALS[m + 3];
    }
    tau * tau * tau * (-mu * tau).exp() * sum.max(0.0)
}

/// Unit-area hypoexponential transit PDF `g_n(tau | rates)` integrating to `1.0` over `[0, +inf)`.
pub fn unit_hypoexponential_kernel(rates: &[f64], tau: f64) -> f64 {
    if tau <= 0.0 || rates.is_empty() {
        return 0.0;
    }
    match rates {
        [k1] => k1 * (-k1 * tau).exp(),
        [k1, k2] => k1 * k2 * exp_div_diff1(*k1, *k2, tau),
        [k1, k2, k3] => k1 * k2 * k3 * exp_div_diff2(*k1, *k2, *k3, tau),
        [k1, k2, k3, k4] => k1 * k2 * k3 * k4 * exp_div_diff3(*k1, *k2, *k3, *k4, tau),
        _ => 0.0,
    }
}

/// Radical-inverse Halton low-discrepancy sequence in `(0, 1)` for prime `base`.
pub fn halton_sequence(index_one_based: u32, base: u32) -> f64 {
    let denom_base = base.max(2);
    let b = denom_base as f64;
    let mut f = 1.0_f64;
    let mut r = 0.0_f64;
    let mut i = index_one_based.max(1);
    while i > 0 {
        f /= b;
        r += f * ((i % denom_base) as f64);
        i /= denom_base;
    }
    r.clamp(1e-12, 1.0 - 1e-12)
}

/// Acklam's rational approximation to standard normal quantile `Phi^{-1}(p)` (`< 1.15e-9` rel error).
pub fn inverse_standard_normal_cdf(p_input: f64) -> f64 {
    let p = p_input.clamp(1e-12, 1.0 - 1e-12);
    let a1 = -3.969683028665376e1;
    let a2 = 2.209460984245205e2;
    let a3 = -2.759285104469687e2;
    let a4 = 1.383577518672690e2;
    let a5 = -3.066479806614716e1;
    let a6 = 2.506628277459239e0;

    let b1 = -5.447609879822406e1;
    let b2 = 1.615858368580409e2;
    let b3 = -1.556989798598866e2;
    let b4 = 6.680131188771972e1;
    let b5 = -1.328068155288572e1;

    let c1 = -7.784894002430293e-3;
    let c2 = -3.223964580411365e-1;
    let c3 = -2.400758277161838e0;
    let c4 = -2.549732539343734e0;
    let c5 = 4.374664141464968e0;
    let c6 = 2.938163982698783e0;

    let d1 = 7.784695709041462e-3;
    let d2 = 3.224671290700398e-1;
    let d3 = 2.445134137142996e0;
    let d4 = 3.754408661907416e0;

    let p_low = 0.02425;
    let p_high = 1.0 - p_low;

    if p < p_low {
        let q = (-2.0 * p.ln()).sqrt();
        (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6)
            / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1.0)
    } else if p <= p_high {
        let q = p - 0.5;
        let r = q * q;
        ((((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q)
            / (((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1.0)
    } else {
        let q = (-2.0 * (1.0 - p).ln()).sqrt();
        -(((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6)
            / ((((d1 * q + d2) * q + d3) * q + d4) * q + 1.0)
    }
}

/// Standard normal CDF `Phi(z)` via Abramowitz & Stegun 7.1.26 error-function approximation.
pub fn standard_normal_cdf(z: f64) -> f64 {
    let sign = if z < 0.0 { -1.0 } else { 1.0 };
    let x = z.abs() / core::f64::consts::SQRT_2;
    let t = 1.0 / (1.0 + 0.3275911 * x);
    let poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t
        + 0.254829592)
        * t;
    let erf = 1.0 - poly * (-x * x).exp();
    0.5 * (1.0 + sign * erf)
}

/// Linearly interpolated quantile on a sorted slice of values.
pub fn linear_quantile_sorted(sorted_vals: &[f64], q: f64) -> f64 {
    if sorted_vals.is_empty() {
        return 0.0;
    }
    if sorted_vals.len() == 1 {
        return sorted_vals[0];
    }
    let max_idx = (sorted_vals.len() - 1) as f64;
    let pos = (q * max_idx).clamp(0.0, max_idx);
    let lo = pos.floor() as usize;
    let hi = (lo + 1).min(sorted_vals.len() - 1);
    let frac = pos - (lo as f64);
    sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac
}
