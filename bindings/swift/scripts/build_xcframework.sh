#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SWIFT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${SWIFT_DIR}/../.." && pwd)"
MANIFEST="${REPO_ROOT}/rust/Cargo.toml"
HEADER_SRC="${REPO_ROOT}/include/openhrt_pk.h"
BUILD_TMP="${SWIFT_DIR}/.xcframework-build"
OUT_XCF="${SWIFT_DIR}/OpenHrtPKFFI.xcframework"

rm -rf "${BUILD_TMP}" "${OUT_XCF}"
mkdir -p "${BUILD_TMP}/headers"
cp "${HEADER_SRC}" "${BUILD_TMP}/headers/openhrt_pk.h"
cp "${SWIFT_DIR}/Sources/COpenHrtPK/include/module.modulemap" "${BUILD_TMP}/headers/module.modulemap"

echo "[1/4] Building macOS universal staticlib (arm64 + x86_64)..."
cargo build --manifest-path "${MANIFEST}" --target aarch64-apple-darwin --release
cargo build --manifest-path "${MANIFEST}" --target x86_64-apple-darwin --release
mkdir -p "${BUILD_TMP}/macos"
lipo -create \
  "${REPO_ROOT}/rust/target/aarch64-apple-darwin/release/libopenhrt_pk_kernel.a" \
  "${REPO_ROOT}/rust/target/x86_64-apple-darwin/release/libopenhrt_pk_kernel.a" \
  -output "${BUILD_TMP}/macos/libopenhrt_pk_kernel.a"

echo "[2/4] Building iOS device (arm64) & iOS simulator (arm64 + x86_64)..."
cargo build --manifest-path "${MANIFEST}" --target aarch64-apple-ios --release
cargo build --manifest-path "${MANIFEST}" --target aarch64-apple-ios-sim --release
cargo build --manifest-path "${MANIFEST}" --target x86_64-apple-ios --release
mkdir -p "${BUILD_TMP}/ios-sim"
lipo -create \
  "${REPO_ROOT}/rust/target/aarch64-apple-ios-sim/release/libopenhrt_pk_kernel.a" \
  "${REPO_ROOT}/rust/target/x86_64-apple-ios/release/libopenhrt_pk_kernel.a" \
  -output "${BUILD_TMP}/ios-sim/libopenhrt_pk_kernel.a"

XCF_ARGS=(
  -library "${BUILD_TMP}/macos/libopenhrt_pk_kernel.a" -headers "${BUILD_TMP}/headers"
  -library "${REPO_ROOT}/rust/target/aarch64-apple-ios/release/libopenhrt_pk_kernel.a" -headers "${BUILD_TMP}/headers"
  -library "${BUILD_TMP}/ios-sim/libopenhrt_pk_kernel.a" -headers "${BUILD_TMP}/headers"
)

echo "[3/4] Checking optional watchOS targets (OPENHRT_ENABLE_WATCHOS=1)..."
if [[ "${OPENHRT_ENABLE_WATCHOS:-0}" == "1" ]]; then
  # watchOS Tier-3 targets build cleanly with nightly -Z build-std=std,panic_abort
  cargo +nightly build -Z build-std=std,panic_abort --manifest-path "${MANIFEST}" --target aarch64-apple-watchos --release
  cargo +nightly build -Z build-std=std,panic_abort --manifest-path "${MANIFEST}" --target arm64_32-apple-watchos --release
  cargo +nightly build -Z build-std=std,panic_abort --manifest-path "${MANIFEST}" --target aarch64-apple-watchos-sim --release
  mkdir -p "${BUILD_TMP}/watchos"
  lipo -create \
    "${REPO_ROOT}/rust/target/aarch64-apple-watchos/release/libopenhrt_pk_kernel.a" \
    "${REPO_ROOT}/rust/target/arm64_32-apple-watchos/release/libopenhrt_pk_kernel.a" \
    -output "${BUILD_TMP}/watchos/libopenhrt_pk_kernel.a"
  XCF_ARGS+=(
    -library "${BUILD_TMP}/watchos/libopenhrt_pk_kernel.a" -headers "${BUILD_TMP}/headers"
    -library "${REPO_ROOT}/rust/target/aarch64-apple-watchos-sim/release/libopenhrt_pk_kernel.a" -headers "${BUILD_TMP}/headers"
  )
fi

echo "[4/4] Assembling OpenHrtPKFFI.xcframework..."
xcodebuild -create-xcframework "${XCF_ARGS[@]}" -output "${OUT_XCF}"
rm -rf "${BUILD_TMP}"
echo "Created ${OUT_XCF}"
