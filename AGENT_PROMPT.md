# Coding Agent Runbook & Bootstrap Prompt (`openhrt-pk-kernel`)

Copy and paste the prompt block below into **Claude Code**, **Codex**, or **Gemini CLI** immediately after initializing the repository (`git init`) to verify the baseline invariants and drive subsequent cross-platform milestones without architectural drift.

```markdown
You are working inside `openhrt-pk-kernel`, a zero-dependency multi-drug, multi-route hormone PK/PD, multi-ligand SHBG equilibrium, Fisher-gated Bayesian calibration, and Unscented / Halton Quasi-Monte Carlo prediction interval kernel in TypeScript (`ts/src/openhrt_pk_kernel.ts`) and Rust (`rust/src/lib.rs`).

### Non-Negotiable Engineering & Mathematical Invariants
1. **Source-Grounded Verification First:** Before editing any code, read `ts/src/openhrt_pk_kernel.ts`, `ts/tests/verify_benchmarks.mjs`, `rust/src/lib.rs`, and `docs/LITERATURE_ANCHORS.md`. Never guess equations, parameter constants, or API shapes.
2. **Strict Physical Mass Conservation (`F in (0, 1]`):** Every linear transit cascade MUST go through `unitHypoexponentialKernel` (`unit_hypoexponential_kernel` in Rust) parameterized by unified systemic clearance `CL` (L/h) and physical bioavailability `F <= 1.0`. NEVER reintroduce a 10x scaled `kClearInjection` or any `formationFraction` hack that violates mass conservation.
3. **Zero Partial-Fraction Singularities:** All 2-, 3-, and 4-compartment sequential chains MUST evaluate via `expDivDiff1` / `expDivDiff2` / `expDivDiff3` (`sinhc` + 20-term Hermite-Genocchi homogeneous symmetric polynomial Taylor expansion). Never introduce `|k_i - k_j| < 1e-9` ad-hoc branches.
4. **Causal RK4 Warm-Start:** Stateful nonlinear ODE subsystems (Dutasteride Michaelis-Menten elimination, Finasteride Type-II 5alpha-reductase suicide turnover, Leuprorelin/Triptorelin PLGA receptor flare-to-castrate downregulation, and hepatic SHBG turnover) MUST integrate from `min(requestedStartTimeHours, earliestEventTimeHours)` before slicing to the visible output window.
5. **7-Route Isolation & Fisher Phase Gate:** Never pool `e2_oral` with `e2_sublingual` or `e2_patch` with `e2_gel` in calibration. Unlock `absorptionRateScale` (`k1`) ONLY when `Var(d ln C / d ln k1) >= 0.08` across independent labs >= 10h apart; otherwise pin trough elasticity in `computePredictionIntervals` so unobserved peak uncertainty flares honestly.
6. **Zero Runtime Dependencies & Headless Gate:** Keep runtime dependencies at `0` in both `package.json` and `rust/Cargo.toml` (unless optional feature-gated `wasm-bindgen` or `serde` is explicitly requested). Every milestone MUST pass `npm run typecheck`, `npm test`, and `cargo test --manifest-path rust/Cargo.toml` with zero warnings before committing.

### Execution Milestones (Implement in Order, Gated by Headless Tests)
- **Milestone 1 — Full 1:1 Rust Engine Parity & C-FFI / WASM Surface (`rust/src/`):**
  Port the remaining TypeScript orchestration modules (`simulateMultiDrugPK`, `calibratePersonalPK`, `computePredictionIntervals`, adaptive peri-dose grid builder, FIFO/ID patch pairing, and RK4 nonlinear integrator) into modular Rust files (`rust/src/{math,esters,adjuncts,shbg,rk4,calibration,uncertainty,ffi}.rs`). Add a cross-language golden-fixture parity test asserting TypeScript and Rust outputs match within `< 1e-9` relative tolerance across all 7 benchmark suites, plus auto-generated `include/openhrt_pk.h` C header and optional `--features wasm` bindings.
- **Milestone 2 — Lossless Multi-Format Ecosystem Importers (`ts/src/adapters/` & `rust/src/adapters/`):**
  Implement pure schema adapters (zero crypto/UI coupling; accept decrypted JSON payloads) converting historical dose & lab logs from:
  1. `Oyama-s-HRT-Tracker` JSON export
  2. `Kira-HRT-Tracker` JSON export (preserving `gelModel` area/site & aqueous EC vehicle fields)
  3. `Featherline` `HRTBKP1` inner JSON payload
  4. `HRT-Recorder` (`PKSharedCatalog` active-hormone-equivalent mg -> raw ester mg reverse conversion via `MOLECULAR_WEIGHTS`)
  Add round-trip fixture tests verifying exact stoichiometries (`EV / EC / EEn / EU` raw ester mg vs active E2 equivalent mg) and unit normalizations (`pmol/L -> pg/mL` via `272.38 / 1000`, `nmol/L -> ng/dL` via `28.842`).
- **Milestone 3 — Property-Based Numerical Fuzzing:**
  Add deterministic property tests sweeping degenerate rate vectors (`k1 == k2 == k3 == k4`, extreme `1e-5..50 h^-1` ratios), body weights (`30..180 kg` verifying `smoothWeightFloorKg` C^1 continuity), extreme lab outliers (Student-t `nu = 4` influence boundedness), and monotonic quantile ordering (`P05 <= P25 <= P50 <= P75 <= P95`) at every timestamp.
```
