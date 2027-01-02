# OpenHRT-PK-Kernel

[简体中文](./README.md) | **English**

Zero-dependency, multi-drug, multi-route, and compounded-formulation hormone pharmacokinetic/pharmacodynamic (PK/PD), 4-tier parameter evidence provenance (`EvidenceTier` A–D), multi-ligand SHBG equilibrium, prior-regularized 8-route coordinate-MAP estradiol calibration (with 1D sensitivity-variance phase gating), and Unscented / Halton Quasi-Monte Carlo approximate prediction interval kernel in **TypeScript** and **Rust** (`cdylib` / `staticlib` / `wasm32`).

> **⚠️ Clinical Scope & Epistemic Disclaimer (Important):**
> 1. **Experimental Research & Educational Modeling Kernel:** `openhrt-pk-kernel` is an **experimental biopharmaceutic and pharmacokinetic modeling library** built for research, curve visualization, and software integration. It is **NOT** a medical device and has **NOT** undergone prospective clinical cohort validation for autonomous clinical dosing or prescription decisions.
> 2. **Serum PK Trajectories ≠ Clinical Outcomes:** Simulated curves represent systemic plasma/serum concentration estimates only. Tissue-level exposure, androgen/estrogen receptor sensitivity, physical feminization or masculinization outcomes, and individual adverse-event risks (thromboembolism, hepatotoxicity, meningioma) cannot be reduced to serum hormone numbers alone.
> 3. **Executable Applicability Bounds & 4-Tier Evidence Provenance (`v1.2.0+`):** Every mechanism in `openhrt-pk-kernel/provenance` carries an `EvidenceTier` (`Tier A`–`D`, classifying literature source provenance *within* `validatedBounds` rather than guaranteeing individual accuracy). Out-of-bounds doses, concentrations, spread areas, or crystal sizes automatically downgrade `Tier A / B` to `tier_c_indirect_literature`, and every `SimulationSummary.provenance` embeds active-dose tier share percentages automatically.

## ✨ Architectural Foundations

