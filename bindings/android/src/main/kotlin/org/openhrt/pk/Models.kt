package org.openhrt.pk

import java.nio.ByteBuffer
import java.nio.ByteOrder

sealed class OpenHrtException(message: String) : RuntimeException(message) {
    class InvalidInputException : OpenHrtException("OpenHRT kernel rejected invalid input buffer or count (-1).")
    class KernelPanicException : OpenHrtException("OpenHRT kernel caught an internal unwind across FFI (-2).")
    class UnknownStatusException(val code: Int) : OpenHrtException("OpenHRT kernel returned status $code.")

    internal companion object {
        fun checkStatus(statusDouble: Double) {
            when (val code = statusDouble.toInt()) {
                0 -> return
                -1 -> throw InvalidInputException()
                -2 -> throw KernelPanicException()
                else -> throw UnknownStatusException(code)
            }
        }
    }
}

enum class CompoundId(val wireCode: Byte) {
    E2(0),
    EB(1),
    EV(2),
    EC(3),
    EEN(4),
    EU(5),
    T(6),
    TC(7),
    TE(8),
    TU(9),
    CPA(10),
    BICA(11),
    SPIRO(12),
    P4(13),
    FIN(14),
    DUT(15),
    LEUP(16),
    TRIP(17),
}

enum class AdministrationRoute(val wireCode: Byte) {
    INJECTION_IM(0),
    INJECTION_SC(1),
    ORAL(2),
    SUBLINGUAL(3),
    BUCCAL(4),
    TRANSDERMAL_GEL(5),
    TRANSDERMAL_PATCH(6),
    PATCH_REMOVE(7),
    SUBCUTANEOUS_PELLET(8),
    RECTAL(9),
    VAGINAL(10),
    NASAL(11),
}

/** Exact wire codes matching `OpenHrtDoseEventC.vehicle` in `rust/src/ffi.rs` (`0` = unset/default). */
enum class DepotVehicle(val wireCode: Byte) {
    COTTONSEED_OIL(1),
    CASTOR_OIL(2),
    PEANUT_SUNFLOWER_OIL(3),
    MCT_OIL(4),
    AQUEOUS_MICROCRYSTAL(5),
    SESAME_OIL(6),
    GRAPESEED_OIL(7),
    OLIVE_OIL(8),
    ETHYL_OLEATE(9),
    AQUEOUS_CYCLODEXTRIN(10),
    AQUEOUS_MICELLAR_EMULSION(11),
}

enum class InjectionSite(val wireCode: Byte) {
    GLUTEAL(1),
    VASTUS_LATERALIS(2),
    DELTOID(3),
    ABDOMINAL_SC(4),
}

enum class SkinApplicationSite(val wireCode: Byte) {
    FOREARM(1),
    ABDOMEN(2),
    THIGH(3),
    AXILLA(4),
    SCROTAL_GENITAL(5),
}

enum class TopicalCoApplication(val wireCode: Byte) {
    NONE(0),
    CHEMICAL_SUNSCREEN(1),
    OCCLUSIVE_MOISTURIZER(2),
}

enum class SalivaFlow(val wireCode: Byte) {
    NORMAL(0),
    LOW(1),
    HIGH(2),
}

enum class TransdermalVehicleBase(val wireCode: Byte) {
    HYDROALCOHOLIC_CARBOMER(1),
    PROPYLENE_GLYCOL_GEL(2),
    IPM_ENHANCED_GEL(3),
    TERPENE_OLEIC_GEL(4),
    TRANSCUTOL_GEL(5),
    CREAM_EMULSION(6),
    OCTISALATE_SPRAY(7),
}

enum class SuppositoryBase(val wireCode: Byte) {
    HARD_FAT_WITEPSOL(1),
    COCOA_BUTTER(2),
    EMULSIFYING_FAT(3),
    OIL_SOFTGEL_CAPSULE(4),
    PEG_MACROGOL(5),
}

enum class RectalPlacementDepth(val wireCode: Byte) {
    LOWER_MIDDLE(1),
    UPPER_PORTAL(2),
}

enum class MucosalLiningType(val wireCode: Byte) {
    NATIVE_MUCOSA(1),
    KERATINIZED_LINING(2),
    COLONIC_LINING(3),
}

