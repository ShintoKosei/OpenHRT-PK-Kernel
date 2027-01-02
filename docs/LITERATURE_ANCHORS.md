# Clinical Literature Anchors & Progesterone Pharmacology Reference

## 1. Validated Benchmark Targets (`ts/tests/verify_benchmarks.mjs`)

1. **Hypoexponential Mass Conservation & Singularity Invariance:**
   - Exact rate confluence ( $k_1 = k_2 = k_3 = k_4$ , $\epsilon \in [0, 10^{-13}]$ ) matches analytical Erlang $\frac{k^n \tau^{n-1}}{(n-1)!}e^{-k\tau}$ to relative error $< 10^{-5}$ ; numerical quadrature $\int_0^\infty g_4(\tau)\,d\tau = 1.000000$ .
2. **Injectable Estradiol Esters & Vehicles:**
   - Single 5 mg EV IM in sesame oil (70 kg): $C_{\max} \approx 317\text{ pg/mL}$ at $T_{\max} \approx 2.5\text{ d}$ (Transfem Science meta-analysis: `295 pg/mL` at `2.1 d`). Low-viscosity MCT oil shifts peak earlier and higher (`418 pg/mL`).
   - Single 5 mg EC IM: cottonseed oil peaks at `3.88 d` (`144 pg/mL`) vs aqueous microcrystalline suspension (Cyclofem/Lunelle) peaking at `1.96 d` (`249 pg/mL`; Sierra-Ramírez 2011 / TFS `241 pg/mL`).
3. **Transdermal Gel Surface Physics:**
   - Järvinen et al. 1997 (PMID 9389778): 1 mg E2 gel on `200 cm²` produces `~1.85×` higher AUC than over-spreading across `850 cm²`.
   - FDA Divigel NDA 022038: washing skin `0.5 h` post-application reduces exposure by `28%` (clinical `-27%`); co-applied chemical sunscreen increases exposure by `+25%` (clinical `+15%` to `+35%`).
   - Premoli et al. 2005: scrotal/genital skin increases transdermal bioavailability by `~4.5–5.0×`.
4. **Anti-Androgens, 5α-Reductase Inhibitors & GnRH Agonists:**
   - **Cyproterone Acetate (CPA):** HPRA Androcur 100 mg SmPC (`Cmax = 239.2 ± 114.2 ng/mL` at `2.8 h`, terminal `t1/2,β = 42.8 ± 9.7 h`, `F = 88%`) and 2 mg Diane-35 (`Cmax ≈ 12–15 ng/mL` at `1.6 h`).
   - **Bicalutamide:** FDA Casodex 2006 label & Cockshott 2004 (PMID 15509184): active `(R)`-enantiomer `CL/F = 0.320 L/h`, `t1/2 = 5.8 d` (`10.4 d` in severe hepatic impairment), reaching `~100×` higher steady-state plasma concentration than inactive `(S)`-bicalutamide.
   - **Spironolactone:** 2025 PBPK (PMC11944562) & FDA Aldactone PI: parent (`t1/2 = 1.4 h`) clears via hepatic CES1 at `800 : 280 µL/min/mg` into `7α-TMS` (`t1/2 = 13.8 h`) and `Canrenone` (`t1/2 = 16.5 h`), with `+95%` fed AUC increase.
   - **Finasteride & Dutasteride:** FDA Proscar 2010 label (plasma `t1/2 = 6 h`, `~70%` serum DHT suppression recovering over `≥ 14 d` via enzyme resynthesis) and FDA Avodart 2012 label (Michaelis-Menten saturable elimination stretching `t1/2` from `~3 d` to `~5 weeks`, `> 90%` dual Type I/II DHT suppression).
   - **Leuprorelin PLGA Depot:** FDA Lupron Depot 7.5 mg label & Zhou et al. 2018 (`4 h` burst `~20 ng/mL`, Week-4 plateau `0.36 ng/mL`, initial Days 1–7 HPG testosterone flare followed by castrate downregulation `< 30 ng/dL`).
5. **Assay Bias & Uncertainty Intervals:**
   - Cirrincione et al. 2022 (PMC8859944, `n = 89` trans women): Beckman Access Sensitive median bias `-40%` on tablets, `-22%` on patches, `-10%` on injections; Roche Elecsys III `-14%` on tablets.

