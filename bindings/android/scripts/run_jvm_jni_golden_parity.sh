#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
BUILD_DIR="${TMPDIR:-/tmp}/openhrt_jvm_jni_parity"
mkdir -p "${BUILD_DIR}"

if [[ -z "${JAVA_HOME:-}" ]]; then
  JAVA_BIN="$(command -v java)"
  JAVA_HOME="$(cd "$(dirname "${JAVA_BIN}")/.." && pwd)"
fi

UNAME_S="$(uname -s)"
if [[ "${UNAME_S}" == "Darwin" ]]; then
  JNI_MD_DIR="darwin"
  LIB_NAME="libopenhrt_pk_jni.dylib"
  EXTRA_LDFLAGS=""
else
  JNI_MD_DIR="linux"
  LIB_NAME="libopenhrt_pk_jni.so"
  EXTRA_LDFLAGS="-Wl,-z,max-page-size=16384 -lm -lpthread -ldl"
fi

if [[ ! -f "${REPO_ROOT}/rust/target/release/libopenhrt_pk_kernel.a" ]]; then
  cargo build --manifest-path "${REPO_ROOT}/rust/Cargo.toml" --release
fi

cc -std=c99 -O2 -fPIC -shared -Wall -Wextra -Werror \
  -I"${REPO_ROOT}/include" \
  -I"${JAVA_HOME}/include" \
  -I"${JAVA_HOME}/include/${JNI_MD_DIR}" \
  "${REPO_ROOT}/bindings/android/src/main/cpp/openhrt_jni.c" \
  "${REPO_ROOT}/rust/target/release/libopenhrt_pk_kernel.a" \
  ${EXTRA_LDFLAGS} \
  -o "${BUILD_DIR}/${LIB_NAME}"

if command -v kotlinc >/dev/null 2>&1; then
  KOTLINC_BIN="$(command -v kotlinc)"
else
  KOTLIN_VER="2.0.21"
  KOTLIN_CACHE="${TMPDIR:-/tmp}/kotlinc-${KOTLIN_VER}"
  if [[ ! -x "${KOTLIN_CACHE}/kotlinc/bin/kotlinc" ]]; then
    mkdir -p "${KOTLIN_CACHE}"
    curl -fsSL "https://github.com/JetBrains/kotlin/releases/download/v${KOTLIN_VER}/kotlin-compiler-${KOTLIN_VER}.zip" \
      -o "${KOTLIN_CACHE}/kotlin-compiler.zip"
    unzip -q -o "${KOTLIN_CACHE}/kotlin-compiler.zip" -d "${KOTLIN_CACHE}"
  fi
  KOTLINC_BIN="${KOTLIN_CACHE}/kotlinc/bin/kotlinc"
fi

"${KOTLINC_BIN}" \
  "${REPO_ROOT}"/bindings/android/src/main/kotlin/org/openhrt/pk/*.kt \
  "${REPO_ROOT}/bindings/android/src/test/kotlin/org/openhrt/pk/GoldenParityVerifier.kt" \
  -include-runtime \
  -d "${BUILD_DIR}/openhrt_golden_jni.jar"

java \
  -Djava.library.path="${BUILD_DIR}" \
  -Dopenhrt.require.jni=1 \
  -cp "${BUILD_DIR}/openhrt_golden_jni.jar" \
  org.openhrt.pk.GoldenParityVerifierKt \
  "${REPO_ROOT}/fixtures/golden_benchmarks.json"
