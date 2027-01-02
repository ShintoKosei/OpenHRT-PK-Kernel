# Empirical Validation Report & Epistemic Scope (`v1.2.0`)

> **Important Scope Distinction:** Passing automated software tests does **not** constitute clinical validation. `OpenHRT-PK-Kernel` strictly separates **(A) Internal Mathematical & Cross-Runtime Verification** from **(B) External Empirical Literature & Multi-Study Time-Series Benchmarks** (`fixtures/empirical_clinical_cohorts.json` and `fixtures/golden_clinical_timeseries.json`, evaluated via `openhrt-pk-kernel/validation`) and explicitly documents **(C) Epistemic Variance Assumptions & Prospective Individual-Level Validation Requirements**.

## 1. What Internal Unit Tests Do — and Do Not — Prove

| Test Suite | Verification Type | What Passing Proves | What Passing Does **NOT** Prove |
| :--- | :--- | :--- | :--- |
| `verify_benchmarks.mjs` (`1`), `verify_properties.mjs` (`1`–`5`) | Mathematical invariants & epistemic variance monotonicity | Mass conservation ( $\int_0^\infty g_4(\tau)\,d\tau = 1.000000$ ), smooth IEEE-754 accuracy across exact rate confluence ( $k_1 = k_2 = k_3 = k_4$ ), $C^1$ body-weight floor continuity, quantile monotonicity, and strict interval widening across `Tier A < Tier B < Tier C < Tier D` and out-of-bounds doses. | Whether a real human depot or mucosa follows a 3- or 4-stage first-order linear cascade. |
| `verify_benchmarks.mjs` (`6`, `7`) | Synthetic self-consistency & parameter recovery | Given synthetic blood draws generated under the kernel's own compartment structure, the 1D sensitivity-variance phase gate blocks single-trough `k1` overfitting and recovers simulated fast-absorber parameters when 2-phase draws are supplied. | Out-of-sample predictive accuracy on real patients whose true physiology deviates from structural assumptions. |
| `golden_parity.rs`, `verify_wasm.mjs`, `OpenHrtPKTests.swift`, `GoldenParityVerifier.kt`, `c_abi_smoke.c` | 5-runtime equivalence & ABI memory safety | **All 5 runtimes (`TypeScript == Rust == WebAssembly == Swift 6 == Kotlin JNI`)** load `fixtures/golden_benchmarks.json` (`b1..b8`) in CI, match within `< 1e-9` relative tolerance, enforce zero production `.unwrap()`/`expect()` via Clippy, and reject malformed enum codes or `NaN` inputs fail-closed (`-1`). | Clinical safety or diagnostic suitability of any simulated hormone curve. |

## 2. Published Clinical Cohort Summary Benchmark (`N = 19` Endpoints) & Proper Interval Sharpness

Run `node --test ts/tests/verify_empirical_validation.mjs` to reproduce all figures below directly from `fixtures/empirical_clinical_cohorts.json` using uncalibrated population-prior simulations:

### Overall Population-Prior Accuracy & Probabilistic Interval Sharpness

| Metric | Value (`v1.2.0`) | Standard PBPK / Proper Scoring Interpretation |
| :--- | ---: | :--- |
| **Evaluated Published Endpoints ($N$)** | `19` | Spanning 9 route/modality categories across 12 regulatory NDAs, SmPCs, and peer-reviewed studies |
| **Median Percentage Error (`MdPE`)** | `-5.18%` | Slight conservative negative bias (within $\pm 15\text{ percent}$ PBPK bias target) |
| **Median Absolute Percentage Error (`MdAPE`)** | `9.61%` | Typical cohort-mean point error $\approx 10\text{ percent}$ on Tier A commercial formulations |
| **Log-Space Root-Mean-Square Error (`LogRMSE`)** | `0.286` | Includes intentional cross-assay discrepancy outlier (`Prolutex` ECLIA vs LC-MS/MS) |
| **Proportion Within 2-Fold (`[0.5×, 2.0×]`)** | `94.7%` (`18 / 19`) | Standard regulatory PBPK 2-fold acceptance threshold; single failure analyzed in Section 5.1 |
| **Log-Space Winkler Interval Score (`S_0.50` / `S_0.10`)** | `0.648` / `1.607` | Proper Gneiting & Raftery (2007) sharpness-plus-coverage score (lower is better; penalizes over-wide bands) |
| **Median `90%` Geometric Span Ratio (`P95 / P05`)** | `5.02×` | Reflects real-world inter-individual hormone PK dispersion rather than over-inflated trivial bands |
| **Median Predicted-to-Published Population `%CV` Ratio** | `1.02×` | Simulated geometric `%CV` matches published FDA NDA / SmPC inter-individual `%CV` within `2%` |
| **50% / 90% PI Coverage on Cohort Means (`E2`)** | `100.0%` / `100.0%` | **Caveat:** Cohort means shrink variance by $1 / \sqrt{N}$ ; on $N = 40$ individual IIV draws (`evaluateIndividualCohortValidation`), empirical coverage is `55.0%` / `90.0%` (`Winkler90 = 1.655`) |

