# OpenHRT-PK-Kernel

**简体中文** | [English](./README.en.md)

零外部运行时依赖的多药物、多给药途径及自配/非标剂型激素药代动力学与药效动力学（PK/PD）、四级参数证据溯源（`EvidenceTier` A–D）、多配体性激素结合球蛋白（SHBG）竞争平衡、带先验约束的 8 给药桶坐标式 MAP 血清雌二醇校准（含一维敏感度方差相位门控）及无迹变换（UT）/ Halton 准蒙特卡洛（QMC）近似预测区间计算内核，提供 **TypeScript** 与 **Rust**（`cdylib` / `staticlib` / `wasm32`）双端原生工程实现。

> **⚠️ 医学定位与适用边界声明（重要）：**
> 1. **实验性科研与教学建模工具：** `openhrt-pk-kernel` 是面向药代动力学研究、生物药剂学可视化与软件工程集成的**实验性计算内核**，不属于医疗器械，亦**未经过独立前瞻性临床队列的充分临床验证**，严禁直接作为临床处方开具或个人自主调药的医学依据。
> 2. **血清药代曲线 ≠ 临床结局预测：** 内核模拟的是外周血浆/血清激素暴露浓度轨迹；真实临床体征变化、靶组织局部浓度、受体敏感度以及血栓/肝功/脑膜瘤等长期不良事件风险受遗传、代谢与基础疾病等多重因素支配，不能简化为单一血药浓度数值。
> 3. **可执行适用范围与参数证据透明分级：** 自 `v1.2.0` 起，所有制剂与修饰参数均在 `openhrt-pk-kernel/provenance` 中标注 **Tier A（人体临床 PK）** 至 **Tier D（纯机制假设先验）**（注：`EvidenceTier` 仅代表验证边界内的文献参数来源等级，不等于对任意人群或极端剂量的精度承诺；当给药剂量、药液浓度、涂抹面积或晶粒粒径超出临床验证边界 `validatedBounds` 时，内核会自动将 `Tier A / B` 降级为 `tier_c_indirect_literature` 并随 `SimulationSummary.provenance` 返回四级证据活性剂量占比）。

## ✨ 核心架构与数学特性

