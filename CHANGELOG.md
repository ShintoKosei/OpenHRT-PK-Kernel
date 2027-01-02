# Changelog

### English

## v1.2.0 (2027-01-02)

### Highlights
- Enforced strict fail-closed enum discriminant and domain validation across C-FFI, Android JNI, and WebAssembly (`OPENHRT_ERR_INVALID_INPUT`, zero silent fallback to oral `E2`).
- Added a machine-readable 4-Tier Parameter Evidence Provenance Registry (`openhrt-pk-kernel/provenance` & `openhrt_pk_kernel::provenance`) classifying all 28 mechanisms from Tier A (`tier_a_human_pk`) to Tier D (`tier_d_mechanistic_prior`).
- Added an external empirical clinical PK benchmark engine and 19-endpoint regulatory/literature validation report (`openhrt-pk-kernel/validation`, `docs/VALIDATION_REPORT.md`) distinct from internal synthetic self-consistency tests.
- Refined mathematical terminology and upfront clinical scope disclosures across TypeScript, Rust, and bilingual docs.

### Changes
- Reframed "Fisher-gated Bayesian calibration" to mathematically exact "Prior-regularized 8-route coordinate-MAP calibration (`E2` analyte, 1D sensitivity-variance phase gate) & approximate UT/Halton prediction intervals" (Docs, Rust / TypeScript).
- Added explicit top-of-README research/educational scope disclaimers clarifying that serum PK modeling is not clinically validated for autonomous dosing and does not directly predict clinical outcomes (README).

### Features
- 4-Tier Parameter Evidence Provenance (`./provenance`, Rust `provenance`)
  - Classified every compound, vehicle, enhancer, and suppository modifier into `tier_a_human_pk`, `tier_b_animal_or_ivpt`, `tier_c_indirect_literature`, or `tier_d_mechanistic_prior` (untested on prospective patient cohorts for Tier D compounded aqueous `EEn`, Tween-80 micelles, crusting gels, and post-op neovaginal linings).
  - Exposed `evidenceTier` metadata on all 18 `FORMULATION_PRESETS` and added `evaluateDoseEventProvenance` / `evaluateRegimenProvenance` in TypeScript and Rust.
- External Empirical Clinical Validation Suite (`./validation`, `fixtures/empirical_clinical_cohorts.json`)
  - Evaluated `MdPE` (`-5.18%`), `MdAPE` (`9.61%`), `LogRMSE` (`0.286`), 2-fold PBPK accuracy (`94.7%`), and `PICP` across 19 published FDA NDA, EMC SmPC, and peer-reviewed clinical endpoints, candidly documenting parenteral `P4` ECLIA-vs-LC-MS divergence and individual-level validation requirements.
  - Added leave-future-out longitudinal holdout calibration benchmarks across multi-assay regimes.

### Bugfixes
- Fixed silent fallback of unknown `compound` (`>= 18`) and `route` (`>= 12`) codes to oral `E2` in C-FFI `OpenHrtDoseEventC::try_to_rust` (`rust/src/ffi.rs`, C-FFI).
- Fixed silent enum coercion and saturating float-to-`u32` truncation (`-1.0` or `NaN` becoming `0`) in WASM flat-buffer decoders (`rust/src/wasm.rs`, WebAssembly).
- Fixed `NaN`, `Infinity`, negative dose, co-solvent sum (`> 1.0`), inverted time-window, and JNI `jint` bitmask wrap-around validation across FFI and Android JNI entrypoints (`rust/src/ffi.rs`, `openhrt_jni.c`, C-FFI / Android JNI).
- Fixed version anchor drift between `README.md` / `README.en.md` and `package.json` / `rust/Cargo.toml` (Docs).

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
- 在 C-FFI、Android JNI 与 WebAssembly 边界全面强制执行失败关闭（Fail-Closed）枚举与数值域校验，彻底消除未知编号静默回退至口服雌二醇（`E2`）及负数/`NaN` 饱和截断漏洞。
- 新增机器可读的四级参数证据溯源注册表（`openhrt-pk-kernel/provenance` 与 `openhrt_pk_kernel::provenance`），将全部 28 类机制明确划分为 Tier A（人体临床 PK）至 Tier D（纯机制假设先验）。
- 新增独立于合成自洽测试的外部临床文献经验验证套件与公开报告（`openhrt-pk-kernel/validation`、`docs/VALIDATION_REPORT.md`），涵盖 19 组药监审评与临床文献终点。
- 精确收敛个体化校准数学表述，并在双语文档首屏醒目声明实验性科研/教学定位与医学边界。

### 变更
- 将“Fisher 门控贝叶斯个体化校准”精确重命名为“带先验约束的 8 给药桶坐标式 MAP 校准（仅针对血清 E2，含一维吸收敏感度方差门控）与近似预测区间（UT / Halton QMC）”（文档、Rust / TypeScript）。
- 在中英 README 顶部新增实验性建模工具边界声明，明确区分血清 PK 暴露模拟与临床体征/安全性结局预测（README）。

### 新增特性
- 四级参数证据溯源体系（`./provenance`、Rust `provenance`）
  - 为所有化合物、载体、促渗剂与栓剂修饰项标注 `tier_a_human_pk`、`tier_b_animal_or_ivpt`、`tier_c_indirect_literature` 或 `tier_d_mechanistic_prior`（其中自配 `EEn` 水混悬液、吐温-80 胶束、无促渗高浓醇凝胶析晶及术后内衬均显式标记为未经人体临床队列验证的 Tier D 机制先验）。
  - 为全部 18 个 `FORMULATION_PRESETS` 补充 `evidenceTier` 字段，并在 TS 与 Rust 双端导出 `evaluateDoseEventProvenance` 与 `evaluateRegimenProvenance`。
- 外部临床文献经验验证套件（`./validation`、`fixtures/empirical_clinical_cohorts.json`）
  - 在 19 组 FDA NDA、EMC SmPC 与同行评议临床终点上自动评估 `MdPE`（`-5.18%`）、`MdAPE`（`9.61%`）、`LogRMSE`（`0.286`）、2 倍误差命中率（`94.7%`）及预测区间覆盖率，并如实披露水针孕酮免疫法与质谱法峰值差异及个体级队列验证缺口。
  - 新增跨检测平台纵向留出（Leave-Future-Out）校准泛化基准测试。

### 问题修复
- 修复 C-FFI `OpenHrtDoseEventC::try_to_rust` 对越界药物（`>= 18`）与给药途径（`>= 12`）静默回退为口服 `E2` 的缺陷（`rust/src/ffi.rs`, C-FFI）。
- 修复 WASM 扁平数组解码器对未知枚举的静默回退以及 `f64 as u32` 将负数与 `NaN` 饱和截断为 `0` 的缺陷（`rust/src/wasm.rs`, WebAssembly）。
- 修复 FFI 与 Android JNI 对 `NaN`、`Infinity`、负剂量、助溶剂总和 `> 1.0`、反转时间窗及 `jint` 位掩码截断的输入拦截（`rust/src/ffi.rs`, `openhrt_jni.c`, C-FFI / Android JNI）。
- 修复双语 README 与 `package.json` / `rust/Cargo.toml` 之间的版本号漂移（Docs）。