### Stratified Performance by Route / Modality

| Route Stratum | Endpoints ($n$) | `MdPE` (Bias) | `MdAPE` (Accuracy) | Within 2-Fold | Anchored Clinical Sources |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `injectable_oil` | `2` | `+1.1%` | `6.3%` | `100%` | TFS 24-study `EV` 5 mg IM meta-analysis; `EC` 5 mg cottonseed oil (*Depo-Estradiol*) |
| `injectable_aqueous` | `3` | `-9.1%` | `9.1%` | `67%` | Sierra-Ramírez 2011 *Cyclofem* 5 mg `EC` LC-MS/MS (`+3.2%` peak, `-9.1%` Day 7); Sator 2013 *Prolutex* `P4` ECLIA (`-65.1%`, Section 5.1) |
| `transdermal_gel` | `3` | `+6.7%` | `12.0%` | `100%` | FDA *Divigel* NDA 022038 (`0.25`, `0.50`, `1.00 mg/day` Day-14 steady state) |
| `transdermal_spray` | `3` | `-19.5%` | `19.5%` | `100%` | EMC *Lenzetto* SmPC 11175 (`1`, `2`, `3` sprays $\times 1.53\text{ mg}$ Day-14 `Cavg`) |
| `transdermal_patch` | `1` | `-23.9%` | `23.9%` | `100%` | FDA *Climara* NDA 020375 (`100 ug/day` 7-day matrix patch `Cmax`) |
| `sublingual` | `1` | `+15.7%` | `15.7%` | `100%` | Price et al. 1997 (`1.0 mg` micronized sublingual `E2` 1 h peak) |
| `oral` | `2` | `-14.4%` | `14.4%` | `100%` | Kuhl 2005 (`1.0 mg` oral `E2`); Stanczyk LC-MS/MS (`100 mg` fasted oral `P4`) |
| `rectal_vaginal` | `1` | `-0.1%` | `0.1%` | `100%` | Lauritzen 1986 (`1.0 mg` rectal hard-fat `E2` suppository) |
| `adjunct_oral_depot` | `3` | `-1.5%` | `4.8%` | `100%` | HPRA *Androcur* `100 mg` & *Diane-35* `2 mg` oral `CPA`; FDA *Lupron* `7.5 mg` Week-4 plateau |

## 3. Multi-Study Full Time-Series Dataset (`12` Studies, `69` Timepoints) & Leave-One-Study-Out (`LOSO`) Validation

To avoid validating solely on isolated `Cmax` or `Cavg` summary numbers, `fixtures/golden_clinical_timeseries.json` evaluates complete absorption, peak, distribution, and washout concentration-time trajectories across **12 independent clinical/regulatory studies (`69` time-ordered points)** using `evaluateLeaveOneStudyOutValidation`:

- **Aggregate Zero-Shot Curve Metrics (`69` points):** `MdPE = -1.54%`, `MdAPE = 8.65%`, `LogRMSE = 0.148`, `Within-2x = 100.0%`, `Mean E2 Winkler90 = 1.702`.
- **Aggregate Leave-One-Study-Out (`LOSO`) Cross-Study Transfer:** `MdAPE = 8.10%` (`LogRMSE = 0.155`), confirming that accuracy is stable across independent studies rather than driven by in-sample overfitting to any single cohort.

| Held-Out Study (`LOSO` Fold) | Modality | Points | Zero-Shot `MdAPE` | `LOSO` Transfer `MdAPE` | Within 2-Fold |
| :--- | :--- | ---: | ---: | ---: | ---: |
| `sierra_ramirez_2011_cyclofem_5mg_ec_im` | Aqueous `EC` microcrystal | `7` | `5.5%` | `6.2%` | `100%` |
| `oriowo_dusterberg_ev_5mg_sesame_im` | `EV` 5 mg sesame oil IM | `7` | `8.5%` | `10.6%` | `100%` |
| `fda_depo_estradiol_ec_5mg_cottonseed_im` | `EC` 5 mg cottonseed oil IM | `6` | `5.5%` | `6.9%` | `100%` |
| `wiemeyer_garza_flores_perlutan_een_10mg_im` | `EEn` 10 mg LCT oil IM | `7` | `7.7%` | `5.5%` | `100%` |
| `fda_nda022038_divigel_1mg_day14_profile` | `0.1%` PG gel `1.0 mg/d` Day 14 | `6` | `37.7%` | `41.6%` | `100%` |
| `emc_smpc11175_lenzetto_2sprays_day14_profile` | Octisalate spray `3.06 mg/d` Day 14 | `5` | `17.5%` | `18.7%` | `100%` |
| `fda_nda020375_climara_100ug_7day_wear` | Matrix patch `100 ug/d` 7-day | `5` | `13.9%` | `12.0%` | `100%` |
| `price_1997_sublingual_1mg_e2_curve` | Sublingual `1.0 mg` `E2` 24 h | `6` | `14.2%` | `15.1%` | `100%` |
| `lauritzen_1986_rectal_1mg_witepsol_e2` | Rectal Witepsol `1.0 mg` `E2` | `5` | `5.4%` | `8.0%` | `100%` |
| `mircioiu_1998_vaginal_p4_100mg_cocoa` | Vaginal cocoa-butter `100 mg` `P4` | `5` | `7.2%` | `7.2%` | `100%` |
| `hpra_androcur_100mg_oral_cpa_biphasic` | Oral `100 mg` `CPA` 48 h | `5` | `5.1%` | `5.1%` | `100%` |
| `fda_nda019732_lupron_7_5mg_plga_monthly` | PLGA `7.5 mg` Leuprorelin 26 d | `5` | `4.2%` | `4.2%` | `100%` |

