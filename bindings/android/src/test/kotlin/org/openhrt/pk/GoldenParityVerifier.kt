package org.openhrt.pk

import java.io.File
import kotlin.math.abs
import kotlin.math.max

/**
 * Pure `kotlin-stdlib` end-to-end JNI parity verifier against `fixtures/golden_benchmarks.json` (`< 1e-9`).
 * Runnable both from Gradle JUnit (`GoldenParityJniTest`) and from zero-Android-SDK Linux/macOS CI
 * via `bindings/android/scripts/run_jvm_jni_golden_parity.sh`.
 */
object GoldenParityVerifier {
    private fun extractNumber(jsonText: String, key: String): Double {
        val regex = Regex(""""$key"\s*:\s*(-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)""")
        val match = regex.find(jsonText)
            ?: throw IllegalStateException("Missing numeric golden key '$key' in golden_benchmarks.json")
        return match.groupValues[1].toDouble()
    }

    private fun assertRelClose(label: String, got: Double, expected: Double, tol: Double = 1e-9) {
        val denom = max(1e-12, abs(expected))
        val rel = abs(got - expected) / denom
        if (!(rel < tol)) {
            throw AssertionError("$label: got=$got, expected=$expected, relErr=$rel >= $tol")
        }
    }

    private fun maxE2(sim: SimulationSummary): Double {
        var m = 0.0
        for (i in 0 until sim.size) {
            val v = sim.estradiolPgMlAt(i)
            if (v > m) m = v
        }
        return m
    }

    private fun maxE1(sim: SimulationSummary): Double {
        var m = 0.0
        for (i in 0 until sim.size) {
            val v = sim.estronePgMlAt(i)
            if (v > m) m = v
        }
        return m
    }

    private fun maxP4(sim: SimulationSummary): Double {
        var m = 0.0
        for (i in 0 until sim.size) {
            val v = sim.progesteroneNgMlAt(i)
            if (v > m) m = v
        }
        return m
    }

    private fun maxCpa(sim: SimulationSummary): Double {
        var m = 0.0
        for (i in 0 until sim.size) {
            val v = sim.cpaNgMlAt(i)
            if (v > m) m = v
        }
        return m
    }

