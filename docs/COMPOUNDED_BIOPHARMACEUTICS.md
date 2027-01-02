# Compounded & Non-Standard HRT Biopharmaceutics (v1.1.0 Specification)

> **Scope Notice**: This document specifies purely mathematical pharmacokinetic (PK) and biopharmaceutic transport equations for clinical monitoring and curve simulation in `OpenHRT-PK-Kernel v1.1.0`. It contains zero compounding recipes or manufacturing instructions.

## 1. Injectable "Aqueous" vs. Diverse Oil Depots

Non-commercial and compounded injectables labeled "water-based" (*水剂*) represent **three physically incompatible transport mechanisms** that cannot share a single absorption rate constant $k_1$:

| Vehicle Enum (`DepotVehicle`) | Physical Phase | Governing Release Law | Clinical / Literature Anchor |
| :--- | :--- | :--- | :--- |
| `aqueous_microcrystal` | Solid crystalline drug particles suspended in water | Noyes-Whitney surface dissolution ($k_{\text{diss}} \propto 1 / d_{50}^{0.82}$) governed by crystal lattice melting point $T_m$ and aqueous saturation solubility $C_s$ | **EB** (*Agofollin Depot*, $T_m \approx 195\text{ }^\circ\text{C}$, $C_s = 0.4\text{ mg/L}$): lasts **16-21 days** vs **4-6 days** in oil. **EC** (*Cyclofem* 5 mg, $T_m \approx 152\text{ }^\circ\text{C}$): $T_{\max} = 1.2\text{ d}$, $C_{\max} = 241\text{ pg/mL}$, $t_{1/2} = 5.1\text{ d}$. **E2** (*Aquadiol*, $T_m \approx 178\text{ }^\circ\text{C}$): 2-7 d depot vs $<1\text{ d}$ in oil. **EEn** ($T_m = 94\text{-}96\text{ }^\circ\text{C}$): weak crystal lattice, zero commercial human aqueous trial, high $d_{50}$ sensitivity and surfactant oiling-out risk. |
| `aqueous_cyclodextrin` | Molecular inclusion complex (`HPbetaCD` / `SBEbetaCD`) | Instant dilution dissociation upon SC/IM injection (zero solid or oil depot) | *Prolutex* / *Lubion* 25 mg P4-HPbetaCD (FDA NDA 208562): $T_{\max} \approx 1.0\text{ h}$ vs $7.0\text{ h}$ in oil ($p < 0.0001$), full washout in $<24\text{-}36\text{ h}$. |
| `aqueous_micellar_emulsion` | Polysorbate-80 (Tween-80) / PG co-solvent aqueous dispersion | Rapid micellar breakup burst (`55%` fast fraction, $T_{\max} \approx 4\text{-}8\text{ h}$) + `45%` precipitated amorphous/droplet tail | Non-standard low-melting-point ester (`EEn`) surfactant dispersions; emits explicit clinical uncertainty warning. |
| `castor_oil` / `olive_oil` / `cottonseed_oil` / `sesame_oil` / `grapeseed_oil` / `peanut_sunflower_oil` / `mct_oil` / `ethyl_oleate` | True lipophilic oil solution + `BA%` / `BB%` co-solvents | Oil-water partitioning $P_{o/w}(t)$, vehicle disappearance $t_{1/2}$ (MCT 14 d vs Castor 20 d vs Sesame 23 d), fascicle sheet spreading, and Minto 1997 $A/V \propto V^{-0.22}$ (`V = doseMg / concentrationMgMl`) | Larsen & Larsen 2009 (*AAPS J.*, PMC2782087); Kalicharan et al. 2016 (PMID 27019966: 100 percent of 10 percent benzyl alcohol exits human depot within 52 h); high-concentration vials ($\ge 35\text{ mg/mL}$) with `>= 25%` benzyl benzoate exhibit post-washout neat-oil supersaturation slowing ($0.84\times$ on $k_{1,\text{slow}}$). |

## 2. Compounded Transdermal Gels, Creams & Sprays

Under Higuchi's thermodynamic activity law, steady-state transdermal flux across the stratum corneum (SC) is proportional to thermodynamic activity $a = C_v / C_{\text{sat}}$ divided by SC barrier resistance $R_{\text{skin}}$:

