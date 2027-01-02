# OpenHRT-PK-Kernel

**简体中文** | [English](./README.en.md)

零外部运行时依赖的多药物、多给药途径及自配/非标剂型激素药代动力学与药效动力学（PK/PD）、多配体性激素结合球蛋白（SHBG）竞争平衡、Fisher 相位可辨识性门控 8 途径贝叶斯个体化校准及无迹变换（UT）/ Halton 准蒙特卡洛（QMC）真实个体预测区间计算内核，提供 **TypeScript** 与 **Rust**（`cdylib` / `staticlib` / `wasm32`）双端原生工程实现。

> **工程定位：** `openhrt-pk-kernel` 是纯粹的底层数学、生物药剂学与临床药理学计算内核（零 UI 耦合），内置面向前端表单的防误填剂型预设库与双语高危护栏诊断（`openhrt-pk-kernel/presets`），可直接嵌入 Web、Tauri 桌面/移动端、iOS/watchOS（Swift C-FFI）及 Android（Kotlin/JNI）宿主应用。

## ✨ 核心架构与数学特性

| 子系统 | 数学与药理学机制 | 解决的传统模型缺陷 |
| :--- | :--- | :--- |
| **单位面积次指数转移核** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$ 且恒满足 $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | 彻底废除将注射清除率人为缩小 10 倍的凑数做法及 `> 100%` 质量不守恒漏洞，全给药途径共享统一生理血浆清除率 `CL`，`F ∈ (0, 1]` 严格物理守恒。 |
| **无奇点均差解析求解器** | 对称化 `sinhc` 展开 + $n$ 维单纯形 Hermite-Genocchi 完全齐次对称多项式 20 阶级数 | 在多个房室速率完全重合（ $k_1 = k_2 = k_3 = k_4$ ）或极度接近时保持 IEEE-754 全双精度平滑连续，消除 `1e-9` 硬阈值分支灾难性抵消。 |
| **注射载体、水剂三态与储库物理学** | 8 种基础油载体清除率与肌束膜铺展（蓖麻油、橄榄油、棉籽油、芝麻油、葡萄籽油、花生/葵花油、MCT 油、油酸乙酯）、药液浓度 `concentrationMgMl` 推导 $V = D / C$ 与 Minto 1997 $A / V \propto V^{-0.22}$ 、Kalicharan 2016 52 小时助溶剂耗竭，以及“水剂”三态物理拆分 | 精准区分高熔点微晶水混悬液（`EB` 水悬 16–21 天反超油剂 4–6 天、低熔点 `EEn` 粒径 $d_{50}$ 敏感性）、环糊精透明真水溶液（1–2.5 小时类静脉暴冲、零储库）与吐温-80 胶束水分散液，并还原 `50 mg/mL` 微体积高浓油剂的陡峭早峰。 |
| **经皮基质层级与高浓闪蒸结壳** | 7 种经皮基质促渗体系（卡波姆、丙二醇、肉豆蔻酸异丙酯 IPM、萜烯/油酸、Transcutol P、水包油乳膏、水杨酸辛酯喷雾）、高浓度（`> 0.15% w/w`）纯醇闪蒸微晶结壳折损、Järvinen 1997 最优面密度（`~0.005 mg/cm²`）、Premoli 2005 局部高透皮率（`4.8×`）及 FDA NDA 022038 水洗/防晒霜交互 | 修正自配 `0.5%–1.0%` 无促渗洗手液基底凝胶因乙醇 `< 90 s` 闪蒸析晶导致的 35%–58% 吸收折损，并还原 *Lenzetto* 喷雾（约为凝胶 `0.36×` 每毫克稳态暴露）与 *VersaBase* 乳膏的缓释低峰特征。 |
| **直肠与黏膜栓剂生物药剂学** | 5 种栓剂基质（水溶性 `PEG`、半合成硬脂 `Witepsol`、可可脂、乳化脂肪、油悬软胶囊）、Lauritzen 1986 与 Mircioiu 1998 黏膜溶出次线性饱和、de Boer 1982 下中段下腔静脉绕行 vs 上段门静脉回流（`rectalDepth`）、不同黏膜/皮瓣/结肠内衬（`mucosalLining`）及排便留存截断（`retentionHours`） | 补齐 `E2` 与 `P4` 直肠/阴道栓剂的完整房室动力学（`1 mg` 直肠硬脂栓 `E2` 达峰 `622 pg/mL @ 2.9 h`，`E2:E1 ≈ 4.8`），准确反映过深置入引发的 `> 50%` 肝脏首过灭活与提前排出的剂量截断。 |
| **三配体竞争结合平衡** | 一维保护牛顿-二分法同步求解 `E2 + T + DHT` 在 `SHBG + 白蛋白` 上的质量作用平衡（Vermeulen 1999）并耦合血浆代谢清除保护 | 捕捉未抑制雄激素对雌二醇 SHBG 结合位点的竞争置换，以及口服/上段直肠首过雌激素对肝脏 SHBG 更强的诱导效应。 |
| **临床质谱锚定的抗雄、孕酮与 RK4 非线性系统** | CPA 胆盐胶束溶解度自适应 $k_a$ + 双指数脂肪池；比卡鲁胺 `(R)/(S)` 对映体拆分与吸收饱和；螺内酯 CES1 分支 `7α-TMS` + `坎利酮` 与随餐 `+95%` 倍增；LC-MS 标定微粉化孕酮（含 *Prolutex* `HPβCD` 水针）+ 四氢孕酮指数；RK4 耦合非那雄胺不可逆酶周转、度他雄胺米氏消除与 GnRHa 微球“首周点火 → 去势脱敏” | 消除旧式 RIA 交叉反应导致的口服孕酮 6–8 倍虚高、1985 年荧光法“纯坎利酮”替代偏差、低剂量 CPA 峰值 `−62%` 低估，以及 5α-还原酶抑制剂血药与药效脱节。 |
| **Fisher 相位门控 8 途径贝叶斯校准** | 8 个物理隔离给药桶（含 `e2_suppository`）的 Student-t（`ν = 4`）稳健 MAP、Cirrincione 2022 免疫发光试剂盒乘法偏差矩阵、生物素干扰拦截、采血时刻斜率方差 $(\sigma_t \frac{d\ln C}{dt})^2$ 以及 $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1})$ 可辨识性门控 | 杜绝舌下/口服/栓剂尖峰化验单污染肌注或经皮参数，并阻断快吸收个体（如高浓度 MCT/EO 油剂）仅凭单次谷值血检被误判低估 `−70%` 峰浓度的加量陷阱。 |
| **UT 与 Halton 准蒙特卡洛预测区间** | `(2L + 1)` Cholesky Sigma 点无迹变换（`< 5 ms` 支撑移动端 120fps 交互）与确定性 Halton 低差异序列准蒙特卡洛（`[P05, P25, P50, P75, P95]`），支持谷值锚定条件后验协方差 | 完整传播个体间（ $\Omega_r$ ）与个体内残差（ $\sigma_{\text{intra}}$ ）离散度；单次谷值校准后在已测谷值处精准收束，同时在未测峰值处张开不确定带提示快吸收风险。 |

