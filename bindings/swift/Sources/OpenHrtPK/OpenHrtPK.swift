import COpenHrtPK
import Foundation

// MARK: - Errors & ABI Verification

public enum OpenHrtError: Error, Sendable, Equatable, LocalizedError {
    case invalidInput
    case kernelPanic
    case unexpectedStatus(Int32)
    case abiLayoutMismatch(String)

    internal static func check(_ status: Int32) throws(OpenHrtError) {
        switch status {
        case Int32(OPENHRT_OK):
            return
        case Int32(OPENHRT_ERR_INVALID_INPUT):
            throw .invalidInput
        case Int32(OPENHRT_ERR_PANIC):
            throw .kernelPanic
        default:
            throw .unexpectedStatus(status)
        }
    }

    public var errorDescription: String? {
        switch self {
        case .invalidInput:
            return "OpenHRT kernel rejected invalid input pointer or length."
        case .kernelPanic:
            return "OpenHRT kernel caught an internal unwind across the C-FFI boundary."
        case .unexpectedStatus(let code):
            return "OpenHRT kernel returned unexpected status code \(code)."
        case .abiLayoutMismatch(let detail):
            return "OpenHRT C-ABI layout mismatch: \(detail)."
        }
    }
}

// MARK: - Domain Enumerations (Exact v1.1.0 FFI Wire Codes)

public enum CompoundId: UInt8, Sendable, Codable, CaseIterable {
    case e2 = 0
    case eb = 1
    case ev = 2
    case ec = 3
    case een = 4
    case eu = 5
    case t = 6
    case tc = 7
    case te = 8
    case tu = 9
    case cpa = 10
    case bica = 11
    case spiro = 12
    case p4 = 13
    case fin = 14
    case dut = 15
    case leup = 16
    case trip = 17
}

public enum AdministrationRoute: UInt8, Sendable, Codable, CaseIterable {
    case injectionIM = 0
    case injectionSC = 1
    case oral = 2
    case sublingual = 3
    case buccal = 4
    case transdermalGel = 5
    case transdermalPatch = 6
    case patchRemove = 7
    case subcutaneousPellet = 8
    case rectal = 9
    case vaginal = 10
    case nasal = 11
}

/// Wire codes match `OpenHrtDoseEventC.vehicle` in `rust/src/ffi.rs` (`0` = unset/default).
public enum DepotVehicle: UInt8, Sendable, Codable, CaseIterable {
    case cottonseedOil = 1
    case castorOil = 2
    case peanutSunflowerOil = 3
    case mctOil = 4
    case aqueousMicrocrystal = 5
    case sesameOil = 6
    case grapeseedOil = 7
    case oliveOil = 8
    case ethylOleate = 9
    case aqueousCyclodextrin = 10
    case aqueousMicellarEmulsion = 11
}

public enum InjectionSite: UInt8, Sendable, Codable, CaseIterable {
    case gluteal = 1
    case vastusLateralis = 2
    case deltoid = 3
    case abdominalSC = 4
}

public enum SkinApplicationSite: UInt8, Sendable, Codable, CaseIterable {
    case forearm = 1
    case abdomen = 2
    case thigh = 3
    case axilla = 4
    case scrotalGenital = 5
}

public enum TopicalCoApplication: UInt8, Sendable, Codable, CaseIterable {
    case none = 0
    case chemicalSunscreen = 1
    case occlusiveMoisturizer = 2
}

/// Wire codes match `OpenHrtDoseEventC.saliva_flow` (`0` = normal, `1` = low, `2` = high).
public enum SalivaFlow: UInt8, Sendable, Codable, CaseIterable {
    case normal = 0
    case low = 1
    case high = 2
}

public enum TransdermalVehicleBase: UInt8, Sendable, Codable, CaseIterable {
    case hydroalcoholicCarbomer = 1
    case propyleneGlycolGel = 2
    case ipmEnhancedGel = 3
    case terpeneOleicGel = 4
    case transcutolGel = 5
    case creamEmulsion = 6
    case octisalateSpray = 7
}

