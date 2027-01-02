package org.openhrt.pk

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class AbiPackingTest {
    @Test
    fun `168-byte OpenHrtDoseEventC wire packing matches exact C-ABI offsets and sentinels`() {
        val defaultEv = DoseEvent(
            id = 42L,
            timeHours = 12.5,
            compound = CompoundId.EV,
            route = AdministrationRoute.INJECTION_IM,
            doseMg = 5.0,
            vehicle = DepotVehicle.SESAME_OIL,
        )
        val packedDefault = OpenHrtWirePacker.packDoseEvents(listOf(defaultEv))
        assertEquals(168, packedDefault.size)

        val buf0 = ByteBuffer.wrap(packedDefault).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals(42L, buf0.getLong(0))
        assertEquals(12.5, buf0.getDouble(8))
        assertEquals(2.toByte(), buf0.get(16)) // EV = 2
        assertEquals(0.toByte(), buf0.get(17)) // INJECTION_IM = 0
        assertEquals(5.0, buf0.getDouble(24))
        assertEquals(6.toByte(), buf0.get(32)) // SESAME_OIL = 6 in ffi.rs!
        assertEquals(-1.0, buf0.getDouble(48)) // unset BA MUST be -1.0 (0.0 means explicit 0% BA)
        assertEquals(-1.0, buf0.getDouble(56)) // unset BB MUST be -1.0
        assertEquals((-1).toByte(), buf0.get(64)) // unset with_food MUST be -1
        assertEquals(-1.0, buf0.getDouble(96)) // unset wash_after_hours MUST be -1.0
        assertEquals(0L, buf0.getLong(120))
        assertEquals(0.0, buf0.getDouble(128))
        assertEquals(0.toByte(), buf0.get(160))

        val compEv = DoseEvent(
            id = 99L,
            timeHours = 144.0,
            compound = CompoundId.E2,
            route = AdministrationRoute.RECTAL,
            doseMg = 1.0,
            concentrationMgMl = 50.0,
            crystalParticleUm = 15.0,
            gelConcentrationPct = 0.60,
            retentionHours = 1.5,
            transdermalBase = TransdermalVehicleBase.IPM_ENHANCED_GEL,
            suppositoryBase = SuppositoryBase.PEG_MACROGOL,
            rectalDepth = RectalPlacementDepth.UPPER_PORTAL,
            mucosalLining = MucosalLiningType.KERATINIZED_LINING,
            patchId = "patch-left-hip",
        )
        val packedComp = OpenHrtWirePacker.packDoseEvents(listOf(compEv))
        val buf1 = ByteBuffer.wrap(packedComp).order(ByteOrder.LITTLE_ENDIAN)
        assertNotEquals(0L, buf1.getLong(120))
        assertEquals(50.0, buf1.getDouble(128))
        assertEquals(15.0, buf1.getDouble(136))
        assertEquals(0.60, buf1.getDouble(144))
        assertEquals(1.5, buf1.getDouble(152))
        assertEquals(3.toByte(), buf1.get(160)) // IPM_ENHANCED_GEL = 3
        assertEquals(5.toByte(), buf1.get(161)) // PEG_MACROGOL = 5
        assertEquals(2.toByte(), buf1.get(162)) // UPPER_PORTAL = 2
        assertEquals(2.toByte(), buf1.get(163)) // KERATINIZED_LINING = 2
    }

    @Test
    fun `48-byte OpenHrtLabObservationC wire packing matches exact C-ABI offsets`() {
        val lab = LabObservation(
            id = 7L,
            timeHours = 167.5,
            measuredEstradiolPgMl = 142.0,
            assay = AssayPlatform.ROCHE_ELECSYS_III,
            drawTimeUncertaintyHours = 0.5,
            biotinWithin48h = true,
        )
        val bytes = OpenHrtWirePacker.packLabObservations(listOf(lab))
        assertEquals(48, bytes.size)
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals(7L, buf.getLong(0))
        assertEquals(167.5, buf.getDouble(8))
        assertEquals(142.0, buf.getDouble(16))
        assertEquals(1.toByte(), buf.get(24))
        assertEquals(0.5, buf.getDouble(32))
        assertEquals(1.toByte(), buf.get(40))
    }

    @Test
    fun `18 formulation presets and 9 bilingual guardrail codes match TypeScript reference`() {
        assertEquals(18, FormulationPresets.all.size)
        assertEquals(EvidenceTier.TIER_A_HUMAN_PK, FormulationPresets.resolveEvidenceTier("inj_aq_microcrystal_commercial", CompoundId.EC))
        assertEquals(EvidenceTier.TIER_C_INDIRECT_LITERATURE, FormulationPresets.resolveEvidenceTier("inj_aq_microcrystal_commercial", CompoundId.EB))
        assertEquals(EvidenceTier.TIER_A_HUMAN_PK, FormulationPresets.resolveEvidenceTier("inj_aq_cyclodextrin_hpbcd", CompoundId.P4))
        assertEquals(EvidenceTier.TIER_C_INDIRECT_LITERATURE, FormulationPresets.resolveEvidenceTier("inj_aq_cyclodextrin_hpbcd", CompoundId.EEN))
        assertEquals(EvidenceTier.TIER_A_HUMAN_PK, FormulationPresets.resolveEvidenceTier("supp_oil_softgel_punctured", CompoundId.P4))
        assertEquals(EvidenceTier.TIER_C_INDIRECT_LITERATURE, FormulationPresets.resolveEvidenceTier("supp_oil_softgel_punctured", CompoundId.E2))

        val cdPreset = assertNotNull(FormulationPresets.get("inj_aq_cyclodextrin_hpbcd"))
        val mcPreset = assertNotNull(FormulationPresets.get("inj_aq_microcrystal_commercial"))
        assertEquals(PhysicalAppearanceHint.WATER_CLEAR_AQUEOUS, cdPreset.appearance)
        assertEquals(PhysicalAppearanceHint.MILKY_WHITE_SUSPENSION, mcPreset.appearance)
        assertEquals(PresetRiskTier.CRITICAL_SPIKE, cdPreset.riskTier)

        // Non-destructive preset merge preserves explicit user concentration override
        val merged = DoseEvent(
            id = 10L,
            timeHours = 0.0,
            compound = CompoundId.EEN,
            route = AdministrationRoute.INJECTION_SC,
            doseMg = 4.5,
            concentrationMgMl = 50.0,
        ).withPreset("inj_oil_mct_compounded_40")
        assertEquals(DepotVehicle.MCT_OIL, merged.vehicle)
        assertEquals(50.0, merged.concentrationMgMl)
        assertEquals(0.20, merged.benzylBenzoateFraction)

        // Bilingual safety guardrails
        val cdEv = DoseEvent(
            id = 11L,
            timeHours = 0.0,
            compound = CompoundId.EEN,
            route = AdministrationRoute.INJECTION_SC,
            doseMg = 5.0,
            vehicle = DepotVehicle.AQUEOUS_CYCLODEXTRIN,
        )
        assertTrue(cdEv.guardrailDiagnostics().any {
            it.code == GuardrailCode.CYCLODEXTRIN_NO_DEPOT_SPIKE && it.severity == GuardrailSeverity.HIGH_RISK
        })

        val crustEv = DoseEvent(
            id = 12L,
            timeHours = 0.0,
            compound = CompoundId.E2,
            route = AdministrationRoute.TRANSDERMAL_GEL,
            doseMg = 2.0,
            transdermalBase = TransdermalVehicleBase.HYDROALCOHOLIC_CARBOMER,
            gelConcentrationPct = 0.60,
        )
        assertTrue(crustEv.guardrailDiagnostics().any { it.code == GuardrailCode.HIGH_CONC_GEL_CRYSTAL_CRUST })

        val deepRect = DoseEvent(
            id = 13L,
            timeHours = 0.0,
            compound = CompoundId.E2,
            route = AdministrationRoute.RECTAL,
            doseMg = 2.0,
            rectalDepth = RectalPlacementDepth.UPPER_PORTAL,
        )
        val codes = deepRect.guardrailDiagnostics().map { it.code }.toSet()
        assertTrue(GuardrailCode.RECTAL_UPPER_PORTAL_FIRST_PASS in codes)
        assertTrue(GuardrailCode.SUPPOSITORY_MUCOSAL_SATURATION in codes)
    }
}