## 🧪 v1.1.0 自配与非标剂型参数速查

针对社区常见的定制药房与自配制剂，`DoseEvent` 提供全可选向后兼容的生物药剂学修饰字段，并配套 `openhrt-pk-kernel/presets` 外观防误选预设库：

| 类别 | 新增 `DoseEvent` 可选字段 | 核心枚举值与物理含义 |
| :--- | :--- | :--- |
| **针剂水剂与油剂** | `vehicle`、`concentrationMgMl`、`benzylBenzoateFraction`、`benzylAlcoholFraction`、`crystalParticleUm` | `aqueous_microcrystal`（静置沉淀/摇匀乳白的固体微晶水悬，按粒径 $d_{50}$ Noyes-Whitney 溶出）、`aqueous_cyclodextrin`（完全透明如水的 `HPβCD` 包合液，**无储库 1–2.5 h 暴冲**）、`aqueous_micellar_emulsion`（吐温-80 半透明起泡胶束分散液，55% 首日突释），以及 `castor_oil`、`olive_oil`、`cottonseed_oil`、`sesame_oil`、`grapeseed_oil`、`peanut_sunflower_oil`、`mct_oil`、`ethyl_oleate`（`5–50+ mg/mL` 自动反推注射体积 $V = D / C$ ）。 |
| **经皮凝胶/乳膏/喷雾** | `transdermalBase`、`gelConcentrationPct`、`areaCm2`、`washAfterHours`、`coApplication` | `hydroalcoholic_carbomer`（`> 0.15%` 无助溶剂触发闪蒸析晶结壳惩罚）、`propylene_glycol_gel`、`ipm_enhanced_gel`（IPM 抗结晶+促渗 `1.55×`）、`terpene_oleic_gel`、`transcutol_gel`、`cream_emulsion`（水包油乳膏缓释低峰）、`octisalate_spray`（*Lenzetto* 水杨酸辛酯喷雾）。 |
| **直肠与黏膜栓剂** | `suppositoryBase`、`rectalDepth`、`mucosalLining`、`retentionHours` | `peg_macrogol`（水溶聚乙二醇快峰）、`hard_fat_witepsol`（半合成硬脂）、`cocoa_butter`（可可脂次线性饱和）、`oil_softgel_capsule`（油悬软胶囊）、`emulsifying_fat`；`lower_middle`（下腔静脉绕行）vs `upper_portal`（上段门脉入肝灭活）；`retentionHours` 提前排便截断。 |