| Subsystem | Formulation | Structural Problem Solved |
| :--- | :--- | :--- |
| **Hypoexponential Transit Kernel** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$ with $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | Eliminates artificial `10×` `kClearInjection` rescaling and `> 100%` mass-conservation bugs while unifying systemic plasma clearance `CL` across all routes. |
| **Singularity-Free Divided Differences** | Symmetrized `sinhc` + 20-term Hermite-Genocchi homogeneous symmetric polynomial series on the n-simplex | Smooth IEEE-754 double precision across exact rate confluence ( $k_1 = k_2 = k_3 = k_4$ ), eliminating `1e-9` partial-fraction cancellation. |
| **Oil Depots, 3-Mode Aqueous Physics & Vial Concentration** | 8 oil vehicles (`castor`, `olive`, `cottonseed`, `sesame`, `grapeseed`, `peanut_sunflower`, `mct`, `ethyl_oleate`), `concentrationMgMl` driving $V = D / C$ & Minto 1997 $A / V \propto V^{-0.22}$ , Kalicharan 2016 52 h co-solvent washout, and 3 distinct aqueous mechanisms | Separates solid microcrystalline suspensions (`EB` *Agofollin* 16–21 d outlasting `EB` oil 4–6 d; low-MP `EEn` particle-size $d_{50}$ sensitivity [Tier D prior]) from water-clear cyclodextrin solutions (`HPβCD` 1–2.5 h IV-like spike, zero depot) and Tween-80 micellar dispersions [Tier D]. |
| **Transdermal Enhancers & Flash-Crystallization Physics** | 7 transdermal bases (`hydroalcoholic_carbomer`, `propylene_glycol_gel`, `ipm_enhanced_gel`, `terpene_oleic_gel`, `transcutol_gel`, `cream_emulsion`, `octisalate_spray`), `> 0.15% w/w` flash-evaporation crystallization crust penalty [Tier D], Järvinen 1997 optimal density (`~0.005 mg/cm²`), Premoli 2005 genital permeability (`4.8×`), and FDA NDA 022038 wash/sunscreen modifiers | Models crystal-crust bioavailability loss on high-strength (`0.5%–1.0%`) unenhanced ethanol gels, lower peak flux on o/w creams (*VersaBase*, Tier B human skin IVPT), and `~0.36×` per-mg exogenous exposure on metered octisalate sprays (*Lenzetto*). |
| **Rectal & Mucosal Suppository Biopharmaceutics** | 5 suppository bases (`peg_macrogol`, `hard_fat_witepsol`, `cocoa_butter`, `oil_softgel_capsule`, `emulsifying_fat`), Lauritzen 1986 & Mircioiu 1998 sub-linear mucosal saturation, de Boer 1982 lower/middle caval bypass vs upper-rectal portal drainage (`rectalDepth`), `mucosalLining` [Tier D], and `retentionHours` expulsion truncation | Models systemic `E2` and `P4` suppositories (`1 mg` rectal Witepsol `E2` peaking at `611–622 pg/mL @ 2.9 h`, `E2:E1 ≈ 4.8`), portal first-pass loss upon deep migration, and early expulsion truncation. |
| **Multi-Ligand Steroid Binding** | 1D safeguarded Newton-bisection solving simultaneous `E2 + T + DHT` equilibrium across `SHBG + Albumin` (Vermeulen 1999) + damped SHBG-MCR clearance protection | Captures androgen competitive displacement of E2 from SHBG and stronger hepatic SHBG induction under oral or upper-rectal portal first-pass estrogen exposure. |
| **Clinically Grounded Adjuncts & RK4 Subsystems** | CPA biphasic fat depot + bile-micelle adaptive $k_a$ ; stereoselective `(R)/(S)` Bicalutamide; CES1 `7α-TMS` + `Canrenone` Spironolactone (`+95%` fed boost); LC-MS/MS Progesterone (including *Prolutex* `HPβCD` aqueous SC/IM) + Allopregnanolone index; RK4 Finasteride suicide enzyme turnover, Dutasteride Michaelis-Menten elimination, and GnRHa PLGA burst-lag-erosion + HPG flare | Fixes 6–8× legacy RIA oral progesterone inflation, 1985 fluorometric canrenone-only assumptions, low-dose CPA peak underestimation, and 5α-reductase PK/PD decoupling. |
| **Prior-Regularized 8-Route Coordinate-MAP Calibration (`E2`)** | Student-t (`ν = 4`) IRLS coordinate-MAP across 8 isolated `E2` route buckets, Cirrincione 2022 immunoassay bias matrix, biotin guard, draw-time slope variance $(\sigma_t \frac{d\ln C}{dt})^2$ , and 1D log-sensitivity variance gate $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1}) \ge 0.08$ | Prevents cross-route calibration leakage and avoids fitting unidentifiable absorption rate scales (`k1`) from single trough-only estradiol draws. |
| **Epistemic-Coupled Prediction Intervals (UT & Halton QMC)** | Orthogonal log-variance decomposition $\sigma_{\text{total}}^2 = \sigma_{\text{IIV}}^2 + \sigma_{\text{epi}}(\text{tier})^2 + \sigma_{\text{oob}}^2$ propagated via `(2L + 1)` Unscented Transform (`< 5 ms`) or deterministic Halton Quasi-Monte Carlo (`[P05..P95]`) | Pinches uncertainty at observed blood-draw phases while widening bands monotonically across Tier B/C/D and out-of-bounds extrapolations (`1.02×` median predicted-to-published `%CV` ratio). |

## 🏷️ v1.2.0 4-Tier Parameter Evidence Provenance

`openhrt-pk-kernel/provenance` (and Rust `openhrt_pk_kernel::provenance`) classifies every active mechanism on a `DoseEvent` or regimen into four explicit tiers:

- **`tier_a_human_pk`:** Direct human clinical PK studies, FDA NDA Clinical Pharmacology Reviews, or SmPC multi-point curves (standard sesame/castor oil `EV`/`EC`, *Cyclofem* `EC` aqueous suspension, *Divigel* PG gel, *Lenzetto* spray, *Climara* patch, Lauritzen rectal `E2`, `CPA`/`BICA`/`SPIRO`/`FIN`/`DUT`/`LEUP`).
- **`tier_b_animal_or_ivpt`:** In vivo animal depot disappearance (Larsen 2009 porcine depot $t_{1/2}$: MCT 14 d vs Castor 20 d vs Sesame 23 d) or excised human skin Franz-cell IVPT (*VersaBase* o/w cream, IPM/terpene enhancers).
- **`tier_c_indirect_literature`:** Indirect biopharmaceutic equation derivation from adjacent clinical references (`40–50 mg/mL` micro-volume Minto $V^{-0.22}$ scaling, *Agofollin* `EB` particle-size scaling, `PEG` pessaries, de Boer rectal venous drainage split).
- **`tier_d_mechanistic_prior`:** Pure mechanistic or histological priors lacking human/animal PK trials (compounded aqueous `EEn` suspensions, Tween-80 micellar dispersions, `> 0.15%` unenhanced alcohol-gel flash-crystallization crusting, post-operative `keratinized_lining` / `colonic_lining`).

## 🔬 Quickstart (TypeScript / Rust)

### Install

```bash
# Bun / npm
bun add openhrt-pk-kernel
# or
npm install openhrt-pk-kernel
```

```toml
# Rust (Cargo.toml)
[dependencies]
openhrt-pk-kernel = "1.2.0"
```

