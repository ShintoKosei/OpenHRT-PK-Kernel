# OpenHRT-PK-Kernel

**简体中文** | [English](./README.en.md)

零外部运行时依赖的多药物、多给药途径激素药代动力学与药效动力学（PK/PD）、多配体性激素结合球蛋白（SHBG）竞争平衡、Fisher 相位可辨识性门控贝叶斯个体化校准及无迹变换（UT）/ Halton 准蒙特卡洛（QMC）真实个体预测区间计算内核，提供 **TypeScript** 与 **Rust**（`cdylib` / `staticlib` / `wasm32`）双端原生工程实现。

> **工程定位：** `openhrt-pk-kernel` 是纯粹的底层数学与临床药理学计算内核（零 UI 耦合），可直接嵌入 Web、Tauri 桌面/移动端、iOS/watchOS（Swift C-FFI）及 Android（Kotlin/JNI）宿主应用。

## ✨ 核心架构与数学特性

| 子系统 | 数学与药理学机制 | 解决的传统模型缺陷 |
| :--- | :--- | :--- |
| **单位面积次指数转移核** | $C(\tau) = \frac{D_{\text{active}} \cdot F}{CL} \cdot g_n(\tau \mid k_1,\dots,k_n)$，恒满足 $\int_0^\infty g_n(\tau)\,d\tau \equiv 1$ | 彻底废除将注射清除率人为缩小 10 倍的凑数做法及 $>100\%$ 质量不守恒漏洞，全给药途径共享统一生理血浆清除率 $CL$，$F \in (0, 1]$ 严格物理守恒。 |
| **无奇点均差解析求解器** | 对称化 $\text{sinhc}$ 展开 + $n$ 维单纯形 Hermite-Genocchi 完全齐次对称多项式 20 阶级数 | 在多个房室速率完全重合（$k_1 = k_2 = k_3 = k_4$）或极度接近时保持 IEEE-754 全双精度平滑连续，消除 `1e-9` 硬阈值分支灾难性抵消。 |
| **注射载体与储库物理学** | 显式油剂黏度表（蓖麻油、芝麻油、棉籽油、花生油、MCT 油、微晶水混悬液）、Kalicharan 2016 助溶剂耗竭、解剖部位血流及 Minto 1997 $A/V \propto V^{-0.22}$ | 准确区分自配低黏度 MCT 油的尖锐早峰、Cyclofem 微晶 EC 水悬针（1.5–2 天达峰）与油剂（4 天达峰），以及三角肌、臀大肌与腹部皮下的吸收差异。 |
| **经皮凝胶表面积与促渗物理** | Järvinen 1997 最优面密度（$\sim 0.005\text{ mg/cm}^2$）、Premoli 2005 阴囊高透皮率（$4.8\times$）、FDA NDA 022038 水洗截断（30 分钟洗掉降 $27\%$）与防晒霜促渗（$+25\%$） | 真正接入 `areaCm2` 涂抹面积运算而非静默丢弃，并修正化学防晒霜联用的正向促渗方向。 |
| **三配体竞争结合平衡** | 一维保护牛顿-二分法同步求解 `E2 + T + DHT` 在 `SHBG + 白蛋白` 上的质量作用平衡（Vermeulen 1999）并耦合血浆代谢清除保护 | 捕捉未抑制雄激素对雌二醇 SHBG 结合位点的竞争置换，以及口服首过雌激素对肝脏 SHBG 强出约 4 倍的诱导效应。 |
| **临床质谱锚定的抗雄、孕酮与 RK4 非线性系统** | CPA 胆盐胶束溶解度自适应 $k_a$ + 双指数脂肪池；比卡鲁胺 `(R)/(S)` 对映体拆分与吸收饱和；螺内酯 CES1 分支 `7α-TMS` + `坎利酮` 与随餐 `+95%` 倍增；LC-MS 标定微粉化孕酮 + 四氢孕酮指数；RK4 耦合非那雄胺不可逆酶周转、度他雄胺米氏消除与 GnRHa 微球“首周点火 $\to$ 去势脱敏” | 消除旧式 RIA 交叉反应导致的口服孕酮 6–8 倍虚高、1985 年荧光法“纯坎利酮”替代偏差、低剂量 CPA 峰值 −62% 低估，以及 5α-还原酶抑制剂血药与药效脱节。 |
| **Fisher 相位门控 7 途径贝叶斯校准** | 7 个物理隔离给药桶的 Student-t（$\nu=4$）稳健 MAP、Cirrincione 2022 医院免疫发光试剂盒乘法偏差矩阵、生物素干扰拦截、采血时刻斜率方差 $(\sigma_t \frac{d\ln C}{dt})^2$，以及 $\text{Var}(\frac{\partial \ln C}{\partial \ln k_1})$ 可辨识性门控 | 杜绝舌下/口服尖峰化验单污染肌注或经皮参数，并阻断快吸收个体仅凭单次谷值血检被误判低估 −70% 峰浓度的加量陷阱。 |
| **UT 与 Halton 准蒙特卡洛预测区间** | `(2L + 1)` Cholesky Sigma 点无迹变换（`< 5 ms` 支撑移动端 120fps 交互）与确定性 Halton 低差异序列准蒙特卡洛（`[P05, P25, P50, P75, P95]`），支持谷值锚定条件后验协方差 | 完整传播个体间（$\Omega_r$）与个体内残差（$\sigma_{\text{intra}}$）离散度；单次谷值校准后在已测谷值处精准收束，同时在未测峰值处张开不确定带提示快吸收风险。 |

