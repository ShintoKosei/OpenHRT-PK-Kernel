# OpenHRT-PK-Kernel

[简体中文](./README.md) | **English**

Zero-dependency, multi-drug, and multi-route hormone pharmacokinetic/pharmacodynamic (PK/PD), multi-ligand SHBG equilibrium, Fisher-gated Bayesian calibration, and Unscented / Halton Quasi-Monte Carlo prediction interval kernel in **TypeScript** and **Rust** (`cdylib` / `staticlib` / `wasm32`).

> **Scope:** `openhrt-pk-kernel` is a pure mathematical and clinical pharmacology reference engine with zero UI dependencies, engineered for embedding into Web, Tauri, iOS/watchOS (Swift C-FFI), and Android (Kotlin/JNI) applications.

## ✨ Architectural Foundations

| Subsystem | Formulation | Structural Problem Solved |
| :--- | :--- | :--- |
| **Hypoexponential Transit Kernel** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$ with $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | Eliminates artificial $10\times$ `kClearInjection` rescaling and $>100\%$ mass-conservation bugs while unifying systemic plasma clearance $CL$ across all routes. |
| **Singularity-Free Divided Differences** | Symmetrized $\text{sinhc}$ + 20-term Hermite-Genocchi homogeneous symmetric polynomial series on the $n$-simplex | Smooth IEEE-754 double precision across exact rate confluence ($k_1 = k_2 = k_3 = k_4$), eliminating `1e-9` partial-fraction cancellation. |
| **Vehicle & Depot Physics** | Explicit viscosity table (`castor`, `sesame`, `cottonseed`, `peanut`, `mct`, `aqueous_microcrystal`), Kalicharan 2016 co-solvent washout, site perfusion, Minto 1997 $A/V \propto V^{-0.22}$ | Captures spikier MCT oil release, 36–48 h Cyclofem microcrystalline EC peaks vs 96 h oil peaks, and gluteal vs deltoid vs subcutaneous kinetics. |
| **Transdermal Gel Surface Physics** | Järvinen 1997 optimal surface density ($\sim 0.005\text{ mg/cm}^2$), Premoli 2005 scrotal permeability ($4.8\times$), FDA NDA 022038 wash-off ($-27\%$ at $0.5\text{ h}$) & chemical sunscreen enhancer ($+25\%$) | Activates `areaCm2` rather than discarding it, and fixes sign-inverted topical sunscreen modifiers. |
| **Multi-Ligand Steroid Binding** | 1D safeguarded Newton-bisection solving simultaneous `E2 + T + DHT` equilibrium across `SHBG + Albumin` (Vermeulen 1999) + damped SHBG-MCR clearance protection | Captures androgen competitive displacement of E2 from SHBG and 4-fold stronger hepatic SHBG induction under oral first-pass estrogen exposure. |
| **Clinically Grounded Adjuncts & RK4 Subsystems** | CPA biphasic fat depot + bile-micelle adaptive $k_a$; stereoselective `(R)/(S)` Bicalutamide; CES1 `7α-TMS` + `Canrenone` Spironolactone (`+95%` fed boost); LC-MS/MS Progesterone + Allopregnanolone index; RK4 Finasteride suicide enzyme turnover, Dutasteride Michaelis-Menten elimination, and GnRHa PLGA burst-lag-erosion + HPG flare | Fixes 6–8x legacy RIA oral progesterone inflation, 1985 fluorometric canrenone-only assumptions, low-dose CPA peak underestimation, and 5α-reductase PK/PD decoupling. |
| **Fisher-Gated 7-Route Bayesian MAP** | Student-t ($\nu=4$) IRLS MAP across 7 isolated route buckets, Cirrincione 2022 immunoassay bias matrix, biotin guard, draw-time slope variance $(\sigma_t \frac{d\ln C}{dt})^2$, and $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1})$ identifiability gate | Prevents cross-route calibration leakage and eliminates the $-70\%$ peak underestimation trap when calibrating fast absorbers on trough-only labs. |
| **UT & Halton QMC Prediction Intervals** | `(2L + 1)` Cholesky sigma-point Unscented Transform (`< 5 ms`) and deterministic Halton low-discrepancy Quasi-Monte Carlo (`[P05, P25, P50, P75, P95]`) with conditional trough-pinned posterior covariance | Propagates true inter-individual ($\Omega_r$) and residual ($\sigma_{\text{intra}}$) dispersion, pinching tightly at verified blood-draw phases while exposing unobserved peak risk. |

## 📦 Supported Compounds & Routes

