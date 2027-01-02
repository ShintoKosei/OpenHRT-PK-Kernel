# Empirical Validation Report & Epistemic Scope (`v1.2.0`)

> **Important Scope Distinction:** Passing automated software tests does **not** constitute clinical validation. Starting in `v1.2.0`, `OpenHRT-PK-Kernel` strictly separates **(A) Internal Mathematical & Synthetic Self-Consistency Verification** from **(B) External Empirical Literature Benchmarks** (`fixtures/empirical_clinical_cohorts.json`, evaluated via `openhrt-pk-kernel/validation`) and explicitly documents **(C) Unresolved Evidence Gaps & Prospective Clinical Validation Requirements**.

## 1. What Internal Unit Tests Do — and Do Not — Prove

| Test Suite | Verification Type | What Passing Proves | What Passing Does **NOT** Prove |
| :--- | :--- | :--- | :--- |
| `verify_benchmarks.mjs` (`1`), `verify_properties.mjs` | Mathematical & numerical invariants | Mass conservation ( $\int_0^\infty g_4(\tau)\,d\tau = 1.000000$ ), smooth IEEE-754 accuracy across exact rate confluence ( $k_1 = k_2 = k_3 = k_4$ ), $C^1$ body-weight floor continuity, and quantile monotonicity (`P05 <= ... <= P95`). | Whether a real human depot or mucosa follows a 3- or 4-stage first-order linear cascade. |
| `verify_benchmarks.mjs` (`6`, `7`) | Synthetic self-consistency & parameter recovery | Given synthetic blood draws generated under the kernel's own compartment structure, the 1D sensitivity-variance phase gate blocks single-trough `k1` overfitting and recovers simulated fast-absorber parameters when 2-phase draws are supplied. | Out-of-sample predictive accuracy on real patients whose true physiology deviates from structural assumptions. |
| `golden_parity.rs`, `verify_wasm.mjs`, `c_abi_smoke.c` | Cross-runtime equivalence & ABI memory safety | TypeScript, native Rust, C99 FFI, and `wasm32` produce identical floating-point outputs within `< 1e-9` relative tolerance and reject malformed FFI/WASM enum codes or `NaN` inputs fail-closed (`-1`). | Clinical safety or diagnostic suitability of any simulated hormone curve. |

## 2. Published Clinical Cohort Empirical Benchmark (`N = 19` Endpoints)

Run `node --test ts/tests/verify_empirical_validation.mjs` to reproduce all figures below directly from `fixtures/empirical_clinical_cohorts.json` using uncalibrated population-prior simulations:

### Overall Population-Prior Summary

| Metric | Value (`v1.2.0`) | Standard PBPK / PopPK Interpretation |
| :--- | ---: | :--- |
| **Evaluated Published Endpoints ($N$)** | `19` | Spanning 9 route/modality categories across 12 regulatory NDAs, SmPCs, and peer-reviewed studies |
| **Median Percentage Error (`MdPE`)** | `-5.18%` | Slight conservative negative bias (within $\pm 15\text{ percent}$ PBPK bias target) |
| **Median Absolute Percentage Error (`MdAPE`)** | `9.61%` | Typical cohort-mean point error $\approx 10\text{ percent}$ on Tier A commercial formulations |
| **Log-Space Root-Mean-Square Error (`LogRMSE`)** | `0.286` | Includes intentional cross-assay discrepancy outlier (`Prolutex` ECLIA vs LC-MS/MS) |
| **Proportion Within 2-Fold (`[0.5×, 2.0×]`)** | `94.7%` (`18 / 19`) | Standard regulatory PBPK 2-fold acceptance threshold; single failure analyzed in Section 3 |
| **50% / 90% PI Coverage on Cohort Means (`E2`)** | `100.0%` / `100.0%` | **Caveat:** Evaluated on study cohort means ($N = 10\text{–}112$), not individual patient draws (see Section 3.2) |

### Stratified Performance by Route / Modality

| Route Stratum | Endpoints ($n$) | `MdPE` (Bias) | `MdAPE` (Accuracy) | Within 2-Fold | Anchored Clinical Sources |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `injectable_oil` | `2` | `+1.1%` | `6.3%` | `100%` | TFS 24-study `EV` 5 mg IM meta-analysis; `EC` 5 mg cottonseed oil (*Depo-Estradiol*) |
| `injectable_aqueous` | `3` | `-9.1%` | `9.1%` | `67%` | Sierra-Ramírez 2011 *Cyclofem* 5 mg `EC` LC-MS/MS (`+3.2%` peak, `-9.1%` Day 7); Sator 2013 *Prolutex* `P4` ECLIA (`-65.1%`, see Section 3.1) |
| `transdermal_gel` | `3` | `+6.7%` | `12.0%` | `100%` | FDA *Divigel* NDA 022038 (`0.25`, `0.50`, `1.00 mg/day` Day-14 steady state) |
| `transdermal_spray` | `3` | `-19.5%` | `19.5%` | `100%` | EMC *Lenzetto* SmPC 11175 (`1`, `2`, `3` sprays $\times 1.53\text{ mg}$ Day-14 `Cavg`) |
| `transdermal_patch` | `1` | `-23.9%` | `23.9%` | `100%` | FDA *Climara* NDA 020375 (`100 ug/day` 7-day matrix patch `Cmax`) |
| `sublingual` | `1` | `+15.7%` | `15.7%` | `100%` | Price et al. 1997 (`1.0 mg` micronized sublingual `E2` 1 h peak) |
| `oral` | `2` | `-14.4%` | `14.4%` | `100%` | Kuhl 2005 (`1.0 mg` oral `E2`); Stanczyk LC-MS/MS (`100 mg` fasted oral `P4`) |
| `rectal_vaginal` | `1` | `-0.1%` | `0.1%` | `100%` | Lauritzen 1986 (`1.0 mg` rectal hard-fat `E2` suppository) |
| `adjunct_oral_depot` | `3` | `-1.5%` | `4.8%` | `100%` | HPRA *Androcur* `100 mg` & *Diane-35* `2 mg` oral `CPA`; FDA *Lupron* `7.5 mg` Week-4 plateau |