## 📦 支持的药物与给药途径

- **雌激素系列：** `E2`（微粉化 17β-雌二醇 / 半水合物）、`EB`、`EV`、`EC`、`EEn`、`EU`，支持 `injection_im`、`injection_sc`（8 种油剂与 3 种水基机制）、`oral`、`sublingual`、`buccal`、`transdermal_gel`（含乳膏与定量喷雾）、`transdermal_patch`（配对 `patch_remove`）、`rectal`、`vaginal` 与 `subcutaneous_pellet`。
- **雄激素系列：** `T`、`TC`、`TE`、`TU`（支持多油剂/高浓度 `concentrationMgMl`/助溶剂及微晶水悬与口服肠道淋巴 Erlang-3 + 吸收滞后），支持 `injection_im`、`injection_sc`、`oral`、`transdermal_gel`、`transdermal_patch`、`nasal` 与 `subcutaneous_pellet`。
- **抗雄激素、孕激素及 HPG / 5α-R 调节剂：**
  - `CPA`（醋酸环丙孕酮：口服微粉片与肌注油剂储库 + EMA 3 g / 10 g 累积剂量脑膜瘤风险分级预警）
  - `BICA`（比卡鲁胺：消旋体 50:50 拆分活性 `(R)` 与无活性 `(S)` 对映体 + `> 50 mg` 吸收饱和 + 肝损半衰期延长）
  - `SPIRO`（螺内酯：母药经 CES1 按 74.1% : 25.9% 分支生成 `7α-TMS` 与 `坎利酮` + 随餐 `1.95×` 倍增）
  - `P4`（天然微粉化黄体酮：LC-MS/MS 标定 `oral`、`sublingual`、`rectal`、`vaginal` [5 种栓剂基质 + Mircioiu 饱和]、`injection_im`/`injection_sc` [油剂与 *Prolutex* `HPβCD` 水针] + 首过四氢孕酮神经甾体指数）
  - `FIN`（非那雄胺：6 h 血浆消除耦合 II 型 5α-还原酶自杀式不可逆失活周转 ODE）
  - `DUT`（度他雄胺：并联线性与米氏饱和消除 + I/II 双型 5α-还原酶失活 ODE）
  - `LEUP` 与 `TRIP`（亮丙瑞林与曲普瑞林：PLGA 微球三阶段孔隙突释-滞后-侵蚀平台 + 垂体受体首周激增至去势脱敏 ODE）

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
openhrt-pk-kernel = "1.1"
```

### 引用与前端防误填预设护栏

```ts
// 1. 前端防误填剂型预设库与双语实时风险诊断子路径
import {
  FORMULATION_PRESETS,
  applyFormulationPreset,
  inspectDoseEventGuardrails,
} from 'openhrt-pk-kernel/presets';

// 2. 生态历史备份无损导入器（支持自动识别备注中的自配浓度/MCT/EO/BB%/水剂/IPM凝胶/PEG栓剂）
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
  bodyWeightKg: 60,
  ageYears: 24,
  baselineShbgNmolL: 45,
};

// 使用预设构建 40 mg/mL 自配 MCT + 20% BB 庚酸雌二醇皮下注射事件
const eenMctEvent = applyFormulationPreset(
  {
    id: 'een-1',
    timeHours: 0,
    compound: 'EEn',
    route: 'injection_sc',
    doseMg: 4.5,
  },
  'inj_oil_mct_compounded_40',
);