public enum SuppositoryBase: UInt8, Sendable, Codable, CaseIterable {
    case hardFatWitepsol = 1
    case cocoaButter = 2
    case emulsifyingFat = 3
    case oilSoftgelCapsule = 4
    case pegMacrogol = 5
}

public enum RectalPlacementDepth: UInt8, Sendable, Codable, CaseIterable {
    case lowerMiddle = 1
    case upperPortal = 2
}

public enum MucosalLiningType: UInt8, Sendable, Codable, CaseIterable {
    case nativeMucosa = 1
    case keratinizedLining = 2
    case colonicLining = 3
}

public enum AssayPlatform: UInt8, Sendable, Codable, CaseIterable {
    case lcMsMs = 0
    case rocheElecsysIII = 1
    case beckmanAccessSensitive = 2
    case beckmanAccessLegacy = 3
    case unknownImmunoassay = 4
}

public enum CalibrationRouteBucket: UInt8, Sendable, Codable, CaseIterable {
    case e2InjectionOil = 0
    case e2InjectionAqueous = 1
    case e2Pellet = 2
    case e2Patch = 3
    case e2Gel = 4
    case e2Oral = 5
    case e2Sublingual = 6
    case e2Suppository = 7
}

public enum HepaticImpairment: UInt8, Sendable, Codable, CaseIterable {
    case none = 0
    case mildModerate = 1
    case severe = 2
}

public enum CpaMeningiomaRiskTier: UInt8, Sendable, Codable, CaseIterable {
    case none = 0
    case moderate3g = 1
    case elevated10g = 2
}

public enum UncertaintyMethod: UInt8, Sendable, Codable, CaseIterable {
    case unscentedUT = 0
    case quasiMonteCarlo = 1
}

// MARK: - Input Models

public struct PatientProfile: Sendable, Codable, Equatable {
    public var bodyWeightKg: Double
    public var ageYears: Double?
    public var albuminGL: Double?
    public var baselineShbgNmolL: Double?
    public var endogenousE2PgMl: Double
    public var endogenousTNgDl: Double
    public var hepaticImpairment: HepaticImpairment

    public init(
        bodyWeightKg: Double,
        ageYears: Double? = nil,
        albuminGL: Double? = 43.0,
        baselineShbgNmolL: Double? = 45.0,
        endogenousE2PgMl: Double = 0.0,
        endogenousTNgDl: Double = 0.0,
        hepaticImpairment: HepaticImpairment = .none
    ) {
        self.bodyWeightKg = bodyWeightKg
        self.ageYears = ageYears
        self.albuminGL = albuminGL
        self.baselineShbgNmolL = baselineShbgNmolL
        self.endogenousE2PgMl = endogenousE2PgMl
        self.endogenousTNgDl = endogenousTNgDl
        self.hepaticImpairment = hepaticImpairment
    }

    internal func toC() -> OpenHrtPatientProfileC {
        OpenHrtPatientProfileC(
            body_weight_kg: bodyWeightKg,
            age_years: ageYears ?? 0.0,
            albumin_g_l: albuminGL ?? 0.0,
            baseline_shbg_nmol_l: baselineShbgNmolL ?? 0.0,
            endogenous_e2_pg_ml: max(0.0, endogenousE2PgMl),
            endogenous_t_ng_dl: max(0.0, endogenousTNgDl),
            hepatic_impairment: hepaticImpairment.rawValue
        )
    }
}

public struct DoseEvent: Sendable, Codable, Equatable, Identifiable {
    public var id: UInt64
    public var timeHours: Double
    public var compound: CompoundId
    public var route: AdministrationRoute
    public var doseMg: Double

    // Injectable options
    public var vehicle: DepotVehicle?
    public var injectionSite: InjectionSite?
    public var injectionVolumeMl: Double?
    public var benzylAlcoholFraction: Double?
    public var benzylBenzoateFraction: Double?
    public var concentrationMgMl: Double?
    public var crystalParticleUm: Double?

    // Oral / sublingual options
    public var withFood: Bool?
    public var sublingualHoldMinutes: Double?
    public var salivaFlow: SalivaFlow