## 📦 支持的药物与给药途径

- **雌激素系列：** `E2`（微粉化 $17\beta$-雌二醇 / 半水合物）、`EB`、`EV`、`EC`（油溶液与微晶水混悬液）、`EEn`、`EU`，支持 `injection_im`、`injection_sc`、`oral`、`sublingual`、`buccal`、`transdermal_gel`、`transdermal_patch`（配对 `patch_remove`）与 `subcutaneous_pellet`。
- **雄激素系列：** `T`、`TC`、`TE`、`TU`（肌注蓖麻油储库及口服餐后肠道淋巴 Erlang-3 + 吸收滞后），支持 `injection_im`、`injection_sc`、`oral`、`transdermal_gel`、`transdermal_patch`、`nasal` 与 `subcutaneous_pellet`。
- **抗雄激素、孕激素及 HPG / 5α-R 调节剂：**
  - `CPA`（醋酸环丙孕酮：口服微粉片与肌注油剂储库 + EMA 3 g / 10 g 累积剂量脑膜瘤风险分级预警）
  - `BICA`（比卡鲁胺：消旋体 50:50 拆分活性 `(R)` 与无活性 `(S)` 对映体 + $>50\text{ mg}$ 吸收饱和 + 肝损半衰期延长）
  - `SPIRO`（螺内酯：母药经 CES1 按 74.1% : 25.9% 分支生成 `7α-TMS` 与 `坎利酮` + 随餐 `1.95x` 倍增）
  - `P4`（天然微粉化黄体酮：LC-MS/MS 标定 `oral`、`sublingual`、`rectal`、`vaginal`、`injection_im` + 首过四氢孕酮神经甾体指数）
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
openhrt-pk-kernel = "1.0"
```

### 引用

```ts
// 适配器子路径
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
  bodyWeightKg: 60,
  ageYears: 24,
  baselineShbgNmolL: 45,
};

const events: DoseEvent[] = [
  {
    id: 'ev-1',
    timeHours: 0,
    compound: 'EV',
    route: 'injection_im',
    doseMg: 5.0,
    vehicle: 'sesame_oil',
    injectionSite: 'gluteal',
  },
  {
    id: 'p4-1',
    timeHours: 12,
    compound: 'P4',
    route: 'rectal',
    doseMg: 100,
  },
];

// 1. 多药 PK/PD + 三配体 SHBG 竞争平衡仿真
const sim = simulateMultiDrugPK(events, profile, { startTimeHours: 0, endTimeHours: 168 });

// 2. 考虑医院检测平台偏差与 Fisher 相位门控的 7 途径贝叶斯校准
const cal = calibratePersonalPK(
  events,
  [{ id: 'lab-d7', timeHours: 167.5, analyte: 'estradiol_pg_ml', measuredValue: 92, assay: 'roche_elecsys_iii' }],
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

- **无损多格式导入器（零 UI / 零解密耦合）：** 支持从 `openhrt-pk-kernel/adapters`（以及 Rust `openhrt_pk_kernel::adapters`）导入 `Oyama`、`Kira`（保留 `gelModel` 与微晶水悬 EC）、`Featherline`（`HRTBKP1` 内层 JSON）与 `HRT-Recorder`（`PKSharedCatalog` 活性等价 mg 自动反算为原始酯 mg）。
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

完整的数学推导、临床试验文献锚点与黄体酮药理综述详见 [`docs/LITERATURE_ANCHORS.md`](./docs/LITERATURE_ANCHORS.md)；用于驱动编码智能体继续扩展仓库的工程指令集详见 [`AGENT_PROMPT.md`](./AGENT_PROMPT.md)。

## 开源许可

采用 **MIT OR Apache-2.0** 双重宽松许可发布。