enum class AssayPlatform(val wireCode: Byte) {
    LC_MS_MS(0),
    ROCHE_ELECSYS_III(1),
    BECKMAN_ACCESS_SENSITIVE(2),
    BECKMAN_ACCESS_LEGACY(3),
    UNKNOWN_IMMUNOASSAY(4),
}

enum class CalibrationRouteBucket(val wireCode: Int) {
    E2_INJECTION_OIL(0),
    E2_INJECTION_AQUEOUS(1),
    E2_PELLET(2),
    E2_PATCH(3),
    E2_GEL(4),
    E2_ORAL(5),
    E2_SUBLINGUAL(6),
    E2_SUPPOSITORY(7);

    companion object {
        fun fromWireCode(code: Int): CalibrationRouteBucket =
            entries.firstOrNull { it.wireCode == code } ?: E2_INJECTION_OIL
    }
}

enum class HepaticImpairment(val wireCode: Int) {
    NONE(0),
    MILD_MODERATE(1),
    SEVERE(2),
}

enum class CpaMeningiomaRiskTier(val wireCode: Int) {
    NONE(0),
    MODERATE_3G(1),
    ELEVATED_10G(2);

    companion object {
        fun fromWireCode(code: Int): CpaMeningiomaRiskTier =
            entries.firstOrNull { it.wireCode == code } ?: NONE
    }
}

enum class UncertaintyMethod(val wireCode: Int) {
    UNSCENTED_UT(0),
    QUASI_MONTE_CARLO(1),
}

data class PatientProfile(
    val bodyWeightKg: Double,
    val ageYears: Double? = null,
    val albuminGL: Double? = 43.0,
    val baselineShbgNmolL: Double? = 45.0,
    val endogenousE2PgMl: Double = 0.0,
    val endogenousTNgDl: Double = 0.0,
    val hepaticImpairment: HepaticImpairment = HepaticImpairment.NONE,
)

data class DoseEvent(
    val id: Long,
    val timeHours: Double,
    val compound: CompoundId,
    val route: AdministrationRoute,
    val doseMg: Double,
    // Injectable options
    val vehicle: DepotVehicle? = null,
    val injectionSite: InjectionSite? = null,
    val injectionVolumeMl: Double? = null,
    val benzylAlcoholFraction: Double? = null,
    val benzylBenzoateFraction: Double? = null,
    val concentrationMgMl: Double? = null,
    val crystalParticleUm: Double? = null,
    // Oral / sublingual options
    val withFood: Boolean? = null,
    val sublingualHoldMinutes: Double? = null,
    val salivaFlow: SalivaFlow = SalivaFlow.NORMAL,
    // Transdermal options
    val skinSite: SkinApplicationSite? = null,
    val areaCm2: Double? = null,
    val washAfterHours: Double? = null,
    val coApplication: TopicalCoApplication? = null,
    val transdermalBase: TransdermalVehicleBase? = null,
    val gelConcentrationPct: Double? = null,
    val patchReleaseUgPerDay: Double? = null,
    val patchId: String? = null,
    // Suppository / mucosal options
    val suppositoryBase: SuppositoryBase? = null,
    val rectalDepth: RectalPlacementDepth? = null,
    val retentionHours: Double? = null,
    val mucosalLining: MucosalLiningType? = null,
)

data class LabObservation(
    val id: Long,
    val timeHours: Double,
    val measuredEstradiolPgMl: Double,
    val assay: AssayPlatform = AssayPlatform.LC_MS_MS,
    val drawTimeUncertaintyHours: Double? = null,
    val biotinWithin48h: Boolean = false,
)

data class TimePointState(
    val timeHours: Double,
    val estradiolPgMl: Double,
    val freeEstradiolPgMl: Double,
    val freeEstradiolPct: Double,
    val estronePgMl: Double,
    val testosteroneNgDl: Double,
    val freeTestosteroneNgDl: Double,
    val dhtSuppressionPct: Double,
    val shbgNmolL: Double,
    val cpaNgMl: Double,
    val bicalutamideActiveRNgMl: Double,
    val bicalutamideInactiveSNgMl: Double,
    val spiroParentNgMl: Double,
    val spiro7AlphaTmsNgMl: Double,
    val spiroCanrenoneNgMl: Double,
    val spiroActiveEqNgMl: Double,
    val progesteroneNgMl: Double,
    val allopregnanoloneIndex: Double,
    val finasterideNgMl: Double,
    val dutasterideNgMl: Double,
    val gnrhPeptideNgMl: Double,
    val gnrhHpgFactor: Double,
)

