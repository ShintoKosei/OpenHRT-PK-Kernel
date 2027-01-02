# OpenHRT-PK-Kernel

[简体中文](./README.md) | **English**

Zero-dependency, multi-drug, multi-route, and compounded-formulation hormone pharmacokinetic/pharmacodynamic (PK/PD), multi-ligand SHBG equilibrium, Fisher-gated 8-route Bayesian calibration, and Unscented / Halton Quasi-Monte Carlo prediction interval kernel in **TypeScript** and **Rust** (`cdylib` / `staticlib` / `wasm32`).

> **Scope:** `openhrt-pk-kernel` is a pure mathematical, biopharmaceutic, and clinical pharmacology reference engine with zero UI dependencies, accompanied by a pre-submit formulation preset and bilingual safety-guardrail module (`openhrt-pk-kernel/presets`) for embedding into Web, Tauri, iOS/watchOS (Swift C-FFI), and Android (Kotlin/JNI) applications.

## ✨ Architectural Foundations

| Subsystem | Formulation | Structural Problem Solved |
| :--- | :--- | :--- |
| **Hypoexponential Transit Kernel** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$ with $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | Eliminates artificial `10×` `kClearInjection` rescaling and `> 100%` mass-conservation bugs while unifying systemic plasma clearance `CL` across all routes. |
| **Singularity-Free Divided Differences** | Symmetrized `sinhc` + 20-term Hermite-Genocchi homogeneous symmetric polynomial series on the n-simplex | Smooth IEEE-754 double precision across exact rate confluence ( $k_1 = k_2 = k_3 = k_4$ ), eliminating `1e-9` partial-fraction cancellation. |
| **Oil Depots, 3-Mode Aqueous Physics & Vial Concentration** | 8 oil vehicles (`castor`, `olive`, `cottonseed`, `sesame`, `grapeseed`, `peanut_sunflower`, `mct`, `ethyl_oleate`), `concentrationMgMl` driving $V = D / C$ & Minto 1997 $A / V \propto V^{-0.22}$ , Kalicharan 2016 52 h co-solvent washout, and 3 distinct aqueous mechanisms | Separates solid microcrystalline suspensions (`EB` *Agofollin* 16–21 d outlasting `EB` oil 4–6 d; low-MP `EEn` particle-size $d_{50}$ sensitivity) from water-clear cyclodextrin solutions (`HPβCD` 1–2.5 h IV-like spike, zero depot) and Tween-80 micellar dispersions, while modeling `50 mg/mL` micro-volume oil peaks. |
| **Transdermal Enhancers & Flash-Crystallization Physics** | 7 transdermal bases (`hydroalcoholic_carbomer`, `propylene_glycol_gel`, `ipm_enhanced_gel`, `terpene_oleic_gel`, `transcutol_gel`, `cream_emulsion`, `octisalate_spray`), `> 0.15% w/w` flash-evaporation crystallization crust penalty, Järvinen 1997 optimal density (`~0.005 mg/cm²`), Premoli 2005 genital permeability (`4.8×`), and FDA NDA 022038 wash/sunscreen modifiers | Captures 35%–58% crystal-crust bioavailability loss on high-strength (`0.5%–1.0%`) unenhanced ethanol gels, ~7× lower peak flux on o/w creams (*VersaBase*), and ~0.36× per-mg exposure on metered octisalate sprays (*Lenzetto*). |
| **Rectal & Mucosal Suppository Biopharmaceutics** | 5 suppository bases (`peg_macrogol`, `hard_fat_witepsol`, `cocoa_butter`, `oil_softgel_capsule`, `emulsifying_fat`), Lauritzen 1986 & Mircioiu 1998 sub-linear mucosal saturation, de Boer 1982 lower/middle caval bypass vs upper-rectal portal drainage (`rectalDepth`), `mucosalLining`, and `retentionHours` expulsion truncation | Models systemic `E2` and `P4` suppositories (`1 mg` rectal Witepsol `E2` peaking at `622 pg/mL @ 2.9 h`, `E2:E1 ≈ 4.8`), `> 50%` portal first-pass loss upon deep migration, and early expulsion truncation. |
| **Multi-Ligand Steroid Binding** | 1D safeguarded Newton-bisection solving simultaneous `E2 + T + DHT` equilibrium across `SHBG + Albumin` (Vermeulen 1999) + damped SHBG-MCR clearance protection | Captures androgen competitive displacement of E2 from SHBG and stronger hepatic SHBG induction under oral or upper-rectal portal first-pass estrogen exposure. |
| **Clinically Grounded Adjuncts & RK4 Subsystems** | CPA biphasic fat depot + bile-micelle adaptive $k_a$ ; stereoselective `(R)/(S)` Bicalutamide; CES1 `7α-TMS` + `Canrenone` Spironolactone (`+95%` fed boost); LC-MS/MS Progesterone (including *Prolutex* `HPβCD` aqueous SC/IM) + Allopregnanolone index; RK4 Finasteride suicide enzyme turnover, Dutasteride Michaelis-Menten elimination, and GnRHa PLGA burst-lag-erosion + HPG flare | Fixes 6–8× legacy RIA oral progesterone inflation, 1985 fluorometric canrenone-only assumptions, low-dose CPA peak underestimation, and 5α-reductase PK/PD decoupling. |
| **Fisher-Gated 8-Route Bayesian MAP** | Student-t (`ν = 4`) IRLS MAP across 8 isolated route buckets (including `e2_suppository`), Cirrincione 2022 immunoassay bias matrix, biotin guard, draw-time slope variance $(\sigma_t \frac{d\ln C}{dt})^2$ , and $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1})$ identifiability gate | Prevents cross-route calibration leakage and eliminates the `-70%` peak underestimation trap when calibrating fast absorbers (such as high-conc MCT/EO depots) on trough-only labs. |
| **UT & Halton QMC Prediction Intervals** | `(2L + 1)` Cholesky sigma-point Unscented Transform (`< 5 ms`) and deterministic Halton low-discrepancy Quasi-Monte Carlo (`[P05, P25, P50, P75, P95]`) with conditional trough-pinned posterior covariance | Propagates true inter-individual ( $\Omega_r$ ) and residual ( $\sigma_{\text{intra}}$ ) dispersion, pinching tightly at verified blood-draw phases while exposing unobserved peak risk. |

