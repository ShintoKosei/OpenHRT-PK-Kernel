# Native Bindings for OpenHRT-PK-Kernel v1.1.0 (Swift & Android Kotlin JNI)

Type-safe, zero-dependency native wrappers around [`include/openhrt_pk.h`](../include/openhrt_pk.h) (`OpenHrtDoseEventC` `168 B`, `OPENHRT_ROUTE_BUCKET_COUNT = 8`), including full 1:1 ports of the 18 physical-appearance-disambiguated formulation presets and 9 bilingual (`zh-CN` / `en`) pre-submit safety guardrails.

## 1. Apple Swift Package (`bindings/swift` — iOS 16+ / watchOS 9+ / macOS 13+)

- **Swift 6 Strict Concurrency**: Every model (`PatientProfile`, `DoseEvent`, `LabObservation`, `TimePointState`, `SimulationSummary`, `CalibrationResult`, `PredictionIntervalSummary`, `FormulationPreset`, `DoseGuardrailDiagnostic`) conforms to `Sendable`, `Codable`, and `Equatable`.
- **Presets & Bilingual Guardrails (`FormulationPresets.swift`)**:
  - `FormulationPresets.all` (18 presets), `event.applyingPreset("inj_oil_mct_compounded_40")`, and `event.guardrailDiagnostics()` (9 `GuardrailCode` diagnostics in `zhCN` + `en`).
- **Zero-Mac CI Cross-Compilation (`ShintoKosei/apple-cross-action@v3`)**:
  - `.github/workflows/release.yml` cross-compiles `macos-arm64_x86_64`, `ios-arm64`, `ios-arm64_x86_64-simulator`, `watchos-arm64`, and `watchos-arm64-simulator` directly on `ubuntu-24.04` via `ShintoKosei/apple-cross-action/actions/setup@v3` + `actions/package@v3` + `actions/verify@v3`, publishing `OpenHrtPKFFI-v<VER>.xcframework.zip` and its SwiftPM SHA-256 checksum with zero `macos-*` runner minutes.

```bash
cargo build --manifest-path rust/Cargo.toml --release
cd bindings/swift
swift test
```

## 2. Android Kotlin JNI Module (`bindings/android` — minSdk 24, Android 15 16 KB Page-Aligned)

- **Zero-Reflection Bulk JNI Architecture (`openhrt_jni.c` + `Models.kt`)**:
  - `OpenHrtWirePacker` serializes `List<DoseEvent>` into a single little-endian `168 * N` `ByteArray` (and `List<LabObservation>` into `48 * M` bytes), while `openhrt_jni.c` returns contiguous `jdoubleArray` buffers via a single `SetDoubleArrayRegion` copy and frees the Rust buffer immediately.
  - `SimulationSummary` (`stride = 22`) and `PredictionIntervalSummary` (`stride = 10`) act as zero-allocation flyweight views (`summary.estradiolPgMlAt(i)`, `bands.p05PgMlAt(i)`, `bands.p95PgMlAt(i)`) so 120fps Jetpack Compose / Miuix `Canvas` scrubbing incurs zero per-point GC allocations.
- **Presets & Bilingual Guardrails (`FormulationPresets.kt`)**:
  - `FormulationPresets.all` (18 presets), `event.withPreset("inj_oil_mct_compounded_40")`, and `event.guardrailDiagnostics()` (9 `GuardrailCode` diagnostics in `zhCN` + `en`).
- **Android 15+ Play Store 16 KB Page Compliance**:
  - Both `CMakeLists.txt` and `.github/workflows/release.yml` compile `libopenhrt_pk_jni.so` (`arm64-v8a`, `armeabi-v7a`, `x86_64`) with `-Wl,-z,max-page-size=16384` and verify `PT_LOAD` `p_align >= 0x4000` via `llvm-readelf`.
