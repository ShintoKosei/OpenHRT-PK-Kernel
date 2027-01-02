# Native Bindings for OpenHRT-PK-Kernel v1.2.0 (Swift 6 & Android Kotlin JNI)

Type-safe, zero-dependency native wrappers around [`include/openhrt_pk.h`](../include/openhrt_pk.h) (`OpenHrtDoseEventC` `168 B`, `OPENHRT_ROUTE_BUCKET_COUNT = 8`), including 1:1 ports of all 18 physical-appearance-disambiguated formulation presets, compound-resolved `EvidenceTier` lookup (`resolveEvidenceTier`), 9 bilingual (`zh-CN` / `en`) pre-submit safety guardrails, and automated `< 1e-9` parity verification against [`fixtures/golden_benchmarks.json`](../fixtures/golden_benchmarks.json) (`b1..b8`).

## 1. Apple Swift Package (`bindings/swift` — iOS 16+ / watchOS 9+ / macOS 13+ / Linux Swift 6)

- **Swift 6 Strict Concurrency**: Every model (`PatientProfile`, `DoseEvent`, `LabObservation`, `TimePointState`, `SimulationSummary`, `CalibrationResult`, `PredictionIntervalSummary`, `FormulationPreset`, `DoseGuardrailDiagnostic`) conforms to `Sendable`, `Codable`, and `Equatable`.
- **Presets, Dynamic Compound Evidence Tiers & Guardrails (`FormulationPresets.swift`)**:
  - `FormulationPresets.all` (18 presets), `FormulationPresets.resolveEvidenceTier(id:compound:)` (differentiating e.g. `EC` *Cyclofem* `tier_a_human_pk` vs `EB` *Agofollin* `tier_c_indirect_literature`, and `P4` *Prolutex* `tier_a_human_pk` vs estrogen `HPβCD` `tier_c_indirect_literature`), `event.applyingPreset(...)`, and `event.guardrailDiagnostics()`.
- **Shared Golden Benchmark Parity (`< 1e-9`) & Zero-Mac CI**:
  - `OpenHrtPKTests.swift` loads `fixtures/golden_benchmarks.json` (`25` benchmark vectors across `b1..b8`) and verifies `< 1e-9` relative parity on every PR (`swift-parity` job on `ubuntu-latest`), while `.github/workflows/release.yml` builds the 5-slice `OpenHrtPKFFI-v<VER>.xcframework.zip` on `ubuntu-24.04` via `ShintoKosei/apple-cross-action@v3` (`0` macOS runner minutes).

```bash
cargo build --manifest-path rust/Cargo.toml --release
swift test --package-path bindings/swift
```

## 2. Android Kotlin JNI Module (`bindings/android` — minSdk 24, Android 15 16 KB Page-Aligned)

- **Zero-Reflection Bulk JNI Architecture (`openhrt_jni.c` + `Models.kt`)**:
  - `OpenHrtWirePacker` serializes `List<DoseEvent>` into a single little-endian `168 * N` `ByteArray` (and `List<LabObservation>` into `48 * M` bytes), while `openhrt_jni.c` returns contiguous `jdoubleArray` buffers via `SetDoubleArrayRegion` and frees the Rust buffer immediately.
  - `SimulationSummary` (`stride = 22`) and `PredictionIntervalSummary` (`stride = 10`) act as zero-allocation flyweight views (`summary.estradiolPgMlAt(i)`, `bands.p05PgMlAt(i)`, `bands.p95PgMlAt(i)`) for 120fps Jetpack Compose / Miuix `Canvas` rendering.
- **Presets, Dynamic Compound Evidence Tiers & Shared Golden Parity (`< 1e-9`)**:
  - `FormulationPresets.resolveEvidenceTier(presetId, compound)` mirrors TypeScript and Swift 6 identically.
  - `bindings/android/scripts/run_jvm_jni_golden_parity.sh` compiles `libopenhrt_pk_jni.so` (`-Wl,-z,max-page-size=16384`) against `libopenhrt_pk_kernel.a` and executes `GoldenParityVerifier.kt` (`25/25` vectors `< 1e-9` + fail-closed JNI validation) on every PR without requiring an Android emulator.

```bash
cargo build --manifest-path rust/Cargo.toml --release
bash bindings/android/scripts/run_jvm_jni_golden_parity.sh
```
