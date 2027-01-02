import XCTest
@testable import OpenHrtPK

final class OpenHrtPKTests: XCTestCase {
    func testAbiLayoutAndCompoundedSimulation() throws {
        try OpenHrtKernel.verifyAbiLayout()

        let profile = PatientProfile(bodyWeightKg: 65.0, ageYears: 25.0, baselineShbgNmolL: 45.0)

        let eoEvent = DoseEvent(
            id: 1,
            timeHours: 0.0,
            compound: .ev,
            route: .injectionIM,
            doseMg: 5.0
        ).applyingPreset("inj_oil_ethyl_oleate_50")

        let rectalE2 = DoseEvent(
            id: 2,
            timeHours: 144.0,
            compound: .e2,
            route: .rectal,
            doseMg: 1.0
        ).applyingPreset("supp_witepsol_rectal_lower")

        let sim = try OpenHrtKernel.simulateMultiDrugPK(
            events: [eoEvent, rectalE2],
            profile: profile,
            startTimeHours: 0.0,
            endTimeHours: 168.0
        )
        XCTAssertGreaterThan(sim.timeline.count, 100)
        let peakE2 = sim.timeline.map(\.estradiolPgMl).max() ?? 0.0
        XCTAssertGreaterThan(peakE2, 450.0)

        let cal = try OpenHrtKernel.calibratePersonalPK(
            events: [rectalE2],
            labs: [
                LabObservation(
                    id: 10,
                    timeHours: 147.0,
                    measuredEstradiolPgMl: 615.0,
                    assay: .lcMsMs
                )
            ],
            profile: profile
        )
        XCTAssertEqual(cal.estimates.count, 8)
        let suppEst = try XCTUnwrap(cal[.e2Suppository])
        XCTAssertEqual(suppEst.effectiveLabCount, 1)
        XCTAssertGreaterThan(suppEst.amplitudeScale, 0.7)
        XCTAssertLessThan(suppEst.amplitudeScale, 1.4)

        let bands = try OpenHrtKernel.computePredictionIntervals(
            events: [eoEvent],
            profile: profile,
            startTimeHours: 0.0,
            endTimeHours: 168.0,
            method: .unscentedUT
        )
        XCTAssertGreaterThan(bands.points.count, 50)
        let mid = bands.points[bands.points.count / 2]
        XCTAssertLessThanOrEqual(mid.p05PgMl, mid.p50PgMl)
        XCTAssertLessThanOrEqual(mid.p50PgMl, mid.p95PgMl)
    }

    func testFormulationPresetsAndBilingualGuardrails() throws {
        XCTAssertEqual(FormulationPresets.all.count, 18)

        let cdPreset = try XCTUnwrap(FormulationPresets.preset(id: "inj_aq_cyclodextrin_hpbcd"))
        let mcPreset = try XCTUnwrap(FormulationPresets.preset(id: "inj_aq_microcrystal_commercial"))
        XCTAssertEqual(cdPreset.appearance, .waterClearAqueous)
        XCTAssertEqual(mcPreset.appearance, .milkyWhiteSuspension)
        XCTAssertEqual(cdPreset.riskTier, .criticalSpike)

        // Non-destructive preset merge preserves explicit user concentration override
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

        // Guardrail checks
        let cdEvent = DoseEvent(id: 4, timeHours: 0, compound: .een, route: .injectionSC, doseMg: 5.0, vehicle: .aqueousCyclodextrin)
        XCTAssertTrue(cdEvent.guardrailDiagnostics().contains { $0.code == .cyclodextrinNoDepotSpike && $0.severity == .highRisk })

        let crustGel = DoseEvent(id: 5, timeHours: 0, compound: .e2, route: .transdermalGel, doseMg: 2.0, transdermalBase: .hydroalcoholicCarbomer, gelConcentrationPct: 0.60)
        XCTAssertTrue(crustGel.guardrailDiagnostics().contains { $0.code == .highConcGelCrystalCrust })

        let deepRect = DoseEvent(id: 6, timeHours: 0, compound: .e2, route: .rectal, doseMg: 2.0, rectalDepth: .upperPortal)
        let rectCodes = Set(deepRect.guardrailDiagnostics().map(\.code))
        XCTAssertTrue(rectCodes.contains(.rectalUpperPortalFirstPass))
        XCTAssertTrue(rectCodes.contains(.suppositoryMucosalSaturation))
    }
}
