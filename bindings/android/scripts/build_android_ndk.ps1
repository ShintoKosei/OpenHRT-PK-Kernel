$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AndroidDir = Split-Path -Parent $ScriptDir
$RepoRoot = Resolve-Path (Join-Path $AndroidDir "..\..")
$Manifest = Join-Path $RepoRoot "rust\Cargo.toml"
$OutBase = Join-Path $AndroidDir "src\main\rustLibs"

# Requires `cargo-ndk` (`cargo install cargo-ndk`) and ANDROID_NDK_HOME set
$Targets = @(
    @{ Triple = "aarch64-linux-android";   Abi = "arm64-v8a" },
    @{ Triple = "armv7-linux-androideabi"; Abi = "armeabi-v7a" },
    @{ Triple = "x86_64-linux-android";    Abi = "x86_64" }
)

foreach ($t in $Targets) {
    Write-Host "[cargo-ndk] Building $($t.Abi) ($($t.Triple))..."
    cargo ndk -t $t.Abi --platform 24 build --manifest-path $Manifest --release
    $DstDir = Join-Path $OutBase $t.Abi
    New-Item -ItemType Directory -Force -Path $DstDir | Out-Null
    Copy-Item -Force `
        (Join-Path $RepoRoot "rust\target\$($t.Triple)\release\libopenhrt_pk_kernel.a") `
        (Join-Path $DstDir "libopenhrt_pk_kernel.a")
}

Write-Host "Staged static libraries into $OutBase"
