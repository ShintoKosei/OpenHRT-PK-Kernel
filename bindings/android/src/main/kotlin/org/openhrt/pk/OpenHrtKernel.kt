package org.openhrt.pk

import java.util.EnumMap

internal object OpenHrtNative {
    init {
        System.loadLibrary("openhrt_pk_jni")
    }

    @JvmStatic
    external fun nativeSimulateMultiDrugPk(
        eventsWire: ByteArray,
        eventsCount: Int,
        bodyWeightKg: Double,
        ageYears: Double,
        albuminGL: Double,
        baselineShbgNmolL: Double,
        endogenousE2PgMl: Double,
        endogenousTNgDl: Double,
        hepaticImpairment: Int,
        startTimeHours: Double,
        endTimeHours: Double,
        maxGridSteps: Int,
    ): DoubleArray

    @JvmStatic
    external fun nativeCalibratePersonalPk(
        eventsWire: ByteArray,
        eventsCount: Int,
        labsWire: ByteArray,
        labsCount: Int,
        bodyWeightKg: Double,
        ageYears: Double,
        albuminGL: Double,
        baselineShbgNmolL: Double,
        endogenousE2PgMl: Double,
        endogenousTNgDl: Double,
        hepaticImpairment: Int,
    ): DoubleArray

    @JvmStatic
    external fun nativeComputePredictionIntervals(
        eventsWire: ByteArray,
        eventsCount: Int,
        bodyWeightKg: Double,
        ageYears: Double,
        albuminGL: Double,
        baselineShbgNmolL: Double,
        endogenousE2PgMl: Double,
        endogenousTNgDl: Double,
        hepaticImpairment: Int,
        startTimeHours: Double,
        endTimeHours: Double,
        method: Int,
        qmcSampleCount: Int,
    ): DoubleArray

    @JvmStatic
    external fun nativeSolveSteroidBinding(
        totalE2PgMl: Double,
        totalTNgDl: Double,
        shbgNmolL: Double,
        albuminGL: Double,
        dhtSuppressionPct: Double,
    ): DoubleArray

    @JvmStatic
    external fun nativeEvalCpaOralNgMl(
        doseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double,
    ): Double

    @JvmStatic
    external fun nativeEvalBicalutamideNgMl(
        racemicDoseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double,
        severeHepaticImpairment: Boolean,
    ): DoubleArray

    @JvmStatic
    external fun nativeEvalHypoexp4Conc(
        activeDoseMg: Double,
        bioavailability: Double,
        clearanceLPerH: Double,
        k1: Double,
        k2: Double,
        k3: Double,
        k4: Double,
        tauHours: Double,
        unitScale: Double,
    ): Double
}

/**
 * Thread-safe Kotlin entrypoint to `OpenHRT-PK-Kernel v1.1.0` (`libopenhrt_pk_jni.so`).
 */
object OpenHrtKernel {
    private const val ROUTE_BUCKET_COUNT = 8
    private const val CAL_HEADER_LEN = 3
    private const val CAL_BUCKET_STRIDE = 8

    fun simulateMultiDrugPK(
        events: List<DoseEvent>,
        profile: PatientProfile,
        startTimeHours: Double,
        endTimeHours: Double,
        maxGridSteps: Int = 600,
    ): SimulationSummary {
        val wire = OpenHrtWirePacker.packDoseEvents(events)
        val raw = OpenHrtNative.nativeSimulateMultiDrugPk(
            eventsWire = wire,
            eventsCount = events.size,
            bodyWeightKg = profile.bodyWeightKg,
            ageYears = profile.ageYears ?: 0.0,
            albuminGL = profile.albuminGL ?: 0.0,
            baselineShbgNmolL = profile.baselineShbgNmolL ?: 0.0,
            endogenousE2PgMl = profile.endogenousE2PgMl.coerceAtLeast(0.0),
            endogenousTNgDl = profile.endogenousTNgDl.coerceAtLeast(0.0),
            hepaticImpairment = profile.hepaticImpairment.wireCode,
            startTimeHours = startTimeHours,
            endTimeHours = endTimeHours,
            maxGridSteps = maxGridSteps,
        )
        OpenHrtException.checkStatus(raw[0])
        return SimulationSummary(raw)
    }

