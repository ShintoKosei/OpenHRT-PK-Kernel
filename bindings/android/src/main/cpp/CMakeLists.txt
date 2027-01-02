cmake_minimum_required(VERSION 3.22.1)
project(openhrt_pk_jni LANGUAGES C)

set(CMAKE_C_STANDARD 99)
set(CMAKE_C_STANDARD_REQUIRED ON)

get_filename_component(OPENHRT_REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../../../.." ABSOLUTE)

# Prebuilt Rust staticlib location grouped by ANDROID_ABI (arm64-v8a, armeabi-v7a, x86_64, x86)
set(OPENHRT_RUST_LIB "${CMAKE_CURRENT_SOURCE_DIR}/../rustLibs/${ANDROID_ABI}/libopenhrt_pk_kernel.a")

if(NOT EXISTS "${OPENHRT_RUST_LIB}")
    message(FATAL_ERROR
        "Missing Rust staticlib at ${OPENHRT_RUST_LIB}. "
        "Run bindings/android/scripts/build_android_ndk.ps1 (or .sh) first."
    )
endif()

add_library(openhrt_pk_jni SHARED openhrt_jni.c)

target_include_directories(openhrt_pk_jni PRIVATE
    "${OPENHRT_REPO_ROOT}/include"
)

target_compile_options(openhrt_pk_jni PRIVATE
    -O2
    -Wall
    -Wextra
    -Werror
    -fvisibility=hidden
)

# Android 15+ (API 35+) mandatory 16 KB ELF segment page-size alignment
target_link_options(openhrt_pk_jni PRIVATE
    "-Wl,-z,max-page-size=16384"
)

target_link_libraries(openhrt_pk_jni PRIVATE
    "${OPENHRT_RUST_LIB}"
    log
)