- **Estrogens:** `E2` ($17\beta$-estradiol / hemihydrate), `EB`, `EV`, `EC` (oil & microcrystalline aqueous), `EEn`, `EU` across `injection_im`, `injection_sc`, `oral`, `sublingual`, `buccal`, `transdermal_gel`, `transdermal_patch` (`patch_remove`), and `subcutaneous_pellet`.
- **Androgens:** `T`, `TC`, `TE`, `TU` (IM castor depot & oral lymphatic Erlang-3 + lag) across `injection_im`, `injection_sc`, `oral`, `transdermal_gel`, `transdermal_patch`, `nasal`, and `subcutaneous_pellet`.
- **Anti-Androgens, Progestogens & HPG/5α-R Modulators:**
  - `CPA` (Cyproterone acetate: oral micronized & IM oil depot + EMA 3 g / 10 g cumulative meningioma risk tiers)
  - `BICA` (Bicalutamide: 50:50 racemic split into active `(R)` & inactive `(S)` + $>50\text{ mg}$ GI saturation)
  - `SPIRO` (Spironolactone: parent $\to$ `7α-TMS` [74.1%] + `Canrenone` [25.9%] + fed multiplier)
  - `P4` (Micronized progesterone: LC-MS/MS `oral`, `sublingual`, `rectal`, `vaginal`, `injection_im` + first-pass neurosteroid index)
  - `FIN` (Finasteride: plasma PK + irreversible Type-II 5α-reductase turnover ODE)
  - `DUT` (Dutasteride: parallel linear + Michaelis-Menten saturable elimination + dual Type I/II 5α-reductase ODE)
  - `LEUP` & `TRIP` (Leuprorelin & Triptorelin: triphasic PLGA microsphere release + pituitary flare-to-castrate receptor ODE)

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
openhrt-pk-kernel = "1.0"
```

### Import

```ts
// Ecosystem adapters subpath
import {
  importOyamaJson,
  importKiraJson,
  importFeatherlineJson,
  importHrtRecorderJson,
} from 'openhrt-pk-kernel/adapters';
```

```ts
import {
  simulateMultiDrugPK,
  calibratePersonalPK,
  computePredictionIntervals,
  type DoseEvent,
  type PatientProfile,
} from 'openhrt-pk-kernel';

const profile: PatientProfile = {
  bodyWeightKg: 62,
  ageYears: 25,
  baselineShbgNmolL: 48,
  endogenousTNgDl: 420,
};

const events: DoseEvent[] = [
  {
    id: 'ev-wk1',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'mct_oil',
    injectionSite: 'deltoid',
    injectionVolumeMl: 0.25,
  },
  {
    id: 'cpa-d1',
    timeHours: 0,
    compound: 'CPA',
    route: 'oral',
    doseMg: 12.5,
  },
  {
    id: 'p4-rectal',
    timeHours: 12,
    compound: 'P4',
    route: 'rectal',
    doseMg: 100,
  },
];

// 1. Deterministic multi-drug PK/PD + 3-ligand SHBG simulation
const summary = simulateMultiDrugPK(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
});

// 2. Assay-aware, Fisher-phase-gated 7-route Bayesian MAP calibration
const calibration = calibratePersonalPK(
  events,
  [
    {
      id: 'lab-1',
      timeHours: 167.5,
      analyte: 'estradiol_pg_ml',
      measuredValue: 78,
      assay: 'roche_elecsys_iii',
    },
  ],
  profile,
);

// 3. 50% ([P25, P75]) and 90% ([P05, P95]) individual prediction intervals
const bands = computePredictionIntervals(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
  method: 'quasi_monte_carlo', // or 'unscented_ut' for < 5ms 120fps chart scrubbing
  qmcSampleCount: 128,
  calibration,
});
```

## 🔌 Ecosystem Adapters, C-FFI & WebAssembly

- **Lossless Importers (Zero UI / Crypto Coupling):** Import from `openhrt-pk-kernel/adapters` (and Rust `openhrt_pk_kernel::adapters`) for `Oyama`, `Kira` (preserving `gelModel` and aqueous EC), `Featherline` (`HRTBKP1` inner JSON), and `HRT-Recorder` (`PKSharedCatalog` active-equivalent mg reverse-converted to raw ester mg via `MOLECULAR_WEIGHTS`).
- **C-FFI Header:** [`include/openhrt_pk.h`](./include/openhrt_pk.h) uses fixed-width C primitives only, with every `extern "C"` entrypoint wrapped in `std::panic::catch_unwind` and returning explicit status codes (`OPENHRT_OK`, `OPENHRT_ERR_INVALID_INPUT`, `OPENHRT_ERR_PANIC`).
- **Zero-Dependency WebAssembly:** Build with `--features wasm` for `wasm32-unknown-unknown`, exporting 8-byte-aligned linear-memory allocation (`openhrt_wasm_alloc` / `openhrt_wasm_free`) and flat `f64` simulation/PI entrypoints:

```bash
cargo build --manifest-path rust/Cargo.toml --target wasm32-unknown-unknown --features wasm --release
```

## 🔐 Verification & Clinical Benchmark Suite

Run strict TypeScript verification and all 7 clinical pharmacology & numerical invariant suites:

```bash
npm install
npm run typecheck
npm test
```

Build and test the zero-dependency Rust / C-FFI / WebAssembly core:

```bash
cargo test --manifest-path rust/Cargo.toml --all-features
cargo build --manifest-path rust/Cargo.toml --release
```

See [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md) for full mathematical derivations, peer-reviewed clinical trial benchmarks, and progesterone endocrinology references.

## License

Dual-licensed under **MIT OR Apache-2.0** at your option.