## 🧪 v1.1.0 Compounded & Non-Standard Biopharmaceutics

`DoseEvent` exposes backward-compatible optional fields paired with appearance-disambiguated presets in `openhrt-pk-kernel/presets` so host apps prevent dangerous vehicle misclassifications:

| Modality | Optional `DoseEvent` Fields | Key Enumerations & Transport Physics |
| :--- | :--- | :--- |
| **Aqueous & Oil Injectables** | `vehicle`, `concentrationMgMl`, `benzylBenzoateFraction`, `benzylAlcoholFraction`, `crystalParticleUm` | `aqueous_microcrystal` (milky solid suspension governed by Noyes-Whitney $1 / d_{50}^{0.82}$ lattice dissolution), `aqueous_cyclodextrin` (water-clear `HPβCD`/`SBEβCD` complex, **zero depot, 1–2.5 h IV-like spike**), `aqueous_micellar_emulsion` (Tween-80/PG dispersion, 55% Day-1 burst), plus 8 oil vehicles with automatic micro-volume scaling $V = D / C$ . |
| **Transdermal Gels, Creams & Sprays** | `transdermalBase`, `gelConcentrationPct`, `areaCm2`, `washAfterHours`, `coApplication` | `hydroalcoholic_carbomer` (`> 0.15%` triggers Higuchi flash-evaporation crystal-crust loss), `propylene_glycol_gel`, `ipm_enhanced_gel` (`1.55×` enhancer + anti-nucleant), `terpene_oleic_gel`, `transcutol_gel`, `cream_emulsion` (*VersaBase*), and `octisalate_spray` (*Lenzetto*). |
| **Rectal & Mucosal Suppositories** | `suppositoryBase`, `rectalDepth`, `mucosalLining`, `retentionHours` | `peg_macrogol`, `hard_fat_witepsol`, `cocoa_butter`, `oil_softgel_capsule`, `emulsifying_fat`; `lower_middle` caval bypass vs `upper_portal` hepatic drainage; `native_mucosa` / `keratinized_lining` / `colonic_lining`; `retentionHours` early expulsion truncation. |

## 📦 Supported Compounds & Routes

- **Estrogens:** `E2` (17β-estradiol / hemihydrate), `EB`, `EV`, `EC`, `EEn`, `EU` across `injection_im`, `injection_sc` (8 oil vehicles & 3 aqueous modes), `oral`, `sublingual`, `buccal`, `transdermal_gel` (gels, creams & metered sprays), `transdermal_patch` (`patch_remove`), `rectal`, `vaginal`, and `subcutaneous_pellet`.
- **Androgens:** `T`, `TC`, `TE`, `TU` (multi-oil, high-conc `concentrationMgMl`, co-solvents, aqueous microcrystals, and oral lymphatic Erlang-3 + lag) across `injection_im`, `injection_sc`, `oral`, `transdermal_gel`, `transdermal_patch`, `nasal`, and `subcutaneous_pellet`.
- **Anti-Androgens, Progestogens & HPG/5α-R Modulators:**
  - `CPA` (Cyproterone acetate: oral micronized & IM oil depot + EMA 3 g / 10 g cumulative meningioma risk tiers)
  - `BICA` (Bicalutamide: 50:50 racemic split into active `(R)` & inactive `(S)` + `> 50 mg` GI saturation)
  - `SPIRO` (Spironolactone: parent → `7α-TMS` [74.1%] + `Canrenone` [25.9%] + fed multiplier)
  - `P4` (Micronized progesterone: LC-MS/MS `oral`, `sublingual`, `rectal`, `vaginal` [5 bases + Mircioiu saturation], `injection_im`/`injection_sc` [oil & *Prolutex* `HPβCD`] + first-pass neurosteroid index)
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
openhrt-pk-kernel = "1.1"
```

### Import & Pre-Submit Guardrails

```ts
// 1. Appearance-disambiguated formulation presets & bilingual (zh-CN / en) safety guardrails
import {
  FORMULATION_PRESETS,
  applyFormulationPreset,
  inspectDoseEventGuardrails,
} from 'openhrt-pk-kernel/presets';

