# Changelog

### English

## v1.2.0 (2027-01-02)

### Highlights
- Enforced strict fail-closed enum discriminant and domain validation across C-FFI, Android JNI, and WebAssembly (`OPENHRT_ERR_INVALID_INPUT`, zero silent fallback to oral `E2`), plus compile-time zero-`unwrap()` / zero-`expect()` enforcement across all Rust production code.
- Added a machine-readable 4-Tier Parameter Evidence Provenance Registry (`openhrt-pk-kernel/provenance` & `openhrt_pk_kernel::provenance`) with executable numeric `validatedBounds`, automatic out-of-bounds `Tier A/B -> Tier C` downgrade, dynamic per-compound preset tier resolution, and `SimulationSummary.provenance` embedding.
- Coupled 4-tier epistemic and out-of-bounds variance orthogonally into `computePredictionIntervals` across TypeScript and Rust, preserving `< 1e-9` parity across all 5 runtimes (`TS == Rust == WASM == Swift 6 == Kotlin JNI`).
- Added an external empirical clinical PK validation suite (`19` regulatory/clinical endpoints + `12`-study, `69`-point full time-series Leave-One-Study-Out `LOSO` dataset), proper log-space Winkler interval sharpness scores, `%CV` dispersion checks (`1.02×` median predicted/observed `%CV`), epistemic sensitivity sweeps, and `docs/VALIDATION_REPORT.md`.

### Changes
- Reframed "Fisher-gated Bayesian calibration" to mathematically exact "Prior-regularized 8-route coordinate-MAP calibration (`E2` analyte, 1D sensitivity-variance phase gate) & approximate UT/Halton prediction intervals" (Docs, Rust / TypeScript).
- Clarified upfront clinical scope disclaimers and documented that `EvidenceTier` classifies literature source provenance within `validatedBounds` rather than guaranteed individual accuracy (README, `docs/VALIDATION_REPORT.md`).

### Features
- Executable 4-Tier Parameter Evidence Provenance & Preset Resolution (`./provenance`, `./presets`, Rust `provenance`)
  - Classified all 28 biopharmaceutic mechanisms from `tier_a_human_pk` to `tier_d_mechanistic_prior` with machine-checked `validatedBounds` (`doseMgRange`, `concentrationMgMlMax`, `gelConcentrationPctMax`, `areaCm2Range`, `patchReleaseUgPerDayRange`, `crystalParticleUmRange`) that automatically downgrade out-of-bounds Tier A/B events to `tier_c_indirect_literature`.
  - Added `resolvePresetEvidenceTier(presetId, compound)` across TypeScript, Swift 6 (`FormulationPresets.resolveEvidenceTier`), and Kotlin (`FormulationPresets.resolveEvidenceTier`), and embedded `provenance: RegimenProvenanceReport` (with `tierShareByActiveDosePct`) directly in `SimulationSummary`.
- Epistemic Variance Decomposition, Full Time-Series LOSO & Winkler Scoring (`./validation`, `uncertainty.rs`)
  - Coupled orthogonal epistemic log-variance (`sigma_total^2 = sigma_IIV^2 + sigma_epi(tier)^2 + sigma_oob^2`) identically into TypeScript and Rust UT/Halton QMC intervals.
  - Added `fixtures/golden_clinical_timeseries.json` (`12` studies, `69` timepoints: zero-shot `MdAPE = 8.65%`, `LOSO` transfer `MdAPE = 8.10%`, `100%` within 2-fold), log-space Winkler interval scores (`S_0.50 = 0.648`, `S_0.10 = 1.607`), epistemic sensitivity sweeps, and `evaluateIndividualCohortValidation`.
- 5-Runtime Shared Golden Benchmark Parity (`< 1e-9` in Zero-Mac CI)
  - Upgraded `OpenHrtPKTests.swift` and added `GoldenParityVerifier.kt` + `run_jvm_jni_golden_parity.sh` so TypeScript, Rust, WebAssembly, Swift 6, and Kotlin JNI all verify `fixtures/golden_benchmarks.json` (`b1..b8`) within `< 1e-9` on `ubuntu-latest`.

### Bugfixes
- Fixed silent fallback of unknown `compound` (`>= 18`) and `route` (`>= 12`) codes to oral `E2` in C-FFI `OpenHrtDoseEventC::try_to_rust` (`rust/src/ffi.rs`, C-FFI).
- Fixed silent enum coercion and saturating float-to-`u32` truncation (`-1.0` or `NaN` becoming `0`) in WASM flat-buffer decoders (`rust/src/wasm.rs`, WebAssembly).
- Fixed `NaN`, `Infinity`, negative dose, co-solvent sum (`> 1.0`), inverted time-window, and JNI `jint` bitmask wrap-around validation across FFI and Android JNI entrypoints (`rust/src/ffi.rs`, `openhrt_jni.c`, C-FFI / Android JNI).
- Eliminated the sole remaining production `.unwrap()` in `rust/src/esters.rs` and locked `#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]` in CI (`rust/src/esters.rs`, `rust/src/lib.rs`, Rust Core).

## v1.1.1 (2027-01-02)

### Bugfixes
- Fixed Universal2 Apple static library packing in `release.yml` to avoid `llvm-lipo` LLVM bitcode version mismatches on Linux cross-hosts (CI, Apple XCFramework).

## v1.1.0 (2027-01-02)

### Features
- Added compounded injectable (3 aqueous modes + 8 oils + `concentrationMgMl`), 7 transdermal enhancer bases + flash-crystallization crusting, and 5 rectal/mucosal suppository models (`v1.1.0` Core).
- Added 18 appearance-disambiguated `FORMULATION_PRESETS`, 9 bilingual guardrails, Swift 6 XCFramework & Android 16KB JNI bindings, and zero-Mac `ShintoKosei/apple-cross-action@v3` release automation.

