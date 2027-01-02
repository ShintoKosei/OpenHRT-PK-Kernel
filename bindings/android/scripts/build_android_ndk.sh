#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ANDROID_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${ANDROID_DIR}/../.." && pwd)"
MANIFEST="${REPO_ROOT}/rust/Cargo.toml"
OUT_BASE="${ANDROID_DIR}/src/main/rustLibs"

declare -A TARGETS=(
  ["arm64-v8a"]="aarch64-linux-android"
  ["armeabi-v7a"]="armv7-linux-androideabi"
  ["x86_64"]="x86_64-linux-android"
)

for ABI in "${!TARGETS[@]}"; do
  TRIPLE="${TARGETS[$ABI]}"
  echo "[cargo-ndk] Building ${ABI} (${TRIPLE})..."
  cargo ndk -t "${ABI}" --platform 24 build --manifest-path "${MANIFEST}" --release
  mkdir -p "${OUT_BASE}/${ABI}"
  cp "${REPO_ROOT}/rust/target/${TRIPLE}/release/libopenhrt_pk_kernel.a" "${OUT_BASE}/${ABI}/libopenhrt_pk_kernel.a"
done

echo "Staged static libraries into ${OUT_BASE}"