## 2. Bioidentical Micronized Progesterone (`P4`) in HRT: Evidence Synthesis

1. **Breast Volume & Lobuloalveolar Maturation:**
   - Physiologically, estradiol drives mammary **ductal elongation and branching**, whereas progesterone (acting on estrogen-primed progesterone receptors) drives **terminal ductal-lobuloalveolar differentiation** and transient luteal fluid/vascular expansion.
   - **Amsterdam UMC Randomized Controlled Trial (Dijkman, Dreijerink et al., protocol BMC Pharmacol Toxicol 2023; clinical outcomes reported Sept 2025):** First 90-participant randomized factorial trial adding micronized progesterone (up to `400 mg/d`) to stable estradiol GAHT (`≥ 1` year post-gonadectomy) measured via 3D VECTRA volumetry demonstrated statistically increased breast growth and higher patient breast satisfaction compared with estradiol monotherapy, leading Amsterdam UMC to initiate supervised clinical prescribing after `≥ 1` year of estradiol priming.
   - **Initiation Timing Caveat:** Animal mammary biology suggests premature high-dose progestogen exposure *before* primary ductal branching completes may theoretically arrest ductal outgrowth; clinical protocols therefore typically defer progesterone until after **12+ months of estradiol** (or Tanner stage 3–4).
2. **HPG Axis Antigonadotropic Synergy (Testosterone Suppression):**
   - Progesterone slows hypothalamic kisspeptin/GnRH pulse frequency, powerfully augmenting estradiol's negative feedback on pituitary LH and FSH secretion. However, **route determines systemic efficacy**: oral micronized P4 undergoes `> 95%` gut/hepatic first-pass metabolism (LC-MS/MS 100 mg fasted `Cmax ≈ 2 ng/mL`, 24 h mean `< 0.5 ng/mL` — far below luteal `7–22 ng/mL`), providing weak antigonadotropic action, whereas **rectal or vaginal** administration bypasses hepatic portal first-pass to achieve true luteal serum P4 (`10–20+ ng/mL`) capable of robust HPG suppression.
3. **CNS GABA-A Neurosteroid Conversion (Sleep Architecture & Mood):**
   - Oral progesterone acts effectively as a **neurosteroid prodrug**: extensive hepatic 5α-reductase and 3α-HSD conversion generates surges of **allopregnanolone** and **pregnanolone** — potent positive allosteric modulators of GABA-A receptors. This improves sleep onset latency and slow-wave deep sleep when taken at bedtime (and causes daytime drowsiness/dizziness at high doses, Freeman 1992), while a subset of individuals experience paradoxical dysphoria/PMS-like mood sensitivity at intermediate neurosteroid concentrations.
4. **Thrombotic & Cardiovascular Profile vs. Synthetic Progestins:**
   - Unlike synthetic medroxyprogesterone acetate (MPA), norpregnanes, or high-dose CPA — which elevate procoagulatory risk and lower HDL — large clinical cohorts (**ESTHER study, Canonico et al. 2007**, `OR 0.7` [95% CI `0.3–1.9`]; 13,026-patient real-world cohort PMC13062837) show **bioidentical micronized progesterone combined with transdermal estradiol does not increase venous thromboembolism (VTE) risk** above baseline. Progesterone also acts as a mild physiological mineralocorticoid receptor antagonist (natriuretic/anti-bloating).
5. **The "Androgen Backdoor Pathway" Risk (Auchus 2004; Miller & Auchus 2019):**
   - Exogenous progesterone can serve as a C-21 substrate for the non-canonical **androgen backdoor pathway** (`P4 → 17-OHP / 5α-DHP → 5α-pregnanediol → androsterone → 3α-adiol → DHT`), synthesizing potent DHT directly in peripheral tissues **without passing through serum testosterone** (so standard total T labs remain suppressed `< 20 ng/dL` while serum DHT or `3α-androstanediol glucuronide` rises, causing hair shedding, seborrhea, or body hair regrowth in susceptible individuals). Checking serum **DHT** (and/or `3α-androstanediol glucuronide`) 4–8 weeks after initiating high-dose or rectal P4 catches backdoor conversion early; note that Type-1 5α-reductase participates heavily in the backdoor cascade, so Finasteride (Type-2 selective) only partially blocks it whereas **Dutasteride** (dual Type-1/2) or androgen-receptor blockade (Bicalutamide) blocks it downstream.
