import Foundation
import XCTest
@testable import OpenHrtPK

private struct GoldenBenchmarksFixture: Decodable {
    struct B1: Decodable {
        let g4: Double
    }
    struct B2: Decodable {
        let evSesameMid: Double
        let evSesamePeak: Double
        let evMctPeak: Double
        let ecAqPeak: Double
    }
    struct B3: Decodable {
        let gelScrotalPeak: Double
    }
    struct B4: Decodable {
        let cpa100Peak: Double
    }
    struct B5: Decodable {
        let dutLastPlasma: Double
        let dutLastDhtSupp: Double
        let leupLastPeptide: Double
        let leupLastT: Double
    }
    struct B6: Decodable {
        let shbgFreeE2Pct: Double
        let calAmpScale: Double
        let calK1Scale: Double
        let calLogPenalty: Double
    }
    struct B7: Decodable {
        let utMidP50: Double
        let utMidP95: Double
        let qmcMidP05: Double
        let qmcMidP50: Double
        let qmcMidP95: Double
    }
    struct B8: Decodable {
        let ebMicroPeak: Double
        let eenFine15Peak: Double
        let eenMicellarPeak: Double
        let eenCdPeak: Double
        let evEo50Peak: Double
        let gelCrust06Peak: Double
        let gelIpm06Peak: Double
        let rectE2WitPeak: Double
        let rectE1WitPeak: Double
        let vagP4Cocoa200Peak: Double
    }

    let b1: B1
    let b2: B2
    let b3: B3
    let b4: B4
    let b5: B5
    let b6: B6
    let b7: B7
    let b8: B8
}

final class OpenHrtPKTests: XCTestCase {
    private func assertRelClose(
        _ label: String,
        _ got: Double,
        _ expected: Double,
        tol: Double = 1e-9,
        file: StaticString = #filePath,
        line: UInt = #line
    ) {
        let denom = max(1e-12, abs(expected))
        let rel = abs(got - expected) / denom
        XCTAssertLessThan(
            rel,
            tol,
            "\(label): got=\(got), expected=\(expected), relErr=\(rel) >= \(tol)",
            file: file,
            line: line
        )
    }

    func testSharedGoldenBenchmarksParityUnder1e9() throws {
        try OpenHrtKernel.verifyAbiLayout()

        let goldenURL: URL
        if let overridePath = ProcessInfo.processInfo.environment["OPENHRT_GOLDEN_PATH"], !overridePath.isEmpty {
            goldenURL = URL(fileURLWithPath: overridePath)
        } else {
            let repoRoot = URL(fileURLWithPath: #filePath)
                .deletingLastPathComponent() // OpenHrtPKTests
                .deletingLastPathComponent() // Tests
                .deletingLastPathComponent() // swift
                .deletingLastPathComponent() // bindings
                .deletingLastPathComponent() // repo root
            goldenURL = repoRoot.appendingPathComponent("fixtures/golden_benchmarks.json")
        }

        let rawData = try Data(contentsOf: goldenURL)
        let golden = try JSONDecoder().decode(GoldenBenchmarksFixture.self, from: rawData)
        let stdProfile = PatientProfile(
            bodyWeightKg: 70.0,
            ageYears: 26.0,
            albuminGL: 43.0,
            baselineShbgNmolL: 45.0,
            endogenousE2PgMl: 0.0,
            endogenousTNgDl: 0.0
        )

        // b1.g4: 4-compartment unit hypoexponential transit kernel
        let g4 = OpenHrtKernel.evaluateHypoexp4Conc(
            activeDoseMg: 1.0,
            bioavailability: 1.0,
            clearanceLPerH: 1.0,
            k1: 0.0216,
            k2: 0.041,
            k3: 0.070,
            k4: 4.50,
            tauHours: 24.0,
            unitScale: 1.0
        )
        assertRelClose("b1.g4", g4, golden.b1.g4)

        // b2: Injectable esters
        let evSesame = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 1, timeHours: 0.0, compound: .ev, route: .injectionIM, doseMg: 5.0, vehicle: .sesameOil)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 240.0,
            maxGridSteps: 3000
        )
        assertRelClose("b2.evSesameMid", evSesame.timeline[evSesame.timeline.count / 2].estradiolPgMl, golden.b2.evSesameMid)
        assertRelClose("b2.evSesamePeak", evSesame.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b2.evSesamePeak)