    fun verifyAllGoldenBenchmarks(goldenJsonPath: String, tol: Double = 1e-9): Int {
        val raw = File(goldenJsonPath).readText(Charsets.UTF_8)
        val stdProfile = PatientProfile(
            bodyWeightKg = 70.0,
            ageYears = 26.0,
            albuminGL = 43.0,
            baselineShbgNmolL = 45.0,
            endogenousE2PgMl = 0.0,
            endogenousTNgDl = 0.0,
        )
        var checked = 0

        // 0. Dynamic multi-compound preset EvidenceTier checks
        check(FormulationPresets.resolveEvidenceTier("inj_aq_microcrystal_commercial", CompoundId.EC) == EvidenceTier.TIER_A_HUMAN_PK)
        check(FormulationPresets.resolveEvidenceTier("inj_aq_microcrystal_commercial", CompoundId.EB) == EvidenceTier.TIER_C_INDIRECT_LITERATURE)
        check(FormulationPresets.resolveEvidenceTier("inj_aq_cyclodextrin_hpbcd", CompoundId.P4) == EvidenceTier.TIER_A_HUMAN_PK)
        check(FormulationPresets.resolveEvidenceTier("inj_aq_cyclodextrin_hpbcd", CompoundId.EEN) == EvidenceTier.TIER_C_INDIRECT_LITERATURE)
        check(FormulationPresets.resolveEvidenceTier("supp_oil_softgel_punctured", CompoundId.P4) == EvidenceTier.TIER_A_HUMAN_PK)
        check(FormulationPresets.resolveEvidenceTier("supp_oil_softgel_punctured", CompoundId.E2) == EvidenceTier.TIER_C_INDIRECT_LITERATURE)

        // 1. b1.g4
        val g4 = OpenHrtKernel.evaluateHypoexp4Conc(1.0, 1.0, 1.0, 0.0216, 0.041, 0.070, 4.50, 24.0, 1.0)
        assertRelClose("b1.g4", g4, extractNumber(raw, "g4"), tol)
        checked++

        // 2. b2
        val evSesame = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(1L, 0.0, CompoundId.EV, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.SESAME_OIL)),
            profile = stdProfile,
            startTimeHours = 0.0,
            endTimeHours = 240.0,
            maxGridSteps = 3000,
        )
        assertRelClose("b2.evSesameMid", evSesame.estradiolPgMlAt(evSesame.size / 2), extractNumber(raw, "evSesameMid"), tol)
        assertRelClose("b2.evSesamePeak", maxE2(evSesame), extractNumber(raw, "evSesamePeak"), tol)
        checked += 2

        val evMct = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(2L, 0.0, CompoundId.EV, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.MCT_OIL)),
            profile = stdProfile,
            startTimeHours = 0.0,
            endTimeHours = 240.0,
            maxGridSteps = 3000,
        )
        assertRelClose("b2.evMctPeak", maxE2(evMct), extractNumber(raw, "evMctPeak"), tol)
        checked++

        val ecAq = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(3L, 0.0, CompoundId.EC, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.AQUEOUS_MICROCRYSTAL)),
            profile = stdProfile,
            startTimeHours = 0.0,
            endTimeHours = 360.0,
            maxGridSteps = 3000,
        )
        assertRelClose("b2.ecAqPeak", maxE2(ecAq), extractNumber(raw, "ecAqPeak"), tol)
        checked++

        // 3. b3
        val gelScrotal = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(4L, 0.0, CompoundId.E2, AdministrationRoute.TRANSDERMAL_GEL, 1.0, areaCm2 = 150.0, skinSite = SkinApplicationSite.SCROTAL_GENITAL)),
            profile = stdProfile,
            startTimeHours = 0.0,
            endTimeHours = 72.0,
            maxGridSteps = 3000,
        )
        assertRelClose("b3.gelScrotalPeak", maxE2(gelScrotal), extractNumber(raw, "gelScrotalPeak"), tol)
        checked++

        // 4. b4
        val cpa100 = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(5L, 0.0, CompoundId.CPA, AdministrationRoute.ORAL, 100.0)),
            profile = stdProfile,
            startTimeHours = 0.0,
            endTimeHours = 120.0,
            maxGridSteps = 3000,
        )
        assertRelClose("b4.cpa100Peak", maxCpa(cpa100), extractNumber(raw, "cpa100Peak"), tol)
        checked++

        // 5. b5
        val dutDoses = (0 until 90).map { d ->
            DoseEvent(100L + d, (d * 24).toDouble(), CompoundId.DUT, AdministrationRoute.ORAL, 0.5)
        }
        val dutSim = OpenHrtKernel.simulateMultiDrugPK(
            events = dutDoses,
            profile = stdProfile,
            startTimeHours = 89.0 * 24.0,
            endTimeHours = 210.0 * 24.0,
            maxGridSteps = 3000,
        )
        val dutLastIdx = dutSim.size - 1
        assertRelClose("b5.dutLastPlasma", dutSim.dutasterideNgMlAt(dutLastIdx), extractNumber(raw, "dutLastPlasma"), tol)
        assertRelClose("b5.dutLastDhtSupp", dutSim.dhtSuppressionPctAt(dutLastIdx), extractNumber(raw, "dutLastDhtSupp"), tol)
        checked += 2

        val leupSim = OpenHrtKernel.simulateMultiDrugPK(
            events = listOf(DoseEvent(300L, 0.0, CompoundId.LEUP, AdministrationRoute.INJECTION_IM, 7.5)),
            profile = stdProfile.copy(endogenousTNgDl = 450.0),
            startTimeHours = 0.0,
            endTimeHours = 28.0 * 24.0,
            maxGridSteps = 3000,
        )
        val leupLastIdx = leupSim.size - 1
        assertRelClose("b5.leupLastPeptide", leupSim.gnrhPeptideNgMlAt(leupLastIdx), extractNumber(raw, "leupLastPeptide"), tol)
        assertRelClose("b5.leupLastT", leupSim.testosteroneNgDlAt(leupLastIdx), extractNumber(raw, "leupLastT"), tol)
        checked += 2

        // 6. b6
        val bind = OpenHrtKernel.solveSteroidBinding(150.0, 650.0, 60.0, 43.0, 0.0)
        assertRelClose("b6.shbgFreeE2Pct", bind.freeE2Pct, extractNumber(raw, "shbgFreeE2Pct"), tol)
        checked++

        val evSched = (0 until 6).map { w ->
            DoseEvent(400L + w, (w * 168).toDouble(), CompoundId.EV, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.SESAME_OIL)
        }
        val fastSched = evSched.map { it.copy(vehicle = DepotVehicle.MCT_OIL, injectionSite = InjectionSite.DELTOID) }
        val fastTruth = OpenHrtKernel.simulateMultiDrugPK(
            events = fastSched,
            profile = stdProfile,
            startTimeHours = 5.0 * 168.0,
            endTimeHours = 6.0 * 168.0,
            maxGridSteps = 3000,
        )
        var day2Idx = -1
        for (i in 0 until fastTruth.size) {
            if (abs(fastTruth.timeHoursAt(i) - (5.0 * 168.0 + 42.0)) < 1.0) {
                day2Idx = i
                break
            }
        }
        check(day2Idx >= 0) { "Failed to locate Day-2 calibration point" }
        val troughIdx = fastTruth.size - 1
        val cal = OpenHrtKernel.calibratePersonalPK(
            events = evSched,
            labs = listOf(
                LabObservation(1L, fastTruth.timeHoursAt(day2Idx), fastTruth.estradiolPgMlAt(day2Idx), AssayPlatform.LC_MS_MS),
                LabObservation(2L, 6.0 * 168.0 - 0.5, fastTruth.estradiolPgMlAt(troughIdx), AssayPlatform.LC_MS_MS),
            ),
            profile = stdProfile,
        )
        val oilEst = cal[CalibrationRouteBucket.E2_INJECTION_OIL]
            ?: throw IllegalStateException("Missing E2_INJECTION_OIL calibration estimate")
        assertRelClose("b6.calAmpScale", oilEst.amplitudeScale, extractNumber(raw, "calAmpScale"), tol)
        assertRelClose("b6.calK1Scale", oilEst.absorptionRateScale, extractNumber(raw, "calK1Scale"), tol)
        assertRelClose("b6.calLogPenalty", cal.logMarginalPenalty, extractNumber(raw, "calLogPenalty"), tol)
        checked += 3

        // 7. b7
        val patchEv = listOf(DoseEvent(500L, 0.0, CompoundId.E2, AdministrationRoute.TRANSDERMAL_PATCH, 1.5, patchReleaseUgPerDay = 100.0))
        val piUt = OpenHrtKernel.computePredictionIntervals(
            events = patchEv,
            profile = stdProfile,
            startTimeHours = 48.0,
            endTimeHours = 96.0,
            method = UncertaintyMethod.UNSCENTED_UT,
        )
        val utMid = piUt.size / 2
        assertRelClose("b7.utMidP50", piUt.p50PgMlAt(utMid), extractNumber(raw, "utMidP50"), tol)
        assertRelClose("b7.utMidP95", piUt.p95PgMlAt(utMid), extractNumber(raw, "utMidP95"), tol)
        checked += 2

        val piQmc = OpenHrtKernel.computePredictionIntervals(
            events = patchEv,
            profile = stdProfile,
            startTimeHours = 48.0,
            endTimeHours = 96.0,
            method = UncertaintyMethod.QUASI_MONTE_CARLO,
            qmcSampleCount = 128,
        )
        val qmcMid = piQmc.size / 2
        assertRelClose("b7.qmcMidP05", piQmc.p05PgMlAt(qmcMid), extractNumber(raw, "qmcMidP05"), tol)
        assertRelClose("b7.qmcMidP50", piQmc.p50PgMlAt(qmcMid), extractNumber(raw, "qmcMidP50"), tol)
        assertRelClose("b7.qmcMidP95", piQmc.p95PgMlAt(qmcMid), extractNumber(raw, "qmcMidP95"), tol)
        checked += 3

        // 8. b8
        val ebMicro = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(601L, 0.0, CompoundId.EB, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.AQUEOUS_MICROCRYSTAL)),
            stdProfile, 0.0, 240.0, 3000,
        )
        assertRelClose("b8.ebMicroPeak", maxE2(ebMicro), extractNumber(raw, "ebMicroPeak"), tol)

        val eenFine15 = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(602L, 0.0, CompoundId.EEN, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.AQUEOUS_MICROCRYSTAL, crystalParticleUm = 15.0)),
            stdProfile, 0.0, 240.0, 3000,
        )
        assertRelClose("b8.eenFine15Peak", maxE2(eenFine15), extractNumber(raw, "eenFine15Peak"), tol)

        val eenMicellar = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(603L, 0.0, CompoundId.EEN, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.AQUEOUS_MICELLAR_EMULSION)),
            stdProfile, 0.0, 168.0, 3000,
        )
        assertRelClose("b8.eenMicellarPeak", maxE2(eenMicellar), extractNumber(raw, "eenMicellarPeak"), tol)

        val eenCd = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(604L, 0.0, CompoundId.EEN, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.AQUEOUS_CYCLODEXTRIN)),
            stdProfile, 0.0, 72.0, 3000,
        )
        assertRelClose("b8.eenCdPeak", maxE2(eenCd), extractNumber(raw, "eenCdPeak"), tol)

        val evEo50 = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(605L, 0.0, CompoundId.EV, AdministrationRoute.INJECTION_IM, 5.0, vehicle = DepotVehicle.ETHYL_OLEATE, concentrationMgMl = 50.0, benzylBenzoateFraction = 0.30)),
            stdProfile, 0.0, 168.0, 3000,
        )
        assertRelClose("b8.evEo50Peak", maxE2(evEo50), extractNumber(raw, "evEo50Peak"), tol)

        val gelCrust06 = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(606L, 0.0, CompoundId.E2, AdministrationRoute.TRANSDERMAL_GEL, 2.0, areaCm2 = 120.0, transdermalBase = TransdermalVehicleBase.HYDROALCOHOLIC_CARBOMER, gelConcentrationPct = 0.60)),
            stdProfile, 0.0, 72.0, 3000,
        )
        assertRelClose("b8.gelCrust06Peak", maxE2(gelCrust06), extractNumber(raw, "gelCrust06Peak"), tol)

        val gelIpm06 = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(607L, 0.0, CompoundId.E2, AdministrationRoute.TRANSDERMAL_GEL, 2.0, areaCm2 = 120.0, transdermalBase = TransdermalVehicleBase.IPM_ENHANCED_GEL, gelConcentrationPct = 0.60)),
            stdProfile, 0.0, 72.0, 3000,
        )
        assertRelClose("b8.gelIpm06Peak", maxE2(gelIpm06), extractNumber(raw, "gelIpm06Peak"), tol)

        val rectE2Wit = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(608L, 0.0, CompoundId.E2, AdministrationRoute.RECTAL, 1.0, suppositoryBase = SuppositoryBase.HARD_FAT_WITEPSOL, rectalDepth = RectalPlacementDepth.LOWER_MIDDLE)),
            stdProfile, 0.0, 36.0, 3000,
        )
        assertRelClose("b8.rectE2WitPeak", maxE2(rectE2Wit), extractNumber(raw, "rectE2WitPeak"), tol)
        assertRelClose("b8.rectE1WitPeak", maxE1(rectE2Wit), extractNumber(raw, "rectE1WitPeak"), tol)

        val vagP4Cocoa = OpenHrtKernel.simulateMultiDrugPK(
            listOf(DoseEvent(609L, 0.0, CompoundId.P4, AdministrationRoute.VAGINAL, 200.0, suppositoryBase = SuppositoryBase.COCOA_BUTTER)),
            stdProfile, 0.0, 48.0, 3000,
        )
        assertRelClose("b8.vagP4Cocoa200Peak", maxP4(vagP4Cocoa), extractNumber(raw, "vagP4Cocoa200Peak"), tol)
        checked += 10

        // Fail-closed JNI guard: inverted time window -> InvalidInputException (-1)
        var caughtInvalid = false
        try {
            OpenHrtKernel.simulateMultiDrugPK(
                events = patchEv,
                profile = stdProfile,
                startTimeHours = 96.0,
                endTimeHours = 12.0,
            )
        } catch (_: OpenHrtException.InvalidInputException) {
            caughtInvalid = true
        }
        check(caughtInvalid) { "Expected OpenHrtException.InvalidInputException on inverted JNI time window" }

        return checked
    }
}

fun main(args: Array<String>) {
    val goldenPath = args.firstOrNull() ?: "../../fixtures/golden_benchmarks.json"
    val count = GoldenParityVerifier.verifyAllGoldenBenchmarks(goldenPath, 1e-9)
    println("[PASS] Kotlin JNI verified $count/25 golden_benchmarks.json vectors (< 1e-9) + fail-closed JNI guard")
}
