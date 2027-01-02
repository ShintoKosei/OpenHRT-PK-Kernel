//! Zero-dependency WebAssembly export shim (`--features wasm`).
//!
//! Exports 8-byte-aligned linear-memory allocator/deallocator (`openhrt_wasm_alloc`,
//! `openhrt_wasm_free`) safe for `Float64Array` views, plus flat `f64` entrypoints for
//! multi-drug simulation and prediction intervals. All entrypoints enforce fail-closed
//! integer/domain validation (`OPENHRT_ERR_INVALID_INPUT`) with zero saturating float-to-int
//! casts or silent enum fallbacks, and are guarded by `std::panic::catch_unwind`.

use std::alloc::{alloc_zeroed, dealloc, Layout};
use std::panic::{catch_unwind, AssertUnwindSafe};

pub use crate::ffi::{
    openhrt_eval_bicalutamide_ng_ml, openhrt_eval_cpa_oral_ng_ml, openhrt_halton_sequence,
    openhrt_hypoexp4_conc, openhrt_inv_standard_normal_cdf, openhrt_lognormal_band_from_moments,
    openhrt_solve_steroid_binding, OPENHRT_ERR_INVALID_INPUT, OPENHRT_ERR_PANIC,
};
use crate::uncertainty::compute_prediction_intervals;
use crate::{
    simulate_multi_drug_pk, AdministrationRoute, CompoundId, DepotVehicle, DoseEvent,
    HepaticImpairment, InjectionSite, MucosalLiningType, PatientProfile,
    PredictionIntervalOptions, RectalPlacementDepth, SimulationOptions, SkinApplicationSite,
    SuppositoryBase, TransdermalVehicleBase, UncertaintyEngineMethod,
};

const WASM_EVENT_STRIDE: usize = 18;
const WASM_PROFILE_LEN: usize = 6;
const WASM_OUT_STRIDE: usize = 6;

/// Allocates an 8-byte-aligned zeroed region in WASM linear memory (safe for `Float64Array`).
#[no_mangle]
pub extern "C" fn openhrt_wasm_alloc(byte_len: usize) -> *mut u8 {
    catch_unwind(|| {
        let size = byte_len.max(8);
        let Ok(layout) = Layout::from_size_align(size, 8) else {
            return core::ptr::null_mut();
        };
        unsafe { alloc_zeroed(layout) }
    })
    .unwrap_or(core::ptr::null_mut())
}

/// Frees a region previously allocated by `openhrt_wasm_alloc` with the same `byte_len`.
///
/// # Safety
/// `ptr` must have been returned by `openhrt_wasm_alloc(byte_len)` and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn openhrt_wasm_free(ptr: *mut u8, byte_len: usize) {
    let _ = catch_unwind(AssertUnwindSafe(|| {
        if ptr.is_null() {
            return;
        }
        let size = byte_len.max(8);
        if let Ok(layout) = Layout::from_size_align(size, 8) {
            dealloc(ptr, layout);
        }
    }));
}