// 2. Ecosystem adapters with automatic compounded note/formulation token extraction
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
  applyFormulationPreset,
  inspectDoseEventGuardrails,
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
  {
    id: 'een-wk1',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_sc',
    doseMg: 4.5,
  },
  'inj_oil_mct_compounded_40',
);

// Evaluate pre-submit bilingual UX warnings (micro-volume dead space, cyclodextrin spike guard, gel crusting)
const guardrails = inspectDoseEventGuardrails(eenMct);

const events: DoseEvent[] = [
  eenMct,
  {
    id: 'cpa-d1',
    timeHours: 0,
    compound: 'CPA',
    route: 'oral',
    doseMg: 12.5,
  },
  {
    id: 'e2-rectal',
    timeHours: 144,
    compound: 'E2',
    route: 'rectal',
    doseMg: 1.0,
    suppositoryBase: 'hard_fat_witepsol',
    rectalDepth: 'lower_middle',
  },
];

// 1. Deterministic multi-drug PK/PD + 3-ligand SHBG simulation
const summary = simulateMultiDrugPK(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
});

// 2. Assay-aware, Fisher-phase-gated 8-route Bayesian MAP calibration
const calibration = calibratePersonalPK(
  events,
  [
    {
      id: 'lab-1',
      timeHours: 143.5,
      analyte: 'estradiol_pg_ml',
      measuredValue: 158,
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

- **Lossless Importers & Compounded Note Extraction (Zero UI / Crypto Coupling):** Import from `openhrt-pk-kernel/adapters` (and Rust `openhrt_pk_kernel::adapters`) for `Oyama`, `Kira`, `Featherline` (`HRTBKP1` inner JSON), and `HRT-Recorder` (`PKSharedCatalog` active-equivalent mg reverse-converted to raw ester mg via `MOLECULAR_WEIGHTS`). Alongside explicit `v1.1.0` fields and `presetId`, `parseCompoundedHintsFromText` deterministically extracts tokens such as `40 mg/mL`, `MCT` / `Ethyl Oleate`, `20% BB`, `15 μm`, `HPβCD`, `0.6% IPM gel`, `PEG suppository`, and `retained 1.5h` from historical notes while flagging ambiguous bare `"water/水剂"` tags.
- **Native SDK Bindings (Apple Swift 6 & Android Kotlin 16KB JNI):** See [`bindings/README.md`](./bindings/README.md) (1:1 ports of the 18 presets and 9 bilingual guardrails, plus zero-Mac `ShintoKosei/apple-cross-action@v3` XCFramework CI).
- **C-FFI Header:** [`include/openhrt_pk.h`](./include/openhrt_pk.h) uses fixed-width C primitives only, with every `extern "C"` entrypoint wrapped in `std::panic::catch_unwind` and returning explicit status codes (`OPENHRT_OK`, `OPENHRT_ERR_INVALID_INPUT`, `OPENHRT_ERR_PANIC`).
- **Zero-Dependency WebAssembly:** Build with `--features wasm` for `wasm32-unknown-unknown`, exporting 8-byte-aligned linear-memory allocation (`openhrt_wasm_alloc` / `openhrt_wasm_free`) and flat `f64` simulation/PI entrypoints:

```bash
cargo build --manifest-path rust/Cargo.toml --target wasm32-unknown-unknown --features wasm --release
```

## 🔐 Verification & Clinical Benchmark Suite

Run strict TypeScript verification and all clinical pharmacology, compounded formulation, preset guardrail, adapter, and property suites:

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

See [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md) for core mathematical derivations and clinical trial benchmarks, and [`docs/COMPOUNDED_BIOPHARMACEUTICS.md`](./docs/COMPOUNDED_BIOPHARMACEUTICS.md) for the v1.1.0 compounded biopharmaceutics specification.

## License

Dual-licensed under **MIT OR Apache-2.0** at your option.