    // Transdermal options
    public var skinSite: SkinApplicationSite?
    public var areaCm2: Double?
    public var washAfterHours: Double?
    public var coApplication: TopicalCoApplication?
    public var transdermalBase: TransdermalVehicleBase?
    public var gelConcentrationPct: Double?
    public var patchReleaseUgPerDay: Double?
    public var patchId: String?

    // Suppository / mucosal options
    public var suppositoryBase: SuppositoryBase?
    public var rectalDepth: RectalPlacementDepth?
    public var retentionHours: Double?
    public var mucosalLining: MucosalLiningType?

    public init(
        id: UInt64,
        timeHours: Double,
        compound: CompoundId,
        route: AdministrationRoute,
        doseMg: Double,
        vehicle: DepotVehicle? = nil,
        injectionSite: InjectionSite? = nil,
        injectionVolumeMl: Double? = nil,
        benzylAlcoholFraction: Double? = nil,
        benzylBenzoateFraction: Double? = nil,
        concentrationMgMl: Double? = nil,
        crystalParticleUm: Double? = nil,
        withFood: Bool? = nil,
        sublingualHoldMinutes: Double? = nil,
        salivaFlow: SalivaFlow = .normal,
        skinSite: SkinApplicationSite? = nil,
        areaCm2: Double? = nil,
        washAfterHours: Double? = nil,
        coApplication: TopicalCoApplication? = nil,
        transdermalBase: TransdermalVehicleBase? = nil,
        gelConcentrationPct: Double? = nil,
        patchReleaseUgPerDay: Double? = nil,
        patchId: String? = nil,
        suppositoryBase: SuppositoryBase? = nil,
        rectalDepth: RectalPlacementDepth? = nil,
        retentionHours: Double? = nil,
        mucosalLining: MucosalLiningType? = nil
    ) {
        self.id = id
        self.timeHours = timeHours
        self.compound = compound
        self.route = route
        self.doseMg = doseMg
        self.vehicle = vehicle
        self.injectionSite = injectionSite
        self.injectionVolumeMl = injectionVolumeMl
        self.benzylAlcoholFraction = benzylAlcoholFraction
        self.benzylBenzoateFraction = benzylBenzoateFraction
        self.concentrationMgMl = concentrationMgMl
        self.crystalParticleUm = crystalParticleUm
        self.withFood = withFood
        self.sublingualHoldMinutes = sublingualHoldMinutes
        self.salivaFlow = salivaFlow
        self.skinSite = skinSite
        self.areaCm2 = areaCm2
        self.washAfterHours = washAfterHours
        self.coApplication = coApplication
        self.transdermalBase = transdermalBase
        self.gelConcentrationPct = gelConcentrationPct
        self.patchReleaseUgPerDay = patchReleaseUgPerDay
        self.patchId = patchId
        self.suppositoryBase = suppositoryBase
        self.rectalDepth = rectalDepth
        self.retentionHours = retentionHours
        self.mucosalLining = mucosalLining
    }

    internal static func fnv1aNonZero64(_ text: String) -> UInt64 {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in text.utf8 {
            hash ^= UInt64(byte)
            hash &*= 0x0000_0100_0000_01b3
        }
        return hash == 0 ? 1 : hash
    }