        let evMct = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 2, timeHours: 0.0, compound: .ev, route: .injectionIM, doseMg: 5.0, vehicle: .mctOil)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 240.0,
            maxGridSteps: 3000
        )
        assertRelClose("b2.evMctPeak", evMct.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b2.evMctPeak)

        let ecAq = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 3, timeHours: 0.0, compound: .ec, route: .injectionIM, doseMg: 5.0, vehicle: .aqueousMicrocrystal)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 360.0,
            maxGridSteps: 3000
        )
        assertRelClose("b2.ecAqPeak", ecAq.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b2.ecAqPeak)

        // b3: Transdermal scrotal gel
        let gelScrotal = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 4, timeHours: 0.0, compound: .e2, route: .transdermalGel, doseMg: 1.0, skinSite: .scrotalGenital, areaCm2: 150.0)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 72.0,
            maxGridSteps: 3000
        )
        assertRelClose("b3.gelScrotalPeak", gelScrotal.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b3.gelScrotalPeak)

        // b4: CPA 100 mg oral
        let cpa100 = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 5, timeHours: 0.0, compound: .cpa, route: .oral, doseMg: 100.0)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 120.0,
            maxGridSteps: 3000
        )
        assertRelClose("b4.cpa100Peak", cpa100.timeline.map(\.cpaNgMl).max() ?? 0.0, golden.b4.cpa100Peak)

        // b5: Dutasteride Michaelis-Menten & Leuprorelin PLGA
        let dutEvents = (0..<90).map { d in
            DoseEvent(id: UInt64(100 + d), timeHours: Double(d * 24), compound: .dut, route: .oral, doseMg: 0.5)
        }
        let dutSim = try OpenHrtKernel.simulateMultiDrugPK(
            events: dutEvents,
            profile: stdProfile,
            startTimeHours: 89.0 * 24.0,
            endTimeHours: 210.0 * 24.0,
            maxGridSteps: 3000
        )
        let dutLast = try XCTUnwrap(dutSim.timeline.last)
        assertRelClose("b5.dutLastPlasma", dutLast.dutasterideNgMl, golden.b5.dutLastPlasma)
        assertRelClose("b5.dutLastDhtSupp", dutLast.dhtSuppressionPct, golden.b5.dutLastDhtSupp)

        var leupProfile = stdProfile
        leupProfile.endogenousTNgDl = 450.0
        let leupSim = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 300, timeHours: 0.0, compound: .leup, route: .injectionIM, doseMg: 7.5)],
            profile: leupProfile,
            startTimeHours: 0.0,
            endTimeHours: 28.0 * 24.0,
            maxGridSteps: 3000
        )
        let leupLast = try XCTUnwrap(leupSim.timeline.last)
        assertRelClose("b5.leupLastPeptide", leupLast.gnrhPeptideNgMl, golden.b5.leupLastPeptide)
        assertRelClose("b5.leupLastT", leupLast.testosteroneNgDl, golden.b5.leupLastT)

        // b6: SHBG binding & 2-phase coordinate-MAP calibration
        let bind = OpenHrtKernel.solveSteroidBinding(
            totalE2PgMl: 150.0,
            totalTNgDl: 650.0,
            shbgNmolL: 60.0,
            albuminGL: 43.0,
            dhtSuppressionPct: 0.0
        )
        assertRelClose("b6.shbgFreeE2Pct", bind.freeE2Pct, golden.b6.shbgFreeE2Pct)

        let evSched = (0..<6).map { w in
            DoseEvent(id: UInt64(400 + w), timeHours: Double(w * 168), compound: .ev, route: .injectionIM, doseMg: 5.0, vehicle: .sesameOil)
        }
        let fastSched = (0..<6).map { w in
            DoseEvent(id: UInt64(400 + w), timeHours: Double(w * 168), compound: .ev, route: .injectionIM, doseMg: 5.0, vehicle: .mctOil, injectionSite: .deltoid)
        }
        let fastTruth = try OpenHrtKernel.simulateMultiDrugPK(
            events: fastSched,
            profile: stdProfile,
            startTimeHours: 5.0 * 168.0,
            endTimeHours: 6.0 * 168.0,
            maxGridSteps: 3000
        )
        let day2 = try XCTUnwrap(fastTruth.timeline.first { abs($0.timeHours - (5.0 * 168.0 + 42.0)) < 1.0 })
        let trough = try XCTUnwrap(fastTruth.timeline.last)
        let cal = try OpenHrtKernel.calibratePersonalPK(
            events: evSched,
            labs: [
                LabObservation(id: 1, timeHours: day2.timeHours, measuredEstradiolPgMl: day2.estradiolPgMl, assay: .lcMsMs),
                LabObservation(id: 2, timeHours: 6.0 * 168.0 - 0.5, measuredEstradiolPgMl: trough.estradiolPgMl, assay: .lcMsMs),
            ],
            profile: stdProfile
        )
        let oilEst = try XCTUnwrap(cal[.e2InjectionOil])
        assertRelClose("b6.calAmpScale", oilEst.amplitudeScale, golden.b6.calAmpScale)
        assertRelClose("b6.calK1Scale", oilEst.absorptionRateScale, golden.b6.calK1Scale)
        assertRelClose("b6.calLogPenalty", cal.logMarginalPenalty, golden.b6.calLogPenalty)

        // b7: UT & Halton QMC prediction intervals
        let patchEv = [DoseEvent(id: 500, timeHours: 0.0, compound: .e2, route: .transdermalPatch, doseMg: 1.5, patchReleaseUgPerDay: 100.0)]
        let piUt = try OpenHrtKernel.computePredictionIntervals(
            events: patchEv,
            profile: stdProfile,
            startTimeHours: 48.0,
            endTimeHours: 96.0,
            method: .unscentedUT
        )
        let utMid = piUt.points[piUt.points.count / 2]
        assertRelClose("b7.utMidP50", utMid.p50PgMl, golden.b7.utMidP50)
        assertRelClose("b7.utMidP95", utMid.p95PgMl, golden.b7.utMidP95)

        let piQmc = try OpenHrtKernel.computePredictionIntervals(
            events: patchEv,
            profile: stdProfile,
            startTimeHours: 48.0,
            endTimeHours: 96.0,
            method: .quasiMonteCarlo,
            qmcSampleCount: 128
        )
        let qmcMid = piQmc.points[piQmc.points.count / 2]
        assertRelClose("b7.qmcMidP05", qmcMid.p05PgMl, golden.b7.qmcMidP05)
        assertRelClose("b7.qmcMidP50", qmcMid.p50PgMl, golden.b7.qmcMidP50)
        assertRelClose("b7.qmcMidP95", qmcMid.p95PgMl, golden.b7.qmcMidP95)

        // b8: v1.1+ compounded & non-standard formulation golden vectors
        let ebMicro = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 601, timeHours: 0.0, compound: .eb, route: .injectionIM, doseMg: 5.0, vehicle: .aqueousMicrocrystal)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 240.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.ebMicroPeak", ebMicro.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.ebMicroPeak)

        let eenFine15 = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 602, timeHours: 0.0, compound: .een, route: .injectionIM, doseMg: 5.0, vehicle: .aqueousMicrocrystal, crystalParticleUm: 15.0)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 240.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.eenFine15Peak", eenFine15.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.eenFine15Peak)

        let eenMicellar = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 603, timeHours: 0.0, compound: .een, route: .injectionIM, doseMg: 5.0, vehicle: .aqueousMicellarEmulsion)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 168.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.eenMicellarPeak", eenMicellar.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.eenMicellarPeak)

        let eenCd = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 604, timeHours: 0.0, compound: .een, route: .injectionIM, doseMg: 5.0, vehicle: .aqueousCyclodextrin)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 72.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.eenCdPeak", eenCd.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.eenCdPeak)

        let evEo50 = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 605, timeHours: 0.0, compound: .ev, route: .injectionIM, doseMg: 5.0, vehicle: .ethylOleate, benzylBenzoateFraction: 0.30, concentrationMgMl: 50.0)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 168.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.evEo50Peak", evEo50.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.evEo50Peak)

        let gelCrust06 = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 606, timeHours: 0.0, compound: .e2, route: .transdermalGel, doseMg: 2.0, areaCm2: 120.0, transdermalBase: .hydroalcoholicCarbomer, gelConcentrationPct: 0.60)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 72.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.gelCrust06Peak", gelCrust06.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.gelCrust06Peak)

        let gelIpm06 = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 607, timeHours: 0.0, compound: .e2, route: .transdermalGel, doseMg: 2.0, areaCm2: 120.0, transdermalBase: .ipmEnhancedGel, gelConcentrationPct: 0.60)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 72.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.gelIpm06Peak", gelIpm06.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.gelIpm06Peak)

        let rectE2Wit = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 608, timeHours: 0.0, compound: .e2, route: .rectal, doseMg: 1.0, suppositoryBase: .hardFatWitepsol, rectalDepth: .lowerMiddle)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 36.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.rectE2WitPeak", rectE2Wit.timeline.map(\.estradiolPgMl).max() ?? 0.0, golden.b8.rectE2WitPeak)
        assertRelClose("b8.rectE1WitPeak", rectE2Wit.timeline.map(\.estronePgMl).max() ?? 0.0, golden.b8.rectE1WitPeak)

        let vagP4Cocoa = try OpenHrtKernel.simulateMultiDrugPK(
            events: [DoseEvent(id: 609, timeHours: 0.0, compound: .p4, route: .vaginal, doseMg: 200.0, suppositoryBase: .cocoaButter)],
            profile: stdProfile,
            startTimeHours: 0.0,
            endTimeHours: 48.0,
            maxGridSteps: 3000
        )
        assertRelClose("b8.vagP4Cocoa200Peak", vagP4Cocoa.timeline.map(\.progesteroneNgMl).max() ?? 0.0, golden.b8.vagP4Cocoa200Peak)
    }

    func testFormulationPresetsDynamicEvidenceTiersAndGuardrails() throws {
        XCTAssertEqual(FormulationPresets.all.count, 18)

        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_microcrystal_commercial", compound: .ec), .tierAHumanPk)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_microcrystal_commercial", compound: .eb), .tierCIndirectLiterature)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_microcrystal_commercial", compound: .e2), .tierCIndirectLiterature)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_microcrystal_commercial", compound: .t), .tierCIndirectLiterature)

        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_cyclodextrin_hpbcd", compound: .p4), .tierAHumanPk)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_aq_cyclodextrin_hpbcd", compound: .een), .tierCIndirectLiterature)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "supp_oil_softgel_punctured", compound: .p4), .tierAHumanPk)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "supp_oil_softgel_punctured", compound: .e2), .tierCIndirectLiterature)
        XCTAssertEqual(FormulationPresets.resolveEvidenceTier(id: "inj_oil_castor_depot_10", compound: .eu), .tierCIndirectLiterature)

        let customMct = DoseEvent(
            id: 3,
            timeHours: 0.0,
            compound: .een,
            route: .injectionSC,
            doseMg: 4.0,
            concentrationMgMl: 50.0
        ).applyingPreset("inj_oil_mct_compounded_40")
        XCTAssertEqual(customMct.vehicle, .mctOil)
        XCTAssertEqual(customMct.concentrationMgMl, 50.0)
        XCTAssertEqual(customMct.benzylBenzoateFraction, 0.20)

        let cdEvent = DoseEvent(id: 4, timeHours: 0, compound: .een, route: .injectionSC, doseMg: 5.0, vehicle: .aqueousCyclodextrin)
        XCTAssertTrue(cdEvent.guardrailDiagnostics().contains { $0.code == .cyclodextrinNoDepotSpike && $0.severity == .highRisk })
    }
}