1. **Penetration Enhancer & Vehicle Hierarchy (`TransdermalVehicleBase`)**:
   - `hydroalcoholic_carbomer` ($1.00\times$, $k_a = 0.040\text{ h}^{-1}$): *Oestrogel* / *EstroGel* `0.06%` reference.
   - `propylene_glycol_gel` ($1.18\times$, $k_a = 0.046\text{ h}^{-1}$): *Divigel* / *Sandrena* `0.1%` (`Cavg` $39\text{-}42\text{ pg/mL/mg}$ at $0.25\text{-}0.5\text{ mg}$, saturating `-27%` to $30.5\text{ pg/mL/mg}$ at $1.0\text{ mg}$ on $200\text{ cm}^2$, FDA NDA 022038).
   - `ipm_enhanced_gel` ($1.55\times$, $k_a = 0.052\text{ h}^{-1}$): Isopropyl myristate (`1%-5%`) persists post-evaporation and fluidizes SC intercellular lipid bilayers (PMC6311647).
   - `terpene_oleic_gel` ($1.85\times$, $k_a = 0.060\text{ h}^{-1}$): Terpenes (d-limonene, cineole, niaouli) or oleic acid + PG (*Fortesta* paradigm, PMC6264261).
   - `transcutol_gel` ($1.12\times$, $k_a = 0.032\text{ h}^{-1}$): Diethylene glycol monoethyl ether (*Transcutol P*) increases vehicle $C_{\text{sat}}$ and builds an intracutaneous SC reservoir with flatter $C_{\max}$.
   - `cream_emulsion` ($0.68\times$, $k_a = 0.021\text{ h}^{-1}$): Oil-in-water compounding bases (*VersaBase* / *Pentravan*) exhibit $\sim 7\times$ lower peak flux and delayed $T_{\max}$ vs hydroalcoholic gels in human skin IVPT (PMC12030386).
   - `octisalate_spray` ($0.36\times$, $k_a = 0.026\text{ h}^{-1}$): Metered-dose spray (*Lenzetto* `1.7%` E2 + `8.5%` octisalate SmPC) yields Day-14 geometric mean `Cavg` of $11.6$, $9.2$, and $6.4\text{ pg/mL/mg}$ at 1, 2, and 3 sprays ($\sim 3\times$ lower per mg than *Divigel*), $T_{\max} = 18\text{-}20\text{ h}$, and `-10%` interaction when sunscreen is applied 1 h post-spray.
2. **Flash-Evaporation Crystallization Crust Penalty (`gelConcentrationPct > 0.15`)**:
   - High-strength hydroalcoholic gels (`0.5%-1.0% w/w`) compounded without non-volatile solubilizers/antinucleants exceed transient supersaturation as ethanol flashes off in $<90\text{ s}$, precipitating an inert white microcrystalline crust on the skin surface ($F_{\text{crust}} = \max(0.42, (\text{conc}/0.15)^{-0.45})$ on plain carbomer vs $\ge 0.80$ when buffered by IPM/Transcutol).

## 3. Rectal & Vaginal / Mucosal Suppositories (`E2` & `P4`)

1. **Suppository Base Physics (`SuppositoryBase`)**:
   - Lipophilic bases (`hard_fat_witepsol` *Cyclogest*, `cocoa_butter` *Butyrum cacao*, `emulsifying_fat` *Massa estarinum*, `oil_softgel_capsule` punctured/wetted *Utrogestan*/*Prometrium*) melt or rupture at $34\text{-}37\text{ }^\circ\text{C}$ and experience lipophilic trapping when partitioning into $1\text{-}3\text{ mL}$ of aqueous mucus.
   - Hydrophilic bases (`peg_macrogol` PEG 1000/4000) dissolve directly into aqueous mucosal fluid without oil-trapping ($T_{\max} \approx 2.2\text{-}2.5\text{ h}$ vs $3.0\text{-}5.0\text{ h}$).
2. **Clinical Anchors & Sub-Linear Mucosal Saturation**:
   - **Estradiol (`E2`)**: Lauritzen 1986 ($1\text{ mg}$ micronized rectal E2 $\to \Delta C_{\max} \approx +620\text{ pg/mL}$ at $T_{\max} = 3.0\text{ h}$, $\Delta E_1 = +120\text{ pg/mL}$, physiological caval-bypass **`E2:E1 ≈ 4.8-5.0`** vs oral `0.1-0.2`); *Estrace* vaginal $0.5\text{ mg}$ vs $1.0\text{ mg}$ surface transport saturation above $0.5\text{ mg}$.
   - **Progesterone (`P4`)**: Mircioiu et al. 1998 (PMID 9842982) demonstrated sub-linear saturation for cocoa-butter suppositories ($\text{AUC}_{200\text{ mg}} / \text{AUC}_{100\text{ mg}} = 1.37$, modeled via $(D/100)^{-0.54}$ above $100\text{ mg}$), while *Massa estarinum* (`emulsifying_fat`) extends apparent $t_{1/2}$ to $14\text{ h}$.
3. **Anatomical Venous Drainage (`rectalDepth`, `mucosalLining`) & Retention Truncation (`retentionHours`)**:
   - Following de Boer et al. 1982 (PMID 6126289), inferior and middle rectal veins drain directly into the inferior vena cava ($f_{\text{sys}} \approx 0.74$), whereas deep migration into the upper rectum drains via the superior rectal vein into the hepatic portal system ($f_{\text{sys}} \approx 0.26$), collapsing systemic `E2` `> 50%` and raising `E1` (or converting portal `P4` into neuroactive allopregnanolone).
   - `mucosalLining` distinguishes non-keratinized squamous mucosa (`native_mucosa`), thin keratinized skin-lined surfaces (`keratinized_lining`, modeled with high-permeability transdermal barrier kinetics), and mobilized colonic segments (`colonic_lining`, partial mesenteric portal drainage).
   - Early expulsion or defecation at `retentionHours` truncates luminal absorption cleanly at $t = t_{\text{ret}}$.