| 子系统 | 数学与药理学机制 | 解决的传统模型缺陷 |
| :--- | :--- | :--- |
| **单位面积次指数转移核** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$ 且恒满足 $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | 彻底废除将注射清除率人为缩小 10 倍的凑数做法及 `> 100%` 质量不守恒漏洞，全给药途径共享统一生理血浆清除率 `CL`，`F ∈ (0, 1]` 严格物理守恒。 |
| **无奇点均差解析求解器** | 对称化 `sinhc` 展开 + $n$ 维单纯形 Hermite-Genocchi 完全齐次对称多项式 20 阶级数 | 在多个房室速率完全重合（ $k_1 = k_2 = k_3 = k_4$ ）或极度接近时保持 IEEE-754 全双精度平滑连续，消除 `1e-9` 硬阈值分支灾难性抵消。 |
| **注射载体、水剂三态与储库物理学** | 8 种基础油载体清除率与肌束膜铺展（蓖麻油、橄榄油、棉籽油、芝麻油、葡萄籽油、花生/葵花油、MCT 油、油酸乙酯）、药液浓度 `concentrationMgMl` 推导 $V = D / C$ 与 Minto 1997 $A / V \propto V^{-0.22}$ 、Kalicharan 2016 52 小时助溶剂耗竭，以及“水剂”三态物理拆分 | 精准区分高熔点微晶水混悬液（`EB` 水悬 16–21 天反超油剂 4–6 天、低熔点 `EEn` 粒径 $d_{50}$ 敏感性［Tier D 机制先验］）、环糊精透明真水溶液（1–2.5 小时类静脉暴冲、零储库）与吐温-80 胶束水分散液［Tier D］。 |
| **经皮基质层级与高浓闪蒸结壳** | 7 种经皮基质促渗体系（卡波姆、丙二醇、肉豆蔻酸异丙酯 IPM、萜烯/油酸、Transcutol P、水包油乳膏、水杨酸辛酯喷雾）、高浓度（`> 0.15% w/w`）纯醇闪蒸微晶结壳折损［Tier D］、Järvinen 1997 最优面密度（`~0.005 mg/cm²`）、Premoli 2005 局部高透皮率（`4.8×`）及 FDA NDA 022038 水洗/防晒霜交互 | 刻画自配 `0.5%–1.0%` 无促渗醇凝胶闪蒸析晶导致的吸收折损，并还原 *Lenzetto* 喷雾（约为凝胶 `0.36×` 每毫克外源稳态暴露）与 *VersaBase* 乳膏（离体皮肤 IVPT Tier B 标定）的缓释低峰特征。 |
| **直肠与黏膜栓剂生物药剂学** | 5 种栓剂基质（水溶性 `PEG`、半合成硬脂 `Witepsol`、可可脂、乳化脂肪、油悬软胶囊）、Lauritzen 1986 与 Mircioiu 1998 黏膜溶出次线性饱和、de Boer 1982 下中段下腔静脉绕行 vs 上段门静脉回流（`rectalDepth`）、不同黏膜/皮瓣/结肠内衬（`mucosalLining`［Tier D］）及排便留存截断（`retentionHours`） | 补齐 `E2` 与 `P4` 直肠/阴道栓剂的房室动力学（`1 mg` 直肠硬脂栓 `E2` 达峰 `611–622 pg/mL @ 2.9 h`，`E2:E1 ≈ 4.8`），反映过深置入引发的门脉首过灭活与提前排出的剂量截断。 |
| **三配体竞争结合平衡** | 一维保护牛顿-二分法同步求解 `E2 + T + DHT` 在 `SHBG + 白蛋白` 上的质量作用平衡（Vermeulen 1999）并耦合血浆代谢清除保护 | 捕捉未抑制雄激素对雌二醇 SHBG 结合位点的竞争置换，以及口服/上段直肠首过雌激素对肝脏 SHBG 更强的诱导效应。 |
| **临床质谱锚定的抗雄、孕酮与 RK4 非线性系统** | CPA 胆盐胶束溶解度自适应 $k_a$ + 双指数脂肪池；比卡鲁胺 `(R)/(S)` 对映体拆分与吸收饱和；螺内酯 CES1 分支 `7α-TMS` + `坎利酮` 与随餐 `+95%` 倍增；LC-MS 标定微粉化孕酮（含 *Prolutex* `HPβCD` 水针）+ 四氢孕酮指数；RK4 耦合非那雄胺不可逆酶周转、度他雄胺米氏消除与 GnRHa 微球“首周点火 → 去势脱敏” | 消除旧式 RIA 交叉反应导致的口服孕酮 6–8 倍虚高、1985 年荧光法“纯坎利酮”替代偏差、低剂量 CPA 峰值 `−62%` 低估，以及 5α-还原酶抑制剂血药与药效脱节。 |
| **先验正则 8 桶坐标式 MAP 校准（E2）** | 仅针对血清雌二醇（`E2`）化验值，在 8 个隔离给药桶上执行 Student-t（`ν = 4`）稳健坐标式 MAP 估计，集成 Cirrincione 2022 免疫发光试剂盒乘法偏差矩阵、生物素干扰拦截、采血时刻斜率方差 $(\sigma_t \frac{d\ln C}{dt})^2$ 及一维吸收敏感度方差门控 $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1}) \ge 0.08$ | 杜绝舌下/口服/栓剂尖峰化验单跨途径污染肌注或经皮参数；当单次谷值血检无法辨识吸收速率 $k_1$ 时锁定先验速率，防止快吸收个体被误判低估峰浓度。 |
| **耦合认知方差的近似预测区间（UT 与 Halton QMC）** | 对数域正交方差分解 $\sigma_{\text{total}}^2 = \sigma_{\text{IIV}}^2 + \sigma_{\text{epi}}(\text{tier})^2 + \sigma_{\text{oob}}^2$ 耦合四级证据认知不确定度，经 `(2L + 1)` Cholesky Sigma 点无迹变换（`< 5 ms`）或 Halton QMC 传播 `[P05..P95]` | 单次谷值校准在采血相位收束而在未测峰值保持张开；Tier B/C/D 自配剂型及越界外推剂量自动展宽预测带，且群体 `%CV` 与药监文献实测中位比值达 `1.02×`。 |

## 🏷️ v1.2.0 四级参数证据溯源与自配剂型速查