// 提交前执行双语药剂学风险护栏检查（如微体积死腔提醒、环糊精无储库暴冲拦截、高浓醇凝胶析晶提示）
const diagnostics = inspectDoseEventGuardrails(eenMctEvent);

const events: DoseEvent[] = [
  eenMctEvent,
  {
    id: 'e2-supp-1',
    timeHours: 144,
    compound: 'E2',
    route: 'rectal',
    doseMg: 1.0,
    suppositoryBase: 'hard_fat_witepsol',
    rectalDepth: 'lower_middle',
  },
];

// 1. 多药 PK/PD + 三配体 SHBG 竞争平衡仿真
const sim = simulateMultiDrugPK(events, profile, { startTimeHours: 0, endTimeHours: 168 });

// 2. 考虑医院检测平台偏差与 Fisher 相位门控的 8 途径贝叶斯校准
const cal = calibratePersonalPK(
  events,
  [{ id: 'lab-d6', timeHours: 143.5, analyte: 'estradiol_pg_ml', measuredValue: 165, assay: 'roche_elecsys_iii' }],
  profile,
);

// 3. 求解 50% ([P25, P75]) 与 90% ([P05, P95]) 个体预测区间及治疗窗命中概率
const pi = computePredictionIntervals(events, profile, {
  startTimeHours: 0,
  endTimeHours: 168,
  method: 'quasi_monte_carlo', // 实时高频滑动图表可切换为 'unscented_ut' (< 5 ms)
  qmcSampleCount: 128,
  calibration: cal,
});
```

## 🔌 生态数据适配器、C-FFI 与 WebAssembly

- **无损多格式导入器与自配备注智能解析：** 支持从 `openhrt-pk-kernel/adapters`（以及 Rust `openhrt_pk_kernel::adapters`）导入 `Oyama`、`Kira`、`Featherline`（`HRTBKP1` 内层 JSON）与 `HRT-Recorder`（`PKSharedCatalog` 活性等价 mg 自动反算为原始酯 mg）。除显式 `v1.1.0` 字段与 `presetId` 外，`parseCompoundedHintsFromText` 可从历史备注/制剂名（`note` / `formulation` / `customName`）中确定性提取 `40 mg/mL`、`MCT` / `EO`、`20% BB`、微晶粒径 `15 μm`、`HPβCD`、`0.6% IPM`、`PEG 栓剂` 与 `留存 1.5h` 等参数，并对含糊的“水剂”标签输出防误选校验提示。
- **原生 SDK 绑定（Apple Swift 6 & Android Kotlin 16KB JNI）：** 详见 [`bindings/README.md`](./bindings/README.md)（包含 18 个预设与 9 条双语护栏的 1:1 移植，以及基于 `ShintoKosei/apple-cross-action@v3` 的零 Mac 交叉编译 XCFramework CI）。
- **C-FFI 头文件：** [`include/openhrt_pk.h`](./include/openhrt_pk.h) 使用严格定宽 C 类型（`uint8_t` / `int32_t` / `uint64_t` / `double`），所有 `extern "C"` 入口均包裹 `std::panic::catch_unwind` 并返回显式状态码（`OPENHRT_OK` / `OPENHRT_ERR_INVALID_INPUT` / `OPENHRT_ERR_PANIC`）。
- **零依赖 WebAssembly：** 使用 `--features wasm` 编译 `wasm32-unknown-unknown`，导出 8 字节对齐的线性内存分配器（`openhrt_wasm_alloc` / `openhrt_wasm_free`）及扁平 `f64` 仿真/预测区间入口：

```bash
cargo build --manifest-path rust/Cargo.toml --target wasm32-unknown-unknown --features wasm --release
```

## 🔐 编译校验与自动化药理基准测试

```bash
npm install
npm run typecheck
npm test

# 原生 Rust / C-FFI / WebAssembly 全特性测试
cargo test --manifest-path rust/Cargo.toml --all-features
```

完整的数学推导与临床试验文献锚点详见 [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md)，自配与非标剂型的生物药剂学规范详见 [`docs/COMPOUNDED_BIOPHARMACEUTICS.md`](./docs/COMPOUNDED_BIOPHARMACEUTICS.md)，驱动编码智能体扩展仓库的工程指令集详见 [`AGENT_PROMPT.md`](./AGENT_PROMPT.md)。

## 开源许可

采用 **MIT OR Apache-2.0** 双重宽松许可发布。