    internal func toC() -> OpenHrtDoseEventC {
        let foodCode: Int8 = switch withFood {
        case .none: -1
        case .some(false): 0
        case .some(true): 1
        }
        let patchNum: UInt64 = if let pid = patchId, !pid.isEmpty {
            Self.fnv1aNonZero64(pid)
        } else {
            0
        }
        return OpenHrtDoseEventC(
            id_num: id,
            time_hours: timeHours,
            compound: compound.rawValue,
            route: route.rawValue,
            dose_mg: doseMg,
            vehicle: vehicle?.rawValue ?? 0,
            injection_site: injectionSite?.rawValue ?? 0,
            injection_volume_ml: injectionVolumeMl ?? 0.0,
            benzyl_alcohol_fraction: benzylAlcoholFraction ?? -1.0,
            benzyl_benzoate_fraction: benzylBenzoateFraction ?? -1.0,
            with_food: foodCode,
            sublingual_hold_minutes: sublingualHoldMinutes ?? 0.0,
            saliva_flow: salivaFlow.rawValue,
            skin_site: skinSite?.rawValue ?? 0,
            area_cm2: areaCm2 ?? 0.0,
            wash_after_hours: washAfterHours ?? -1.0,
            co_application: coApplication?.rawValue ?? 0,
            patch_release_ug_per_day: patchReleaseUgPerDay ?? 0.0,
            patch_id_num: patchNum,
            concentration_mg_ml: concentrationMgMl ?? 0.0,
            crystal_particle_um: crystalParticleUm ?? 0.0,
            gel_concentration_pct: gelConcentrationPct ?? 0.0,
            retention_hours: retentionHours ?? 0.0,
            transdermal_base: transdermalBase?.rawValue ?? 0,
            suppository_base: suppositoryBase?.rawValue ?? 0,
            rectal_depth: rectalDepth?.rawValue ?? 0,
            mucosal_lining: mucosalLining?.rawValue ?? 0
        )
    }
}

public struct LabObservation: Sendable, Codable, Equatable, Identifiable {
    public var id: UInt64
    public var timeHours: Double
    public var measuredEstradiolPgMl: Double
    public var assay: AssayPlatform
    public var drawTimeUncertaintyHours: Double?
    public var biotinWithin48h: Bool

    public init(
        id: UInt64,
        timeHours: Double,
        measuredEstradiolPgMl: Double,
        assay: AssayPlatform = .lcMsMs,
        drawTimeUncertaintyHours: Double? = nil,
        biotinWithin48h: Bool = false
    ) {
        self.id = id
        self.timeHours = timeHours
        self.measuredEstradiolPgMl = measuredEstradiolPgMl
        self.assay = assay
        self.drawTimeUncertaintyHours = drawTimeUncertaintyHours
        self.biotinWithin48h = biotinWithin48h
    }

    internal func toC() -> OpenHrtLabObservationC {
        OpenHrtLabObservationC(
            id_num: id,
            time_hours: timeHours,
            measured_value: measuredEstradiolPgMl,
            assay: assay.rawValue,
            draw_time_uncertainty_hours: drawTimeUncertaintyHours ?? 0.0,
            biotin_within_48h: biotinWithin48h ? 1 : 0
        )
    }
}

// MARK: - Output Models

public struct TimePointState: Sendable, Codable, Equatable {
    public let timeHours: Double
    public let estradiolPgMl: Double
    public let freeEstradiolPgMl: Double
    public let freeEstradiolPct: Double
    public let estronePgMl: Double
    public let testosteroneNgDl: Double
    public let freeTestosteroneNgDl: Double
    public let dhtSuppressionPct: Double
    public let shbgNmolL: Double
    public let cpaNgMl: Double
    public let bicalutamideActiveRNgMl: Double
    public let bicalutamideInactiveSNgMl: Double
    public let spiroParentNgMl: Double
    public let spiro7AlphaTmsNgMl: Double
    public let spiroCanrenoneNgMl: Double
    public let spiroActiveEqNgMl: Double
    public let progesteroneNgMl: Double
    public let allopregnanoloneIndex: Double
    public let finasterideNgMl: Double
    public let dutasterideNgMl: Double
    public let gnrhPeptideNgMl: Double
    public let gnrhHpgFactor: Double