/**
 * Zero-allocation flyweight wrapper over the contiguous JNI `DoubleArray` returned by
 * `nativeSimulateMultiDrugPk` (`3` header doubles + `22` doubles per time point).
 * Ideal for 120fps Jetpack Compose / Miuix `Canvas` rendering without per-point GC pressure.
 */
class SimulationSummary internal constructor(private val rawFlat: DoubleArray) {
    val size: Int = (rawFlat.size - HEADER_LEN) / STRIDE

    val cpaMeningiomaRiskTier: CpaMeningiomaRiskTier =
        CpaMeningiomaRiskTier.fromWireCode(rawFlat[1].toInt())

    val cumulativeCpaGrams: Double
        get() = rawFlat[2]

    fun timeHoursAt(index: Int): Double = rawFlat[baseOf(index) + 0]
    fun estradiolPgMlAt(index: Int): Double = rawFlat[baseOf(index) + 1]
    fun freeEstradiolPgMlAt(index: Int): Double = rawFlat[baseOf(index) + 2]
    fun freeEstradiolPctAt(index: Int): Double = rawFlat[baseOf(index) + 3]
    fun estronePgMlAt(index: Int): Double = rawFlat[baseOf(index) + 4]
    fun testosteroneNgDlAt(index: Int): Double = rawFlat[baseOf(index) + 5]
    fun freeTestosteroneNgDlAt(index: Int): Double = rawFlat[baseOf(index) + 6]
    fun dhtSuppressionPctAt(index: Int): Double = rawFlat[baseOf(index) + 7]
    fun shbgNmolLAt(index: Int): Double = rawFlat[baseOf(index) + 8]
    fun cpaNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 9]
    fun bicalutamideActiveRNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 10]
    fun bicalutamideInactiveSNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 11]
    fun spiroParentNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 12]
    fun spiro7AlphaTmsNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 13]
    fun spiroCanrenoneNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 14]
    fun spiroActiveEqNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 15]
    fun progesteroneNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 16]
    fun allopregnanoloneIndexAt(index: Int): Double = rawFlat[baseOf(index) + 17]
    fun finasterideNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 18]
    fun dutasterideNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 19]
    fun gnrhPeptideNgMlAt(index: Int): Double = rawFlat[baseOf(index) + 20]
    fun gnrhHpgFactorAt(index: Int): Double = rawFlat[baseOf(index) + 21]

    operator fun get(index: Int): TimePointState {
        val b = baseOf(index)
        return TimePointState(
            timeHours = rawFlat[b + 0],
            estradiolPgMl = rawFlat[b + 1],
            freeEstradiolPgMl = rawFlat[b + 2],
            freeEstradiolPct = rawFlat[b + 3],
            estronePgMl = rawFlat[b + 4],
            testosteroneNgDl = rawFlat[b + 5],
            freeTestosteroneNgDl = rawFlat[b + 6],
            dhtSuppressionPct = rawFlat[b + 7],
            shbgNmolL = rawFlat[b + 8],
            cpaNgMl = rawFlat[b + 9],
            bicalutamideActiveRNgMl = rawFlat[b + 10],
            bicalutamideInactiveSNgMl = rawFlat[b + 11],
            spiroParentNgMl = rawFlat[b + 12],
            spiro7AlphaTmsNgMl = rawFlat[b + 13],
            spiroCanrenoneNgMl = rawFlat[b + 14],
            spiroActiveEqNgMl = rawFlat[b + 15],
            progesteroneNgMl = rawFlat[b + 16],
            allopregnanoloneIndex = rawFlat[b + 17],
            finasterideNgMl = rawFlat[b + 18],
            dutasterideNgMl = rawFlat[b + 19],
            gnrhPeptideNgMl = rawFlat[b + 20],
            gnrhHpgFactor = rawFlat[b + 21],
        )
    }

    fun toList(): List<TimePointState> = List(size) { get(it) }

    private fun baseOf(index: Int): Int {
        if (index < 0 || index >= size) throw IndexOutOfBoundsException("Index $index out of 0..<$size")
        return HEADER_LEN + index * STRIDE
    }

    internal companion object {
        const val HEADER_LEN = 3
        const val STRIDE = 22
    }
}