#[inline]
fn decode_u32_code(val: f64, max_inclusive: u32) -> Result<u32, i32> {
    if !val.is_finite() || val < 0.0 || val.fract() != 0.0 || val > (max_inclusive as f64) {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    Ok(val as u32)
}

#[inline]
fn decode_optional_nonneg(val: f64, max_bound: f64) -> Result<Option<f64>, i32> {
    if !val.is_finite() || val < 0.0 || val > max_bound {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if val > 0.0 {
        Ok(Some(val))
    } else {
        Ok(None)
    }
}

#[inline]
fn decode_food_tristate(val: f64) -> Result<Option<bool>, i32> {
    if !val.is_finite() || val.fract() != 0.0 {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if val == -1.0 {
        Ok(None)
    } else if val == 0.0 {
        Ok(Some(false))
    } else if val == 1.0 {
        Ok(Some(true))
    } else {
        Err(OPENHRT_ERR_INVALID_INPUT)
    }
}

fn decode_compound(val: f64) -> Result<CompoundId, i32> {
    match decode_u32_code(val, 17)? {
        0 => Ok(CompoundId::E2),
        1 => Ok(CompoundId::EB),
        2 => Ok(CompoundId::EV),
        3 => Ok(CompoundId::EC),
        4 => Ok(CompoundId::EEn),
        5 => Ok(CompoundId::EU),
        6 => Ok(CompoundId::T),
        7 => Ok(CompoundId::TC),
        8 => Ok(CompoundId::TE),
        9 => Ok(CompoundId::TU),
        10 => Ok(CompoundId::CPA),
        11 => Ok(CompoundId::BICA),
        12 => Ok(CompoundId::SPIRO),
        13 => Ok(CompoundId::P4),
        14 => Ok(CompoundId::FIN),
        15 => Ok(CompoundId::DUT),
        16 => Ok(CompoundId::LEUP),
        17 => Ok(CompoundId::TRIP),
        _ => Err(OPENHRT_ERR_INVALID_INPUT),
    }
}

fn decode_route(val: f64) -> Result<AdministrationRoute, i32> {
    match decode_u32_code(val, 11)? {
        0 => Ok(AdministrationRoute::InjectionIm),
        1 => Ok(AdministrationRoute::InjectionSc),
        2 => Ok(AdministrationRoute::Oral),
        3 => Ok(AdministrationRoute::Sublingual),
        4 => Ok(AdministrationRoute::Buccal),
        5 => Ok(AdministrationRoute::TransdermalGel),
        6 => Ok(AdministrationRoute::TransdermalPatch),
        7 => Ok(AdministrationRoute::PatchRemove),
        8 => Ok(AdministrationRoute::SubcutaneousPellet),
        9 => Ok(AdministrationRoute::Rectal),
        10 => Ok(AdministrationRoute::Vaginal),
        11 => Ok(AdministrationRoute::Nasal),
        _ => Err(OPENHRT_ERR_INVALID_INPUT),
    }
}

fn decode_events_flat(events: &[f64], event_count: usize) -> Result<Vec<DoseEvent>, i32> {
    let mut out = Vec::with_capacity(event_count);
    for i in 0..event_count {
        let row = &events[i * WASM_EVENT_STRIDE..(i + 1) * WASM_EVENT_STRIDE];
        let time_hours = row[0];
        if !time_hours.is_finite() {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }
        let compound = decode_compound(row[1])?;
        let route = decode_route(row[2])?;
        let dose_mg = row[3];
        if !dose_mg.is_finite() || dose_mg < 0.0 || dose_mg > 100_000.0 {
            return Err(OPENHRT_ERR_INVALID_INPUT);
        }

        let mut ev = DoseEvent::new(format!("w_{i}"), time_hours, compound, route, dose_mg);
        ev.vehicle = match decode_u32_code(row[4], 11)? {
            0 => None,
            1 => Some(DepotVehicle::CottonseedOil),
            2 => Some(DepotVehicle::CastorOil),
            3 => Some(DepotVehicle::PeanutSunflowerOil),
            4 => Some(DepotVehicle::MctOil),
            5 => Some(DepotVehicle::AqueousMicrocrystal),
            6 => Some(DepotVehicle::SesameOil),
            7 => Some(DepotVehicle::GrapeseedOil),
            8 => Some(DepotVehicle::OliveOil),
            9 => Some(DepotVehicle::EthylOleate),
            10 => Some(DepotVehicle::AqueousCyclodextrin),
            11 => Some(DepotVehicle::AqueousMicellarEmulsion),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.injection_site = match decode_u32_code(row[5], 4)? {
            0 => None,
            1 => Some(InjectionSite::Gluteal),
            2 => Some(InjectionSite::VastusLateralis),
            3 => Some(InjectionSite::Deltoid),
            4 => Some(InjectionSite::AbdominalSc),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.area_cm2 = decode_optional_nonneg(row[6], 20_000.0)?;
        ev.skin_site = match decode_u32_code(row[7], 5)? {
            0 => None,
            1 => Some(SkinApplicationSite::Forearm),
            2 => Some(SkinApplicationSite::Abdomen),
            3 => Some(SkinApplicationSite::Thigh),
            4 => Some(SkinApplicationSite::Axilla),
            5 => Some(SkinApplicationSite::ScrotalGenital),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.patch_release_ug_per_day = decode_optional_nonneg(row[8], 50_000.0)?;
        ev.with_food = decode_food_tristate(row[9])?;

        // v1.1+ compounded formulation fields (indices 10..17; 0 = unset)
        ev.concentration_mg_ml = decode_optional_nonneg(row[10], 1000.0)?;
        ev.crystal_particle_um = decode_optional_nonneg(row[11], 2000.0)?;
        ev.gel_concentration_pct = decode_optional_nonneg(row[12], 100.0)?;
        ev.retention_hours = decode_optional_nonneg(row[13], 10_000.0)?;
        ev.transdermal_base = match decode_u32_code(row[14], 7)? {
            0 => None,
            1 => Some(TransdermalVehicleBase::HydroalcoholicCarbomer),
            2 => Some(TransdermalVehicleBase::PropyleneGlycolGel),
            3 => Some(TransdermalVehicleBase::IpmEnhancedGel),
            4 => Some(TransdermalVehicleBase::TerpeneOleicGel),
            5 => Some(TransdermalVehicleBase::TranscutolGel),
            6 => Some(TransdermalVehicleBase::CreamEmulsion),
            7 => Some(TransdermalVehicleBase::OctisalateSpray),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.suppository_base = match decode_u32_code(row[15], 5)? {
            0 => None,
            1 => Some(SuppositoryBase::HardFatWitepsol),
            2 => Some(SuppositoryBase::CocoaButter),
            3 => Some(SuppositoryBase::EmulsifyingFat),
            4 => Some(SuppositoryBase::OilSoftgelCapsule),
            5 => Some(SuppositoryBase::PegMacrogol),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.rectal_depth = match decode_u32_code(row[16], 2)? {
            0 => None,
            1 => Some(RectalPlacementDepth::LowerMiddle),
            2 => Some(RectalPlacementDepth::UpperPortal),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        ev.mucosal_lining = match decode_u32_code(row[17], 3)? {
            0 => None,
            1 => Some(MucosalLiningType::NativeMucosa),
            2 => Some(MucosalLiningType::KeratinizedLining),
            3 => Some(MucosalLiningType::ColonicLining),
            _ => return Err(OPENHRT_ERR_INVALID_INPUT),
        };
        out.push(ev);
    }
    Ok(out)
}

fn decode_profile_flat(p: &[f64]) -> Result<PatientProfile, i32> {
    if !p[0].is_finite() || p[0] <= 0.0 || p[0] > 500.0 {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    let albumin_opt = decode_optional_nonneg(p[1], 120.0)?;
    let shbg_opt = decode_optional_nonneg(p[2], 1000.0)?;
    if !p[3].is_finite() || p[3] < 0.0 || p[3] > 10_000.0 {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    if !p[4].is_finite() || p[4] < 0.0 || p[4] > 10_000.0 {
        return Err(OPENHRT_ERR_INVALID_INPUT);
    }
    let hepatic_impairment = match decode_u32_code(p[5], 2)? {
        0 => HepaticImpairment::None,
        1 => HepaticImpairment::MildModerate,
        2 => HepaticImpairment::Severe,
        _ => return Err(OPENHRT_ERR_INVALID_INPUT),
    };
    Ok(PatientProfile {
        body_weight_kg: p[0],
        age_years: None,
        albumin_g_l: Some(albumin_opt.unwrap_or(43.0)),
        baseline_shbg_nmol_l: Some(shbg_opt.unwrap_or(45.0)),
        endogenous_e2_pg_ml: Some(p[3]),
        endogenous_t_ng_dl: Some(p[4]),
        hepatic_impairment,
    })
}

/// Runs multi-drug simulation over flat `f64` linear-memory buffers.
/// Returns number of points written (`>= 0`), or negative error code on invalid input / panic.
///
/// # Safety
/// Pointer arguments must be valid for their declared element counts.
#[no_mangle]
pub unsafe extern "C" fn openhrt_wasm_simulate_flat(
    events_f64_ptr: *const f64,
    event_count: usize,
    profile_f64_ptr: *const f64,
    start_h: f64,
    end_h: f64,
    out_f64_ptr: *mut f64,
    max_points: usize,
) -> i32 {
    if (event_count > 0 && events_f64_ptr.is_null())
        || profile_f64_ptr.is_null()
        || (max_points > 0 && out_f64_ptr.is_null())
        || !start_h.is_finite()
        || !end_h.is_finite()
        || end_h < start_h
    {
        return OPENHRT_ERR_INVALID_INPUT;
    }
    catch_unwind(AssertUnwindSafe(|| {
        let Some(total_event_elems) = event_count.checked_mul(WASM_EVENT_STRIDE) else {
            return OPENHRT_ERR_INVALID_INPUT;
        };
        let events_slice = if event_count == 0 {
            &[]
        } else {
            core::slice::from_raw_parts(events_f64_ptr, total_event_elems)
        };
        let profile_slice = core::slice::from_raw_parts(profile_f64_ptr, WASM_PROFILE_LEN);
        let events = match decode_events_flat(events_slice, event_count) {
            Ok(ev) => ev,
            Err(code) => return code,
        };
        let profile = match decode_profile_flat(profile_slice) {
            Ok(pr) => pr,
            Err(code) => return code,
        };
        let summary = simulate_multi_drug_pk(
            &events,
            &profile,
            &SimulationOptions {
                start_time_hours: Some(start_h),
                end_time_hours: Some(end_h),
                max_grid_steps: Some(3000),
                calibration: None,
            },
        );
        let n = summary.timeline.len().min(max_points);
        if n > 0 {
            let out = core::slice::from_raw_parts_mut(out_f64_ptr, n * WASM_OUT_STRIDE);
            for (i, pt) in summary.timeline.iter().take(n).enumerate() {
                let row = &mut out[i * WASM_OUT_STRIDE..(i + 1) * WASM_OUT_STRIDE];
                row[0] = pt.time_hours;
                row[1] = pt.estradiol_pg_ml;
                row[2] = pt.free_estradiol_pg_ml;
                row[3] = pt.testosterone_ng_dl;
                row[4] = pt.cpa_ng_ml;
                row[5] = pt.progesterone_ng_ml;
            }
        }
        n as i32
    }))
    .unwrap_or(OPENHRT_ERR_PANIC)
}

/// Runs prediction intervals over flat `f64` linear-memory buffers.
/// Returns number of points written (`>= 0`), or negative error code on invalid input / panic.
///
/// # Safety
/// Pointer arguments must be valid for their declared element counts.
#[no_mangle]
pub unsafe extern "C" fn openhrt_wasm_prediction_intervals_flat(
    events_f64_ptr: *const f64,
    event_count: usize,
    profile_f64_ptr: *const f64,
    start_h: f64,
    end_h: f64,
    method: u32,
    qmc_samples: u32,
    out_f64_ptr: *mut f64,
    max_points: usize,
) -> i32 {
    if (event_count > 0 && events_f64_ptr.is_null())
        || profile_f64_ptr.is_null()
        || (max_points > 0 && out_f64_ptr.is_null())
        || !start_h.is_finite()
        || !end_h.is_finite()
        || end_h < start_h
    {
        return OPENHRT_ERR_INVALID_INPUT;
    }
    let engine_method = match method {
        0 => UncertaintyEngineMethod::UnscentedUt,
        1 => UncertaintyEngineMethod::QuasiMonteCarlo,
        _ => return OPENHRT_ERR_INVALID_INPUT,
    };
    catch_unwind(AssertUnwindSafe(|| {
        let Some(total_event_elems) = event_count.checked_mul(WASM_EVENT_STRIDE) else {
            return OPENHRT_ERR_INVALID_INPUT;
        };
        let events_slice = if event_count == 0 {
            &[]
        } else {
            core::slice::from_raw_parts(events_f64_ptr, total_event_elems)
        };
        let profile_slice = core::slice::from_raw_parts(profile_f64_ptr, WASM_PROFILE_LEN);
        let events = match decode_events_flat(events_slice, event_count) {
            Ok(ev) => ev,
            Err(code) => return code,
        };
        let profile = match decode_profile_flat(profile_slice) {
            Ok(pr) => pr,
            Err(code) => return code,
        };
        let summary = compute_prediction_intervals(
            &events,
            &profile,
            &PredictionIntervalOptions {
                start_time_hours: Some(start_h),
                end_time_hours: Some(end_h),
                max_grid_steps: Some(600),
                method: engine_method,
                qmc_sample_count: if qmc_samples > 0 {
                    Some(qmc_samples as usize)
                } else {
                    None
                },
                calibration: None,
                target_window_pg_ml: [100.0, 200.0],
                supraphysiologic_threshold_pg_ml: 300.0,
                epistemic_variance_scale: None,
            },
        );
        let n = summary.points.len().min(max_points);
        if n > 0 {
            let out = core::slice::from_raw_parts_mut(out_f64_ptr, n * WASM_OUT_STRIDE);
            for (i, pt) in summary.points.iter().take(n).enumerate() {
                let row = &mut out[i * WASM_OUT_STRIDE..(i + 1) * WASM_OUT_STRIDE];
                row[0] = pt.time_hours;
                row[1] = pt.p05_pg_ml;
                row[2] = pt.p25_pg_ml;
                row[3] = pt.p50_pg_ml;
                row[4] = pt.p75_pg_ml;
                row[5] = pt.p95_pg_ml;
            }
        }
        n as i32
    }))
    .unwrap_or(OPENHRT_ERR_PANIC)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_alloc_and_flat_entrypoints_work() {
        let ptr = openhrt_wasm_alloc(160);
        assert!(!ptr.is_null());
        assert_eq!((ptr as usize) % 8, 0);
        unsafe {
            openhrt_wasm_free(ptr, 160);
        }

        let events: [f64; 18] = [
            0.0, 2.0, 0.0, 5.0, 6.0, 0.0, 0.0, 0.0, 0.0, -1.0,
            0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
        ];
        let profile: [f64; 6] = [70.0, 43.0, 45.0, 0.0, 0.0, 0.0];
        let mut out = vec![0.0_f64; 512 * 6];
        let n = unsafe {
            openhrt_wasm_simulate_flat(
                events.as_ptr(),
                1,
                profile.as_ptr(),
                0.0,
                168.0,
                out.as_mut_ptr(),
                512,
            )
        };
        assert!(n > 0);
        let n_pi = unsafe {
            openhrt_wasm_prediction_intervals_flat(
                events.as_ptr(),
                1,
                profile.as_ptr(),
                0.0,
                168.0,
                0,
                64,
                out.as_mut_ptr(),
                512,
            )
        };
        assert!(n_pi > 0);
    }

    #[test]
    fn wasm_fail_closed_rejects_saturating_or_out_of_range_codes() {
        let base_ev: [f64; 18] = [
            0.0, 2.0, 0.0, 5.0, 6.0, 0.0, 0.0, 0.0, 0.0, -1.0,
            0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
        ];
        let profile: [f64; 6] = [70.0, 43.0, 45.0, 0.0, 0.0, 0.0];
        let mut out = vec![0.0_f64; 128 * 6];

        let mut bad_cases: Vec<[f64; 18]> = Vec::new();
        // Out-of-range, negative, fractional, and NaN compound/route/enum codes
        for (idx, bad_val) in [
            (1usize, 18.0),
            (1, -1.0),
            (1, 1.5),
            (1, f64::NAN),
            (2, 12.0),
            (2, -0.5),
            (3, -5.0),
            (4, 12.0),
            (5, 5.0),
            (7, 6.0),
            (9, 2.0),
            (9, 0.5),
            (12, 150.0),
            (14, 8.0),
            (15, 6.0),
            (16, 3.0),
            (17, 4.0),
        ] {
            let mut row = base_ev;
            row[idx] = bad_val;
            bad_cases.push(row);
        }

        unsafe {
            for row in &bad_cases {
                let rc = openhrt_wasm_simulate_flat(
                    row.as_ptr(),
                    1,
                    profile.as_ptr(),
                    0.0,
                    24.0,
                    out.as_mut_ptr(),
                    128,
                );
                assert_eq!(rc, OPENHRT_ERR_INVALID_INPUT);
            }

            let bad_profile: [f64; 6] = [0.0, 43.0, 45.0, 0.0, 0.0, 0.0];
            assert_eq!(
                openhrt_wasm_simulate_flat(
                    base_ev.as_ptr(),
                    1,
                    bad_profile.as_ptr(),
                    0.0,
                    24.0,
                    out.as_mut_ptr(),
                    128,
                ),
                OPENHRT_ERR_INVALID_INPUT
            );

            assert_eq!(
                openhrt_wasm_prediction_intervals_flat(
                    base_ev.as_ptr(),
                    1,
                    profile.as_ptr(),
                    0.0,
                    24.0,
                    2,
                    32,
                    out.as_mut_ptr(),
                    128,
                ),
                OPENHRT_ERR_INVALID_INPUT
            );
        }
    }
}