## 3. Candid Discrepancy Analysis & Known Limitations

### 3.1 Parenteral Progesterone Assay Divergence (*Prolutex* `25 mg` SC `P4-HPβCD`)

In `prolutex_25mg_sc_hpbcd_immunoassay_sator2013`, Sator et al. (2013) reported an electrochemiluminescence immunoassay (ECLIA) `Cmax` of `57.84 ng/mL` following a single `25 mg` subcutaneous aqueous `P4-HPβCD` injection, whereas `OpenHRT-PK-Kernel` predicts `20.21 ng/mL` (`PE = -65.1%`, outside the 2-fold band). This gap stems from two factors:
1. **LC-MS/MS Systemic Clearance Calibration vs. Direct Immunoassay Cross-Reactivity:** The kernel's systemic progesterone clearance is calibrated to modern **LC-MS/MS** plasma progesterone levels, whereas direct unextracted serum immunoassays exhibit substantial cross-reactivity with conjugated `5α`- and `5β`-reduced pregnane metabolites and higher early distribution peaks.
2. **Rapid Capillary Absorption before Venous Equilibrium:** Aqueous `HPβCD` inclusion complexes dissociate instantaneously upon subcutaneous dilution, creating a sharp pre-distribution arterial/capillary transient (`Tmax = 0.5–1.0 h`) steeper than a standard 1-compartment distribution volume approximates.

### 3.2 Why `100%` Cohort-Mean `PICP` Does Not Prove Individual Interval Calibration

`computePredictionIntervals` propagates **individual-level** inter-occasion and inter-individual variance ( $\Omega_r$ + $\sigma_{\text{intra}}$ ). Because a clinical study's published mean or geometric mean averages across $N = 10\text{–}112$ participants, its standard error shrinks by $1 / \sqrt{N}$ , causing almost all published cohort means to fall well inside an individual's `50%` (`[P25, P75]`) and `90%` (`[P05, P95]`) prediction bands. Verifying whether real patients' blood draws hit the `50%` band `~50%` of the time and the `90%` band `~90%` of the time requires **individual-level longitudinal patient data**, not study summary means.

### 3.3 Unvalidated Mechanistic Priors (`Tier D` in `openhrt-pk-kernel/provenance`)

The following compounded/non-standard formulations have **zero published human clinical PK trials** and are flagged as `tier_d_mechanistic_prior` (`uncertaintyInflationFactor = 1.45`):
- **Compounded low-melting-point `EEn` (`Tm = 94–96 °C`) and `EV` microcrystalline aqueous suspensions:** Modeled from Noyes-Whitney particle dissolution scaling; real-world recrystallization habit, Ostwald ripening, and surfactant oiling-out can shift `Cmax` by `> 2–3×`.
- **Polysorbate-80 (Tween-80) / PG micellar aqueous dispersions:** The `55%` Day-1 breakup burst / `45%` precipitated tail split is a mechanistic biopharmaceutic prior.
- **High-concentration (`> 0.15% w/w`) unenhanced hydroalcoholic gels:** The flash-evaporation crystallization crust penalty depends strongly on ambient humidity, skin rubbing time, and carbomer neutralization grade.
- **Post-operative neovaginal linings (`keratinized_lining`, `colonic_lining`):** Modeled from histological barrier thickness and mesenteric portal drainage fractions without controlled human steroid PK trials.

### 3.4 Scope of Coordinate-MAP Calibration (`calibratePersonalPK`)

- Calibrates **serum estradiol (`estradiol_pg_ml`) only** across 8 isolated `E2` route buckets (`e2_injection_oil`, `e2_injection_aqueous`, `e2_pellet`, `e2_patch`, `e2_gel`, `e2_oral`, `e2_sublingual`, `e2_suppository`); non-estradiol compounds (`T`, `P4`, `CPA`, `BICA`, `SPIRO`, `FIN`, `DUT`, `LEUP`, `TRIP`) remain at body-weight/hepatic-adjusted population priors.
- Uses coordinate-wise Student-t (`ν = 4`) MAP optimization gated by 1D log-sensitivity variance $\text{Var}(\partial \ln C / \partial \ln k_1) \ge 0.08$ across draws separated by $\ge 10\text{ h}$ , paired with local curvature approximation for posterior uncertainty — **not** full multi-analyte MCMC physiological Bayesian inference.