data class RouteCalibrationEstimate(
    val bucket: CalibrationRouteBucket,
    val amplitudeScale: Double,
    val absorptionRateScale: Double,
    val logAmplitudeSd: Double,
    val phaseIdentifiable: Boolean,
    val effectiveLabCount: Int,
    val unidentifiablePeakMultiplierLow: Double,
    val unidentifiablePeakMultiplierHigh: Double,
)

data class CalibrationResult(
    val warningCount: Int,
    val logMarginalPenalty: Double,
    val estimates: Map<CalibrationRouteBucket, RouteCalibrationEstimate>,
) {
    operator fun get(bucket: CalibrationRouteBucket): RouteCalibrationEstimate? = estimates[bucket]
}

data class EstradiolQuantilePoint(
    val timeHours: Double,
    val p05PgMl: Double,
    val p25PgMl: Double,
    val p50PgMl: Double,
    val p75PgMl: Double,
    val p95PgMl: Double,
    val meanPgMl: Double,
    val geometricCvPct: Double,
    val probInTargetWindow: Double,
    val probSupraphysiologic: Double,
)

/** Zero-allocation flyweight wrapper over contiguous JNI prediction-interval `DoubleArray` (`stride = 10`). */
class PredictionIntervalSummary internal constructor(private val rawFlat: DoubleArray) {
    val size: Int = (rawFlat.size - HEADER_LEN) / STRIDE
    val isPosteriorCalibrated: Boolean = rawFlat[1].toInt() != 0
    val sampleCount: Int = rawFlat[2].toInt()

    fun timeHoursAt(index: Int): Double = rawFlat[baseOf(index) + 0]
    fun p05PgMlAt(index: Int): Double = rawFlat[baseOf(index) + 1]
    fun p25PgMlAt(index: Int): Double = rawFlat[baseOf(index) + 2]
    fun p50PgMlAt(index: Int): Double = rawFlat[baseOf(index) + 3]
    fun p75PgMlAt(index: Int): Double = rawFlat[baseOf(index) + 4]
    fun p95PgMlAt(index: Int): Double = rawFlat[baseOf(index) + 5]
    fun meanPgMlAt(index: Int): Double = rawFlat[baseOf(index) + 6]
    fun geometricCvPctAt(index: Int): Double = rawFlat[baseOf(index) + 7]
    fun probInTargetWindowAt(index: Int): Double = rawFlat[baseOf(index) + 8]
    fun probSupraphysiologicAt(index: Int): Double = rawFlat[baseOf(index) + 9]

    operator fun get(index: Int): EstradiolQuantilePoint {
        val b = baseOf(index)
        return EstradiolQuantilePoint(
            timeHours = rawFlat[b + 0],
            p05PgMl = rawFlat[b + 1],
            p25PgMl = rawFlat[b + 2],
            p50PgMl = rawFlat[b + 3],
            p75PgMl = rawFlat[b + 4],
            p95PgMl = rawFlat[b + 5],
            meanPgMl = rawFlat[b + 6],
            geometricCvPct = rawFlat[b + 7],
            probInTargetWindow = rawFlat[b + 8],
            probSupraphysiologic = rawFlat[b + 9],
        )
    }

    fun toList(): List<EstradiolQuantilePoint> = List(size) { get(it) }

    private fun baseOf(index: Int): Int {
        if (index < 0 || index >= size) throw IndexOutOfBoundsException("Index $index out of 0..<$size")
        return HEADER_LEN + index * STRIDE
    }

    internal companion object {
        const val HEADER_LEN = 3
        const val STRIDE = 10
    }
}

data class MultiLigandBinding(
    val freeE2PgMl: Double,
    val freeE2Pct: Double,
    val nonShbgE2Fraction: Double,
    val freeTNgDl: Double,
    val freeTPct: Double,
)

data class BicalutamideEnantiomerPair(
    val activeRNgMl: Double,
    val inactiveSNgMl: Double,
)