    internal init(_ raw: OpenHrtTimePointStateC) {
        self.timeHours = raw.time_hours
        self.estradiolPgMl = raw.estradiol_pg_ml
        self.freeEstradiolPgMl = raw.free_estradiol_pg_ml
        self.freeEstradiolPct = raw.free_estradiol_pct
        self.estronePgMl = raw.estrone_pg_ml
        self.testosteroneNgDl = raw.testosterone_ng_dl
        self.freeTestosteroneNgDl = raw.free_testosterone_ng_dl
        self.dhtSuppressionPct = raw.dht_suppression_pct
        self.shbgNmolL = raw.shbg_nmol_l
        self.cpaNgMl = raw.cpa_ng_ml
        self.bicalutamideActiveRNgMl = raw.bicalutamide_active_r_ng_ml
        self.bicalutamideInactiveSNgMl = raw.bicalutamide_inactive_s_ng_ml
        self.spiroParentNgMl = raw.spiro_parent_ng_ml
        self.spiro7AlphaTmsNgMl = raw.spiro_7alpha_tms_ng_ml
        self.spiroCanrenoneNgMl = raw.spiro_canrenone_ng_ml
        self.spiroActiveEqNgMl = raw.spiro_active_eq_ng_ml
        self.progesteroneNgMl = raw.progesterone_ng_ml
        self.allopregnanoloneIndex = raw.allopregnanolone_index
        self.finasterideNgMl = raw.finasteride_ng_ml
        self.dutasterideNgMl = raw.dutasteride_ng_ml
        self.gnrhPeptideNgMl = raw.gnrh_peptide_ng_ml
        self.gnrhHpgFactor = raw.gnrh_hpg_factor
    }
}

public struct SimulationSummary: Sendable, Codable, Equatable {
    public let timeline: [TimePointState]
    public let cumulativeCpaGrams: Double
    public let cpaMeningiomaRiskTier: CpaMeningiomaRiskTier
}

public struct RouteCalibrationEstimate: Sendable, Codable, Equatable {
    public let bucket: CalibrationRouteBucket
    public let amplitudeScale: Double
    public let absorptionRateScale: Double
    public let logAmplitudeSd: Double
    public let phaseIdentifiable: Bool
    public let effectiveLabCount: UInt32
    public let unidentifiablePeakMultiplierLow: Double
    public let unidentifiablePeakMultiplierHigh: Double

    internal init(_ raw: OpenHrtRouteCalibrationC) {
        self.bucket = CalibrationRouteBucket(rawValue: raw.bucket) ?? .e2InjectionOil
        self.amplitudeScale = raw.amplitude_scale
        self.absorptionRateScale = raw.absorption_rate_scale
        self.logAmplitudeSd = raw.log_amplitude_sd
        self.phaseIdentifiable = raw.phase_identifiable != 0
        self.effectiveLabCount = raw.effective_lab_count
        self.unidentifiablePeakMultiplierLow = raw.peak_mult_lo
        self.unidentifiablePeakMultiplierHigh = raw.peak_mult_hi
    }
}

public struct CalibrationResult: Sendable, Codable, Equatable {
    public let warningCount: UInt32
    public let logMarginalPenalty: Double
    public let estimates: [CalibrationRouteBucket: RouteCalibrationEstimate]

    public subscript(bucket: CalibrationRouteBucket) -> RouteCalibrationEstimate? {
        estimates[bucket]
    }
}

public struct EstradiolQuantilePoint: Sendable, Codable, Equatable {
    public let timeHours: Double
    public let p05PgMl: Double
    public let p25PgMl: Double
    public let p50PgMl: Double
    public let p75PgMl: Double
    public let p95PgMl: Double
    public let meanPgMl: Double
    public let geometricCvPct: Double
    public let probInTargetWindow: Double
    public let probSupraphysiologic: Double

    internal init(_ raw: OpenHrtQuantilePointC) {
        self.timeHours = raw.time_hours
        self.p05PgMl = raw.p05_pg_ml
        self.p25PgMl = raw.p25_pg_ml
        self.p50PgMl = raw.p50_pg_ml
        self.p75PgMl = raw.p75_pg_ml
        self.p95PgMl = raw.p95_pg_ml
        self.meanPgMl = raw.mean_pg_ml
        self.geometricCvPct = raw.geometric_cv_pct
        self.probInTargetWindow = raw.prob_in_target_window
        self.probSupraphysiologic = raw.prob_supraphysiologic
    }
}

public struct PredictionIntervalSummary: Sendable, Codable, Equatable {
    public let isPosteriorCalibrated: Bool
    public let sampleCount: UInt32
    public let points: [EstradiolQuantilePoint]
}