`openhrt-pk-kernel/provenance`（以及 Rust `openhrt_pk_kernel::provenance`）为每条生物药剂学机制提供机器可读的 `EvidenceTier`：

- **`tier_a_human_pk`（人体临床 PK）：** 具有公开发表的人体多点药代试验、FDA NDA 临床药理审评或 SmPC 数据（如标准芝麻油/蓖麻油 `EV`/`EC`、*Cyclofem* `EC` 微晶水悬、*Divigel* 丙二醇凝胶、*Lenzetto* 喷雾、*Climara* 贴片、Lauritzen 直肠 `E2` 硬脂栓、`CPA`/`BICA`/`SPIRO`/`FIN`/`DUT`/`LEUP`）。
- **`tier_b_animal_or_ivpt`（动物体内储库 / 人体离体皮肤 IVPT）：** 基于猪肌注储库消失半衰期（Larsen 2009：MCT 14 d vs 蓖麻油 20 d vs 芝麻油 23 d）或人体离体皮肤 Franz 扩散池通量比（*VersaBase* 乳膏、IPM/萜烯促渗剂）。
- **`tier_c_indirect_literature`（文献方程间接推导）：** 由相邻制剂与理化参数经药剂学方程外推（如 `40–50 mg/mL` 微体积储库 Minto $V^{-0.22}$ 缩放、*Agofollin* `EB` 微晶粒径缩放、`PEG` 水溶栓与直肠上段门脉分流比）。
- **`tier_d_mechanistic_prior`（纯机制假设先验，未验证）：** 缺乏人体与动物直接药代曲线，纯基于晶格熔点、破乳或组织学假设构建（自配低熔点 `EEn` 微晶水悬、吐温-80 胶束水分散液、`> 0.15%` 无促渗纯醇凝胶闪蒸结壳、术后角质化皮瓣或结肠移植内衬 `mucosalLining`）。

## 📦 支持的药物与给药途径

- **雌激素系列：** `E2`（微粉化 17β-雌二醇 / 半水合物）、`EB`、`EV`、`EC`、`EEn`、`EU`，支持 `injection_im`、`injection_sc`（8 种油剂与 3 种水基机制）、`oral`、`sublingual`、`buccal`、`transdermal_gel`（含乳膏与定量喷雾）、`transdermal_patch`（配对 `patch_remove`）、`rectal`、`vaginal` 与 `subcutaneous_pellet`。
- **雄激素系列：** `T`、`TC`、`TE`、`TU`（支持多油剂/高浓度 `concentrationMgMl`/助溶剂及微晶水悬与口服肠道淋巴 Erlang-3 + 吸收滞后），支持 `injection_im`、`injection_sc`、`oral`、`transdermal_gel`、`transdermal_patch`、`nasal` 与 `subcutaneous_pellet`。
- **抗雄激素、孕激素及 HPG / 5α-R 调节剂：** `CPA`（含 EMA 3 g / 10 g 累积脑膜瘤风险分级）、`BICA`（`(R)/(S)` 对映体拆分）、`SPIRO`（`7α-TMS` + `坎利酮` + 随餐倍增）、`P4`（LC-MS/MS 标定多途径 + 四氢孕酮指数）、`FIN`、`DUT`、`LEUP`、`TRIP`。

## 🔬 快速接入示例（TypeScript / Rust）

### 安装

```bash
# Bun / npm
bun add openhrt-pk-kernel
# 或
npm install openhrt-pk-kernel
```

```toml
# Rust (Cargo.toml)
[dependencies]
openhrt-pk-kernel = "1.2.0"
```

### 预设护栏、证据溯源与仿真校准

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
  bodyWeightKg: 60,
  ageYears: 24,
  baselineShbgNmolL: 45,
};

// 1. 应用外观防误填预设并查询参数证据等级（40 mg/mL MCT 自配油剂 -> tier_c_indirect_literature）
const eenMctEvent = applyFormulationPreset(
  { id: 'een-1', timeHours: 0, compound: 'EEn', route: 'injection_sc', doseMg: 4.5 },
  'inj_oil_mct_compounded_40',
);
const guardrails = inspectDoseEventGuardrails(eenMctEvent);
const provenance = evaluateDoseEventProvenance(eenMctEvent);