    fun calibratePersonalPK(
        events: List<DoseEvent>,
        labs: List<LabObservation>,
        profile: PatientProfile,
    ): CalibrationResult {
        val evWire = OpenHrtWirePacker.packDoseEvents(events)
        val labWire = OpenHrtWirePacker.packLabObservations(labs)
        val raw = OpenHrtNative.nativeCalibratePersonalPk(
            eventsWire = evWire,
            eventsCount = events.size,
            labsWire = labWire,
            labsCount = labs.size,
            bodyWeightKg = profile.bodyWeightKg,
            ageYears = profile.ageYears ?: 0.0,
            albuminGL = profile.albuminGL ?: 0.0,
            baselineShbgNmolL = profile.baselineShbgNmolL ?: 0.0,
            endogenousE2PgMl = profile.endogenousE2PgMl.coerceAtLeast(0.0),
            endogenousTNgDl = profile.endogenousTNgDl.coerceAtLeast(0.0),
            hepaticImpairment = profile.hepaticImpairment.wireCode,
        )
        OpenHrtException.checkStatus(raw[0])

        val map = EnumMap<CalibrationRouteBucket, RouteCalibrationEstimate>(CalibrationRouteBucket::class.java)
        for (i in 0 until ROUTE_BUCKET_COUNT) {
            val b = CAL_HEADER_LEN + i * CAL_BUCKET_STRIDE
            val bucket = CalibrationRouteBucket.fromWireCode(raw[b + 0].toInt())
            map[bucket] = RouteCalibrationEstimate(
                bucket = bucket,
                amplitudeScale = raw[b + 1],
                absorptionRateScale = raw[b + 2],
                logAmplitudeSd = raw[b + 3],
                phaseIdentifiable = raw[b + 4].toInt() != 0,
                effectiveLabCount = raw[b + 5].toInt(),
                unidentifiablePeakMultiplierLow = raw[b + 6],
                unidentifiablePeakMultiplierHigh = raw[b + 7],
            )
        }
        return CalibrationResult(
            warningCount = raw[1].toInt(),
            logMarginalPenalty = raw[2],
            estimates = map,
        )
    }

    fun computePredictionIntervals(
        events: List<DoseEvent>,
        profile: PatientProfile,
        startTimeHours: Double,
        endTimeHours: Double,
        method: UncertaintyMethod = UncertaintyMethod.UNSCENTED_UT,
        qmcSampleCount: Int = 128,
    ): PredictionIntervalSummary {
        val wire = OpenHrtWirePacker.packDoseEvents(events)
        val raw = OpenHrtNative.nativeComputePredictionIntervals(
            eventsWire = wire,
            eventsCount = events.size,
            bodyWeightKg = profile.bodyWeightKg,
            ageYears = profile.ageYears ?: 0.0,
            albuminGL = profile.albuminGL ?: 0.0,
            baselineShbgNmolL = profile.baselineShbgNmolL ?: 0.0,
            endogenousE2PgMl = profile.endogenousE2PgMl.coerceAtLeast(0.0),
            endogenousTNgDl = profile.endogenousTNgDl.coerceAtLeast(0.0),
            hepaticImpairment = profile.hepaticImpairment.wireCode,
            startTimeHours = startTimeHours,
            endTimeHours = endTimeHours,
            method = method.wireCode,
            qmcSampleCount = qmcSampleCount,
        )
        OpenHrtException.checkStatus(raw[0])
        return PredictionIntervalSummary(raw)
    }

    fun solveSteroidBinding(
        totalE2PgMl: Double,
        totalTNgDl: Double,
        shbgNmolL: Double,
        albuminGL: Double = 43.0,
        dhtSuppressionPct: Double = 0.0,
    ): MultiLigandBinding {
        val r = OpenHrtNative.nativeSolveSteroidBinding(totalE2PgMl, totalTNgDl, shbgNmolL, albuminGL, dhtSuppressionPct)
        return MultiLigandBinding(
            freeE2PgMl = r[0],
            freeE2Pct = r[1],
            nonShbgE2Fraction = r[2],
            freeTNgDl = r[3],
            freeTPct = r[4],
        )
    }

    fun evaluateCpaOralNgMl(
        doseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double,
    ): Double = OpenHrtNative.nativeEvalCpaOralNgMl(doseMg, tauHours, bodyWeightKg)

    fun evaluateBicalutamideNgMl(
        racemicDoseMg: Double,
        tauHours: Double,
        bodyWeightKg: Double,
        severeHepaticImpairment: Boolean = false,
    ): BicalutamideEnantiomerPair {
        val r = OpenHrtNative.nativeEvalBicalutamideNgMl(racemicDoseMg, tauHours, bodyWeightKg, severeHepaticImpairment)
        return BicalutamideEnantiomerPair(activeRNgMl = r[0], inactiveSNgMl = r[1])
    }

    fun evaluateHypoexp4Conc(
        activeDoseMg: Double,
        bioavailability: Double,
        clearanceLPerH: Double,
        k1: Double,
        k2: Double,
        k3: Double,
        k4: Double,
        tauHours: Double,
        unitScale: Double = 1.0,
    ): Double = OpenHrtNative.nativeEvalHypoexp4Conc(
        activeDoseMg,
        bioavailability,
        clearanceLPerH,
        k1,
        k2,
        k3,
        k4,
        tauHours,
        unitScale,
    )
}