public struct MultiLigandBinding: Sendable, Codable, Equatable {
    public let freeE2PgMl: Double
    public let freeE2Pct: Double
    public let nonShbgE2Fraction: Double
    public let freeTNgDl: Double
    public let freeTPct: Double
}

public struct BicalutamideEnantiomerPair: Sendable, Codable, Equatable {
    public let activeRNgMl: Double
    public let inactiveSNgMl: Double
}

// MARK: - Stateless Thread-Safe Kernel Namespace

public enum OpenHrtKernel {
    /// Verifies at runtime that the imported C header matches the v1.1.0 64-bit struct sizes.
    public static func verifyAbiLayout() throws(OpenHrtError) {
        guard MemoryLayout<OpenHrtDoseEventC>.size == 168 else {
            throw .abiLayoutMismatch("Expected OpenHrtDoseEventC == 168B, got \(MemoryLayout<OpenHrtDoseEventC>.size)B")
        }
        guard MemoryLayout<OpenHrtPatientProfileC>.size == 56 else {
            throw .abiLayoutMismatch("Expected OpenHrtPatientProfileC == 56B, got \(MemoryLayout<OpenHrtPatientProfileC>.size)B")
        }
        guard MemoryLayout<OpenHrtLabObservationC>.size == 48 else {
            throw .abiLayoutMismatch("Expected OpenHrtLabObservationC == 48B, got \(MemoryLayout<OpenHrtLabObservationC>.size)B")
        }
        guard MemoryLayout<OpenHrtTimePointStateC>.size == 176 else {
            throw .abiLayoutMismatch("Expected OpenHrtTimePointStateC == 176B, got \(MemoryLayout<OpenHrtTimePointStateC>.size)B")
        }
        guard MemoryLayout<OpenHrtQuantilePointC>.size == 80 else {
            throw .abiLayoutMismatch("Expected OpenHrtQuantilePointC == 80B, got \(MemoryLayout<OpenHrtQuantilePointC>.size)B")
        }
    }

    public static func simulateMultiDrugPK(
        events: [DoseEvent],
        profile: PatientProfile,
        startTimeHours: Double,
        endTimeHours: Double,
        maxGridSteps: UInt32 = 600
    ) throws(OpenHrtError) -> SimulationSummary {
        let cEvents = events.map { $0.toC() }
        let cProfile = profile.toC()

        let rawBuf: OpenHrtSimBufferC = cEvents.withUnsafeBufferPointer { ptr in
            openhrt_simulate_multi_drug_pk(
                ptr.baseAddress,
                ptr.count,
                cProfile,
                startTimeHours,
                endTimeHours,
                maxGridSteps
            )
        }
        defer { openhrt_free_sim_buffer(rawBuf) }

        try OpenHrtError.check(rawBuf.status)

        var timeline: [TimePointState] = []
        if rawBuf.len > 0, let base = rawBuf.ptr {
            timeline.reserveCapacity(rawBuf.len)
            let buffer = UnsafeBufferPointer(start: base, count: rawBuf.len)
            for item in buffer {
                timeline.append(TimePointState(item))
            }
        }

        return SimulationSummary(
            timeline: timeline,
            cumulativeCpaGrams: rawBuf.cumulative_cpa_grams,
            cpaMeningiomaRiskTier: CpaMeningiomaRiskTier(rawValue: rawBuf.cpa_risk_tier) ?? .none
        )
    }

    public static func calibratePersonalPK(
        events: [DoseEvent],
        labs: [LabObservation],
        profile: PatientProfile
    ) throws(OpenHrtError) -> CalibrationResult {
        let cEvents = events.map { $0.toC() }
        let cLabs = labs.map { $0.toC() }
        let cProfile = profile.toC()

        var rawRes: OpenHrtCalibrationResultC = cEvents.withUnsafeBufferPointer { evPtr in
            cLabs.withUnsafeBufferPointer { labPtr in
                openhrt_calibrate_personal_pk(
                    evPtr.baseAddress,
                    evPtr.count,
                    labPtr.baseAddress,
                    labPtr.count,
                    cProfile
                )
            }
        }

        try OpenHrtError.check(rawRes.status)

        var map: [CalibrationRouteBucket: RouteCalibrationEstimate] = [:]
        withUnsafePointer(to: &rawRes.estimates) { tuplePtr in
            let startPtr = UnsafeRawPointer(tuplePtr).assumingMemoryBound(to: OpenHrtRouteCalibrationC.self)
            let count = Int(OPENHRT_ROUTE_BUCKET_COUNT)
            for i in 0..<count {
                let est = RouteCalibrationEstimate(startPtr[i])
                map[est.bucket] = est
            }
        }

        return CalibrationResult(
            warningCount: rawRes.warning_count,
            logMarginalPenalty: rawRes.log_marginal_penalty,
            estimates: map
        )
    }

