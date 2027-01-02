//! Zero-dependency WebAssembly export shim (`--features wasm`).
//!
//! Exports 8-byte-aligned linear-memory allocator/deallocator (`openhrt_wasm_alloc`,
//! `openhrt_wasm_free`) safe for `Float64Array` views, plus flat `f64` entrypoints for
//! multi-drug simulation and prediction intervals, all guarded by `std::panic::catch_unwind`.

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

fn decode_compound(code: u32) -> CompoundId {
    match code {
        0 => CompoundId::E2,
        1 => CompoundId::EB,
        2 => CompoundId::EV,
        3 => CompoundId::EC,
        4 => CompoundId::EEn,
        5 => CompoundId::EU,
        6 => CompoundId::T,
        7 => CompoundId::TC,
        8 => CompoundId::TE,
        9 => CompoundId::TU,
        10 => CompoundId::CPA,
        11 => CompoundId::BICA,
        12 => CompoundId::SPIRO,
        13 => CompoundId::P4,
        14 => CompoundId::FIN,
        15 => CompoundId::DUT,
        16 => CompoundId::LEUP,
        17 => CompoundId::TRIP,
        _ => CompoundId::E2,
    }
}

fn decode_route(code: u32) -> AdministrationRoute {
    match code {
        0 => AdministrationRoute::InjectionIm,
        1 => AdministrationRoute::InjectionSc,
        2 => AdministrationRoute::Oral,
        3 => AdministrationRoute::Sublingual,
        4 => AdministrationRoute::Buccal,
        5 => AdministrationRoute::TransdermalGel,
        6 => AdministrationRoute::TransdermalPatch,
        7 => AdministrationRoute::PatchRemove,
        8 => AdministrationRoute::SubcutaneousPellet,
        9 => AdministrationRoute::Rectal,
        10 => AdministrationRoute::Vaginal,
        11 => AdministrationRoute::Nasal,
        _ => AdministrationRoute::Oral,
    }
}

fn decode_events_flat(events: &[f64], event_count: usize) -> Vec<DoseEvent> {
    let mut out = Vec::with_capacity(event_count);
    for i in 0..event_count {
        let row = &events[i * WASM_EVENT_STRIDE..(i + 1) * WASM_EVENT_STRIDE];
        let mut ev = DoseEvent::new(
            format!("w_{i}"),
            row[0],
            decode_compound(row[1] as u32),
            decode_route(row[2] as u32),
            row[3],
        );
        ev.vehicle = match row[4] as u32 {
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
            _ => None,
        };
        ev.injection_site = match row[5] as u32 {
            1 => Some(InjectionSite::Gluteal),
            2 => Some(InjectionSite::VastusLateralis),
            3 => Some(InjectionSite::Deltoid),
            4 => Some(InjectionSite::AbdominalSc),
            _ => None,
        };
        if row[6] > 0.0 {
            ev.area_cm2 = Some(row[6]);
        }
        ev.skin_site = match row[7] as u32 {
            1 => Some(SkinApplicationSite::Forearm),
            2 => Some(SkinApplicationSite::Abdomen),
            3 => Some(SkinApplicationSite::Thigh),
            4 => Some(SkinApplicationSite::Axilla),
            5 => Some(SkinApplicationSite::ScrotalGenital),
            _ => None,
        };
        if row[8] > 0.0 {
            ev.patch_release_ug_per_day = Some(row[8]);
        }
        ev.with_food = match row[9] as i32 {
            0 => Some(false),
            1 => Some(true),
            _ => None,
        };
        // v1.1.0 compounded formulation fields (indices 10..17; 0 = unset)
        if row[10] > 0.0 {
            ev.concentration_mg_ml = Some(row[10]);
        }
        if row[11] > 0.0 {
            ev.crystal_particle_um = Some(row[11]);
        }
        if row[12] > 0.0 {
            ev.gel_concentration_pct = Some(row[12]);
        }
        if row[13] > 0.0 {
            ev.retention_hours = Some(row[13]);
        }
        ev.transdermal_base = match row[14] as u32 {
            1 => Some(TransdermalVehicleBase::HydroalcoholicCarbomer),
            2 => Some(TransdermalVehicleBase::PropyleneGlycolGel),
            3 => Some(TransdermalVehicleBase::IpmEnhancedGel),
            4 => Some(TransdermalVehicleBase::TerpeneOleicGel),
            5 => Some(TransdermalVehicleBase::TranscutolGel),
            6 => Some(TransdermalVehicleBase::CreamEmulsion),
            7 => Some(TransdermalVehicleBase::OctisalateSpray),
            _ => None,
        };
        ev.suppository_base = match row[15] as u32 {
            1 => Some(SuppositoryBase::HardFatWitepsol),
            2 => Some(SuppositoryBase::CocoaButter),
            3 => Some(SuppositoryBase::EmulsifyingFat),
            4 => Some(SuppositoryBase::OilSoftgelCapsule),
            5 => Some(SuppositoryBase::PegMacrogol),
            _ => None,
        };
        ev.rectal_depth = match row[16] as u32 {
            1 => Some(RectalPlacementDepth::LowerMiddle),
            2 => Some(RectalPlacementDepth::UpperPortal),
            _ => None,
        };
        ev.mucosal_lining = match row[17] as u32 {
            1 => Some(MucosalLiningType::NativeMucosa),
            2 => Some(MucosalLiningType::KeratinizedLining),
            3 => Some(MucosalLiningType::ColonicLining),
            _ => None,
        };
        out.push(ev);
    }
    out
}