// 2. 多药 PK/PD + 三配体 SHBG 竞争平衡仿真
const events: DoseEvent[] = [eenMctEvent];
const sim = simulateMultiDrugPK(events, profile, { startTimeHours: 0, endTimeHours: 168 });

// 3. 带先验约束与检测平台偏差补偿的 8 桶坐标式 MAP 血清 E2 校准
const cal = calibratePersonalPK(
  events,
  [{ id: 'lab-d6', timeHours: 143.5, analyte: 'estradiol_pg_ml', measuredValue: 165, assay: 'roche_elecsys_iii' }],
  profile,
);

// 4. 求解 50% ([P25, P75]) 与 90% ([P05, P95]) 近似个体预测区间
const pi = computePredictionIntervals(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
  method: 'quasi_monte_carlo', // 高频滑动图表可切换为 'unscented_ut' (< 5 ms)
  qmcSampleCount: 128,
  calibration: cal,
});
```

## 🔌 生态适配器、失败关闭 C-FFI / JNI / Swift 与 WebAssembly

- **子路径模块一览：**
  - `openhrt-pk-kernel/presets`：18 个按物理外观消歧的剂型预设、按药物动态解析证据等级 `resolvePresetEvidenceTier(presetId, compound)`（精准区分 *Cyclofem* `EC` Tier A 与 *Agofollin* `EB` Tier C、*Prolutex* `P4` Tier A 与雌激素环糊精 Tier C）及 9 条双语实时护栏。
  - `openhrt-pk-kernel/provenance`：28 条含可执行数值边界 `validatedBounds` 的四级证据注册表（越界自动降级 `Tier A/B -> Tier C`），且 `SimulationSummary.provenance` 原生内置方案级四级证据活性剂量构成。
  - `openhrt-pk-kernel/validation`：外部临床文献终点（`N = 19`）+ 12 项研究 69 个采样点的逐时间点曲线数据集（`fixtures/golden_clinical_timeseries.json`）Leave-One-Study-Out（`LOSO`）交叉验证、对数域 **Winkler 区间锐度评分**（`S_0.50` / `S_0.10`）、认知方差敏感性扫描与脱敏个体纵向队列验证接口 `evaluateIndividualCohortValidation`。
  - `openhrt-pk-kernel/adapters`：`Oyama`、`Kira`、`Featherline`、`HRT-Recorder` 无损导入与自配备注智能提取。
- **严格失败关闭（Fail-Closed）的 C-FFI 与 WASM 边界：** [`include/openhrt_pk.h`](./include/openhrt_pk.h)、`rust/src/ffi.rs`、`rust/src/wasm.rs` 与 Android JNI 桥接层对所有越界枚举判别值、`NaN` / `±Infinity`、负剂量、非法助溶剂比例及反转时间窗统一拒绝并返回 `OPENHRT_ERR_INVALID_INPUT`（`-1`），**零静默默认回退、零浮点强转饱和截断**，所有 `extern "C"` 入口均包裹 `std::panic::catch_unwind`。
- **五运行时共享黄金基准 `< 1e-9` 对齐（TypeScript == Rust == WASM == Swift 6 == Kotlin JNI）：** CI 在零 Mac 的 `ubuntu-latest` 上同步执行 TS、Rust（开启 `#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]` 生产零 `unwrap` 门禁）、WASM、Swift 6 与 Kotlin C99 JNI 对 `fixtures/golden_benchmarks.json`（`b1..b8` 共 25 组向量）的 `< 1e-9` 一致性校验；详见 [`bindings/README.md`](./bindings/README.md)。

## 🔐 编译校验与外部临床基准报告

```bash
npm install
npm run typecheck
npm test

# 原生 Rust / C-FFI / 证据溯源 / WebAssembly 全特性测试
cargo test --manifest-path rust/Cargo.toml --all-features
```

- **外部临床文献验证报告（19 组公开发表终点与误差分层）：** [`docs/VALIDATION_REPORT.md`](./docs/VALIDATION_REPORT.md)
- **临床药理学文献锚点：** [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md)
- **自配与非标生物药剂学规范：** [`docs/COMPOUNDED_BIOPHARMACEUTICS.md`](./docs/COMPOUNDED_BIOPHARMACEUTICS.md)
- **版本演进日志：** [`CHANGELOG.md`](./CHANGELOG.md)

## 开源许可

采用 **MIT OR Apache-2.0** 双重宽松许可发布。