/**
 * Pure JVM wire-format encoder matching the exact 168-byte `OpenHrtDoseEventC` and
 * 48-byte `OpenHrtLabObservationC` offsets in `include/openhrt_pk.h` (v1.1.0).
 */
internal object OpenHrtWirePacker {
    const val DOSE_EVENT_STRIDE = 168
    const val LAB_OBS_STRIDE = 48

    fun fnv1aNonZero64(text: String): Long {
        var hash = -0x340d631b7bdddcdbL // 0xcbf29ce484222325u64
        for (b in text.encodeToByteArray()) {
            hash = hash xor (b.toLong() and 0xFFL)
            hash *= 0x100000001b3L
        }
        return if (hash == 0L) 1L else hash
    }

    fun packDoseEvents(events: List<DoseEvent>): ByteArray {
        if (events.isEmpty()) return ByteArray(0)
        val bytes = ByteArray(events.size * DOSE_EVENT_STRIDE)
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)

        for (i in events.indices) {
            val ev = events[i]
            val base = i * DOSE_EVENT_STRIDE
            val foodByte: Byte = when (ev.withFood) {
                null -> -1
                false -> 0
                true -> 1
            }
            val patchNum = if (!ev.patchId.isNullOrEmpty()) fnv1aNonZero64(ev.patchId) else 0L

            buf.putLong(base + 0, ev.id)
            buf.putDouble(base + 8, ev.timeHours)
            buf.put(base + 16, ev.compound.wireCode)
            buf.put(base + 17, ev.route.wireCode)
            buf.putDouble(base + 24, ev.doseMg)
            buf.put(base + 32, ev.vehicle?.wireCode ?: 0)
            buf.put(base + 33, ev.injectionSite?.wireCode ?: 0)
            buf.putDouble(base + 40, ev.injectionVolumeMl ?: 0.0)
            buf.putDouble(base + 48, ev.benzylAlcoholFraction ?: -1.0)
            buf.putDouble(base + 56, ev.benzylBenzoateFraction ?: -1.0)
            buf.put(base + 64, foodByte)
            buf.putDouble(base + 72, ev.sublingualHoldMinutes ?: 0.0)
            buf.put(base + 80, ev.salivaFlow.wireCode)
            buf.put(base + 81, ev.skinSite?.wireCode ?: 0)
            buf.putDouble(base + 88, ev.areaCm2 ?: 0.0)
            buf.putDouble(base + 96, ev.washAfterHours ?: -1.0)
            buf.put(base + 104, ev.coApplication?.wireCode ?: 0)
            buf.putDouble(base + 112, ev.patchReleaseUgPerDay ?: 0.0)
            buf.putLong(base + 120, patchNum)
            buf.putDouble(base + 128, ev.concentrationMgMl ?: 0.0)
            buf.putDouble(base + 136, ev.crystalParticleUm ?: 0.0)
            buf.putDouble(base + 144, ev.gelConcentrationPct ?: 0.0)
            buf.putDouble(base + 152, ev.retentionHours ?: 0.0)
            buf.put(base + 160, ev.transdermalBase?.wireCode ?: 0)
            buf.put(base + 161, ev.suppositoryBase?.wireCode ?: 0)
            buf.put(base + 162, ev.rectalDepth?.wireCode ?: 0)
            buf.put(base + 163, ev.mucosalLining?.wireCode ?: 0)
        }
        return bytes
    }

    fun packLabObservations(labs: List<LabObservation>): ByteArray {
        if (labs.isEmpty()) return ByteArray(0)
        val bytes = ByteArray(labs.size * LAB_OBS_STRIDE)
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)

        for (i in labs.indices) {
            val lab = labs[i]
            val base = i * LAB_OBS_STRIDE
            buf.putLong(base + 0, lab.id)
            buf.putDouble(base + 8, lab.timeHours)
            buf.putDouble(base + 16, lab.measuredEstradiolPgMl)
            buf.put(base + 24, lab.assay.wireCode)
            buf.putDouble(base + 32, lab.drawTimeUncertaintyHours ?: 0.0)
            buf.put(base + 40, if (lab.biotinWithin48h) 1 else 0)
        }
        return bytes
    }
}