fn decode_profile_flat(p: &[f64]) -> PatientProfile {
    PatientProfile {
        body_weight_kg: p[0],
        age_years: None,
        albumin_g_l: if p[1] > 0.0 { Some(p[1]) } else { Some(43.0) },
        baseline_shbg_nmol_l: if p[2] > 0.0 { Some(p[2]) } else { Some(45.0) },
        endogenous_e2_pg_ml: Some(p[3].max(0.0)),
        endogenous_t_ng_dl: Some(p[4].max(0.0)),
        hepatic_impairment: match p[5] as u32 {
            1 => HepaticImpairment::MildModerate,
            2 => HepaticImpairment::Severe,
            _ => HepaticImpairment::None,
        },
    }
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
    {
        return OPENHRT_ERR_INVALID_INPUT;
    }
    catch_unwind(AssertUnwindSafe(|| {
        let events_slice = if event_count == 0 {
            &[]
        } else {
            core::slice::from_raw_parts(events_f64_ptr, event_count * WASM_EVENT_STRIDE)
        };
        let profile_slice = core::slice::from_raw_parts(profile_f64_ptr, WASM_PROFILE_LEN);
        let events = decode_events_flat(events_slice, event_count);
        let profile = decode_profile_flat(profile_slice);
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
    {
        return OPENHRT_ERR_INVALID_INPUT;
    }
    catch_unwind(AssertUnwindSafe(|| {
        let events_slice = if event_count == 0 {
            &[]
        } else {
            core::slice::from_raw_parts(events_f64_ptr, event_count * WASM_EVENT_STRIDE)
        };
        let profile_slice = core::slice::from_raw_parts(profile_f64_ptr, WASM_PROFILE_LEN);
        let events = decode_events_flat(events_slice, event_count);
        let profile = decode_profile_flat(profile_slice);
        let summary = compute_prediction_intervals(
            &events,
            &profile,
            &PredictionIntervalOptions {
                start_time_hours: Some(start_h),
                end_time_hours: Some(end_h),
                max_grid_steps: Some(600),
                method: if method == 0 {
                    UncertaintyEngineMethod::UnscentedUt
                } else {
                    UncertaintyEngineMethod::QuasiMonteCarlo
                },
                qmc_sample_count: if qmc_samples > 0 {
                    Some(qmc_samples as usize)
                } else {
                    None
                },
                calibration: None,
                target_window_pg_ml: [100.0, 200.0],
                supraphysiologic_threshold_pg_ml: 300.0,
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
            openhrt_wasm_simulate_flat(events.as_ptr(), 1, profile.as_ptr(), 0.0, 168.0, out.as_mut_ptr(), 512)
        };
        assert!(n > 0);
        let n_pi = unsafe {
            openhrt_wasm_prediction_intervals_flat(events.as_ptr(), 1, profile.as_ptr(), 0.0, 168.0, 0, 64, out.as_mut_ptr(), 512)
        };
        assert!(n_pi > 0);
    }
}