    public static func computePredictionIntervals(
        events: [DoseEvent],
        profile: PatientProfile,
        startTimeHours: Double,
        endTimeHours: Double,
        method: UncertaintyMethod = .unscentedUT,
        qmcSampleCount: UInt32 = 128
    ) throws(OpenHrtError) -> PredictionIntervalSummary {
        let cEvents = events.map { $0.toC() }
        let cProfile = profile.toC()

        let rawBuf: OpenHrtQuantileBufferC = cEvents.withUnsafeBufferPointer { ptr in
            openhrt_compute_prediction_intervals(
                ptr.baseAddress,
                ptr.count,
                cProfile,
                startTimeHours,
                endTimeHours,
                method.rawValue,
                qmcSampleCount
            )
        }
        defer { openhrt_free_quantile_buffer(rawBuf) }

        try OpenHrtError.check(rawBuf.status)

        var points: [EstradiolQuantilePoint] = []
        if rawBuf.len > 0, let base = rawBuf.ptr {
            points.reserveCapacity(rawBuf.len)
            let buffer = UnsafeBufferPointer(start: base, count: rawBuf.len)
            for item in buffer {
                points.append(EstradiolQuantilePoint(item))
            }
        }

        return PredictionIntervalSummary(
            isPosteriorCalibrated: rawBuf.is_posterior_calibrated != 0,
            sampleCount: rawBuf.sample_count,
            points: points
        )
    }

    public static func solveSteroidBinding(
        totalE2PgMl: Double,
        totalTNgDl: Double,
        shbgNmolL: Double,
        albuminGL: Double = 43.0,
        dhtSuppressionPct: Double = 0.0
    ) -> MultiLigandBinding {
        let r = openhrt_solve_steroid_binding(totalE2PgMl, totalTNgDl, shbgNmolL, albuminGL, dhtSuppressionPct)
        return MultiLigandBinding(
            freeE2PgMl: r.free_e2_pg_ml,
            freeE2Pct: r.free_e2_pct,
            nonShbgE2Fraction: r.non_shbg_e2_fraction,
            freeTNgDl: r.free_t_ng_dl,
            freeTPct: r.free_t_pct
        )
    }

    public static func evaluateCpaOralNgMl(
        doseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double
    ) -> Double {
        openhrt_eval_cpa_oral_ng_ml(doseMg, tauHours, bodyWeightKg)
    }

    public static func evaluateBicalutamideNgMl(
        racemicDoseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double,
        severeHepaticImpairment: Bool = false
    ) -> BicalutamideEnantiomerPair {
        let r = openhrt_eval_bicalutamide_ng_ml(racemicDoseMg, tauHours, bodyWeightKg, severeHepaticImpairment ? 1 : 0)
        return BicalutamideEnantiomerPair(activeRNgMl: r.active_r_ng_ml, inactiveSNgMl: r.inactive_s_ng_ml)
    }

    public static func evaluateHypoexp4Conc(
        activeDoseMg: Double,
        bioavailability: Double,
        clearanceLPerH: Double,
        k1: Double,
        k2: Double,
        k3: Double,
        k4: Double,
        tauHours: Double,
        unitScale: Double = 1.0
    ) -> Double {
        openhrt_hypoexp4_conc(
            activeDoseMg,
            bioavailability,
            clearanceLPerH,
            k1,
            k2,
            k3,
            k4,
            tauHours,
            unitScale
        )
    }
}
