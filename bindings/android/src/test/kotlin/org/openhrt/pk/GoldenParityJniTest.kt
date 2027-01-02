package org.openhrt.pk

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

class GoldenParityJniTest {
    @Test
    fun `Kotlin JNI matches shared golden_benchmarks json within 1e-9`() {
        val requireJni = System.getProperty("openhrt.require.jni") == "1" ||
            System.getenv("OPENHRT_REQUIRE_JNI") == "1"
        val candidates = listOf(
            "../../fixtures/golden_benchmarks.json",
            "fixtures/golden_benchmarks.json",
        )
        val goldenFile = candidates.map(::File).firstOrNull { it.exists() }
            ?: error("Unable to locate fixtures/golden_benchmarks.json")

        val count = try {
            GoldenParityVerifier.verifyAllGoldenBenchmarks(goldenFile.absolutePath, 1e-9)
        } catch (e: UnsatisfiedLinkError) {
            if (requireJni) throw e
            println("[SKIP] libopenhrt_pk_jni not in java.library.path during pure-JVM unit run; enforced in CI")
            return
        }
        assertEquals(25, count)
    }
}