### Presets, Guardrails, Provenance & Coordinate-MAP Calibration

```ts
import {
  simulateMultiDrugPK,
  calibratePersonalPK,
  computePredictionIntervals,
  applyFormulationPreset,
  inspectDoseEventGuardrails,
  evaluateDoseEventProvenance,
  type DoseEvent,
  type PatientProfile,
} from 'openhrt-pk-kernel';

const profile: PatientProfile = {
  bodyWeightKg: 62,
  ageYears: 25,
  baselineShbgNmolL: 48,
  endogenousTNgDl: 420,
};

const eenMct = applyFormulationPreset(
  { id: 'een-wk1', timeHours: 0, compound: 'EEn', route: 'injection_sc', doseMg: 4.5 },
  'inj_oil_mct_compounded_40',
);

// Inspect pre-submit bilingual UX warnings and machine-readable evidence provenance (tier_c_indirect_literature)
const guardrails = inspectDoseEventGuardrails(eenMct);
const provenance = evaluateDoseEventProvenance(eenMct);

const events: DoseEvent[] = [eenMct];
const summary = simulateMultiDrugPK(events, profile, { startTimeHours: 0, endTimeHours: 168 });

// Prior-regularized 8-route coordinate-MAP E2 calibration with 1D sensitivity-variance phase gate
const calibration = calibratePersonalPK(
  events,
  [{ id: 'lab-1', timeHours: 143.5, analyte: 'estradiol_pg_ml', measuredValue: 158, assay: 'roche_elecsys_iii' }],
  profile,
);

// Approximate 50% ([P25, P75]) and 90% ([P05, P95]) prediction intervals
const bands = computePredictionIntervals(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
  method: 'quasi_monte_carlo',
  qmcSampleCount: 128,
  calibration,
});
```

## 🔌 Subpaths, Fail-Closed C-FFI / JNI / Swift & WebAssembly

- **Subpath Exports:**
  - `openhrt-pk-kernel/presets`: 18 appearance-disambiguated presets, compound-specific `resolvePresetEvidenceTier(presetId, compound)` (*Cyclofem* `EC` Tier A vs *Agofollin* `EB` Tier C; *Prolutex* `P4` Tier A vs estrogen `HPβCD` Tier C), and 9 bilingual guardrails.
  - `openhrt-pk-kernel/provenance`: 28-record registry with executable `validatedBounds` (auto-downgrading out-of-bounds Tier A/B to Tier C) + embedded `SimulationSummary.provenance` active-dose tier shares.
  - `openhrt-pk-kernel/validation`: 19 summary clinical endpoints + 12-study, 69-point full time-series Leave-One-Study-Out (`LOSO`) cross-validation (`fixtures/golden_clinical_timeseries.json`), proper log-space **Winkler Interval Scores** (`S_0.50` / `S_0.10`), epistemic variance sensitivity sweeps, and `evaluateIndividualCohortValidation`.
  - `openhrt-pk-kernel/adapters`: Lossless importers for `Oyama`, `Kira`, `Featherline`, and `HRT-Recorder`.
- **Fail-Closed C-FFI, JNI & WASM Validation:** [`include/openhrt_pk.h`](./include/openhrt_pk.h), `rust/src/ffi.rs`, `rust/src/wasm.rs`, and `bindings/android/src/main/cpp/openhrt_jni.c` strictly reject every out-of-range enum discriminant, `NaN` / `±Infinity`, negative dose, invalid co-solvent sum (`> 1.0`), float-to-integer truncation, or inverted time window with `OPENHRT_ERR_INVALID_INPUT` (`-1`) — **zero silent fallback to oral `E2`**.
- **5-Runtime Shared Golden Parity (`< 1e-9` across TS == Rust == WASM == Swift 6 == Kotlin JNI):** Enforced on every PR in Zero-Mac `ubuntu-latest` CI alongside `#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]` zero-unwrap Rust hardening; see [`bindings/README.md`](./bindings/README.md).

## 🔐 Verification & External Empirical Validation Suite

```bash
npm install
npm run typecheck
npm test

# Native Rust, C-FFI, Provenance & WebAssembly tests
cargo test --manifest-path rust/Cargo.toml --all-features
```

- **External Empirical Validation Report (19 published endpoints & known discrepancies):** [`docs/VALIDATION_REPORT.md`](./docs/VALIDATION_REPORT.md)
- **Clinical Pharmacology Anchors:** [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md)
- **Compounded Biopharmaceutics Spec:** [`docs/COMPOUNDED_BIOPHARMACEUTICS.md`](./docs/COMPOUNDED_BIOPHARMACEUTICS.md)
- **Release History:** [`CHANGELOG.md`](./CHANGELOG.md)

## License

Dual-licensed under **MIT OR Apache-2.0**.