## v1.0.0 (2027-01-01)

### Features
- Added initial TypeScript + Rust multi-drug PK/PD kernel, singularity-free Hermite-Genocchi hypoexponential solver, 3-ligand SHBG equilibrium, route-isolated `E2` calibrator, UT/Halton QMC intervals, and 4 ecosystem importers.

### 简体中文

## v1.2.0 (2027-01-02)

### 核心亮点
- 在 C-FFI、Android JNI 与 WebAssembly 边界全面强制执行失败关闭（Fail-Closed）枚举与数值域校验，同时清零 Rust 生产代码中的 `.unwrap()` / `.expect()` 并通过 Clippy 编译期门禁永久锁定。
- 新增带可执行数值边界（`validatedBounds`）的四级参数证据溯源体系（越界剂量/浓度/面积/粒径自动将 `Tier A/B` 降级为 `tier_c_indirect_literature`），支持 TS/Swift/Kotlin 三端按具体药物动态解析预设证据等级，并在 `SimulationSummary.provenance` 中直接内置方案级四级证据活性剂量构成。
- 在 TypeScript 与 Rust 预测区间求解器中同步引入四级认知方差与越界外推方差正交分解（ $\sigma_{\text{total}}^2 = \sigma_{\text{IIV}}^2 + \sigma_{\text{epi}}^2 + \sigma_{\text{oob}}^2$ ），并在零 Mac Linux CI 上实现 **TS == Rust == WASM == Swift 6 == Kotlin JNI 五运行时共享 `golden_benchmarks.json` `< 1e-9` 对齐**。
- 构建完整的外部临床文献验证套件（`19` 组临床终点 + `12` 项研究 `69` 个采样点的逐时间点曲线数据集 `LOSO` 交叉验证）、对数域 **Winkler 区间锐度评分**、群体 `%CV` 离散度核对（预测/实测中位比 `1.02×`）、认知方差敏感性扫描及脱敏个体纵向队列验证接口。

### 变更
- 将“Fisher 门控贝叶斯个体化校准”精确重命名为“带先验约束的 8 给药桶坐标式 MAP 校准（仅针对血清 E2，含一维吸收敏感度方差门控）与近似预测区间（UT / Halton QMC）”（文档、Rust / TypeScript）。
- 在中英 README 顶部与 `docs/VALIDATION_REPORT.md` 中明确声明实验性科研建模工具边界，并阐明 `EvidenceTier` 仅标识验证边界内的文献来源等级而非个体预测精度承诺（README、验证报告）。

### 新增特性
- 可执行四级参数证据溯源与动态预设分级（`./provenance`、`./presets`、Rust `provenance`）
  - 为临床机制补充机器可校验的 `validatedBounds`（超量单次推注、极小涂抹面积、非药典粗晶粒径等自动触发 `outOfValidatedBounds` 并降级至 `tier_c_indirect_literature`）。
  - 在 TS、Swift 6 与 Kotlin 三端同步新增 `resolvePresetEvidenceTier(presetId, compound)`，并在 `SimulationSummary` 中内置 `provenance`（含 `tierShareByActiveDosePct` 活性剂量占比）。
- 认知方差正交耦合、逐时间点 `LOSO` 临床曲线验证与 Winkler 区间评分（`./validation`、`uncertainty.rs`）
  - 在 `computePredictionIntervals` / `compute_prediction_intervals` 中同步耦合四级证据认知不确定度，确保 Tier B/C/D 自配剂型及越界剂量区间单调展宽而 Tier A 黄金基准逐比特不变。
  - 新增 `fixtures/golden_clinical_timeseries.json`（`12` 项研究 `69` 个时间点：零样本 `MdAPE = 8.65%`、`LOSO` 跨研究迁移 `MdAPE = 8.10%`、`100%` 落入 2 倍误差带）、对数域 Winkler 评分（`S_0.50 = 0.648`、`S_0.10 = 1.607`）、认知方差敏感性扫描表及 `evaluateIndividualCohortValidation` 接口。
- 五运行时共享黄金基准 `< 1e-9` CI 门禁（`bindings/swift`、`bindings/android`、`ci.yml`）
  - 升级 `OpenHrtPKTests.swift` 并新增 `GoldenParityVerifier.kt` 与 `run_jvm_jni_golden_parity.sh`，在 `ubuntu-latest` 上自动编译原生静态库与 C99 JNI 动态库，强制校验五端 `25` 组黄金向量 `< 1e-9` 一致。

### 问题修复
- 修复 C-FFI `OpenHrtDoseEventC::try_to_rust` 对越界药物（`>= 18`）与给药途径（`>= 12`）静默回退为口服 `E2` 的缺陷（`rust/src/ffi.rs`, C-FFI）。
- 修复 WASM 扁平数组解码器对未知枚举的静默回退以及 `f64 as u32` 将负数与 `NaN` 饱和截断为 `0` 的缺陷（`rust/src/wasm.rs`, WebAssembly）。
- 修复 FFI 与 Android JNI 对 `NaN`、`Infinity`、负剂量、助溶剂总和 `> 1.0`、反转时间窗及 `jint` 位掩码截断的输入拦截（`rust/src/ffi.rs`, `openhrt_jni.c`, C-FFI / Android JNI）。
- 清零 `rust/src/esters.rs` 中遗留的唯一一处生产 `.unwrap()`，并在 `rust/src/lib.rs` 中开启 `#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]`（Rust Core）。