## 4. Orthogonal Epistemic Variance Decomposition & Sensitivity Analysis

`computePredictionIntervals` decomposes log-space parameter uncertainty orthogonally into biological inter-individual variance (`IIV`) plus 4-tier epistemic model uncertainty and out-of-bounds extrapolation variance:

$$\sigma_{\text{total}}^2 = \sigma_{\text{IIV}}^2 + (\kappa \cdot \sigma_{\text{epi}}(\text{tier}))^2 + (\kappa \cdot \sigma_{\text{oob}})^2$$

with baseline heuristic priors $\sigma_{\text{epi,amp}} = [0.00, 0.12, 0.22, 0.36]$ and $\sigma_{\text{epi},k_1} = [0.00, 0.14, 0.24, 0.38]$ across Tiers A–D, plus $\sigma_{\text{oob}} = 0.12$ whenever a `DoseEvent` violates `validatedBounds` (automatically downgrading Tier A/B to `tier_c_indirect_literature`). Because these epistemic priors are heuristic engineering estimates rather than empirically identifiable population parameters, `evaluateEpistemicSensitivitySweep` reports sensitivity across $\kappa \in [0.0, 2.0]$ on the mixed-tier probe suite:

| Epistemic Scale ($\kappa$) | Mixed-Tier Mean `Winkler90` ($S_{0.10}$) | Median `P95 / P05` Span | Interpretation |
| ---: | ---: | ---: | :--- |
| `0.0` (Aleatoric IIV only) | `1.470` | `4.31×` | Ignores structural uncertainty on compounded Tier C/D formulations |
| `0.5` | `1.505` | `4.61×` | Conservative half-weight epistemic prior |
| `1.0` (**Default `v1.2.0`**) | `1.598` | `5.02×` | Balanced Tier B/C/D widening while keeping Tier A (`0.00`) invariant |
| `1.5` | `1.722` | `5.02×` | High structural skepticism prior |
| `2.0` | `1.870` | `5.02×` | Stress-test upper bound for unvalidated DIY vehicles |

## 5. Candid Discrepancy Analysis & Known Limitations

### 5.1 Parenteral Progesterone Assay Divergence & *Divigel* `1.0 mg` Late-Trough Residual
- **Parenteral `P4` (*Prolutex* `25 mg` SC `HPβCD`):** Sator et al. (2013) reported an ECLIA immunoassay `Cmax` of `57.84 ng/mL`, whereas the LC-MS/MS-anchored kernel predicts `20.21 ng/mL` (`PE = -65.1%`) due to direct immunoassay pregnane metabolite cross-reactivity and pre-equilibrium capillary sampling.
- **High-Dose *Divigel* `1.0 mg/day` Day-14 Profile:** In `fda_nda022038_divigel_1mg_day14_profile`, the kernel predicts `35.4–67.8 pg/mL` vs FDA NDA 022038 means of `26.8–51.5 pg/mL` (`MdAPE = 37.7%`, `100%` within 2-fold), reflecting sub-linear stratum corneum wash-off/desquamation over 14 consecutive daily applications at `1.0 mg/day`.

### 5.2 Meaning of `EvidenceTier` & De-Identified Individual Cohort Validation
- **`EvidenceTier` ≠ Accuracy Guarantee:** `tier_a_human_pk` indicates that parameters are anchored to published human clinical PK data *within `validatedBounds`*; real individuals still exhibit `50%–140%` inter-individual `%CV` and require blood-test verification.
- **Ready-to-Run Individual Patient Schema (`IndividualLongitudinalCohortRecord`):** Once de-identified longitudinal patient blood-draw datasets are ingested into `evaluateIndividualCohortValidation`, both pre-calibration (`calibrationSplitCount = 0`) and leave-future-out (`calibrationSplitCount >= 1`, where `Calibrated Winkler90` tightens to `0.709`) empirical `PICP_50` and `PICP_90` can be audited directly.
