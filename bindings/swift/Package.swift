// swift-tools-version: 6.0
import Foundation
import PackageDescription

let packageDir = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let xcframeworkPath = packageDir.appendingPathComponent("OpenHrtPKFFI.xcframework").path
let rustReleaseDir = packageDir.appendingPathComponent("../../rust/target/release").standardized.path
let hasPrebuiltXCFramework = FileManager.default.fileExists(atPath: xcframeworkPath)

var targets: [Target] = []

if hasPrebuiltXCFramework {
    targets.append(
        .binaryTarget(
            name: "COpenHrtPK",
            path: "OpenHrtPKFFI.xcframework"
        )
    )
} else {
    targets.append(
        .target(
            name: "COpenHrtPK",
            path: "Sources/COpenHrtPK",
            publicHeadersPath: "include",
            linkerSettings: [
                .unsafeFlags(["-L\(rustReleaseDir)"]),
                .linkedLibrary("openhrt_pk_kernel"),
                .linkedLibrary("m", .when(platforms: [.linux])),
                .linkedLibrary("pthread", .when(platforms: [.linux])),
                .linkedLibrary("dl", .when(platforms: [.linux])),
            ]
        )
    )
}

targets.append(
    .target(
        name: "OpenHrtPK",
        dependencies: ["COpenHrtPK"],
        path: "Sources/OpenHrtPK"
    )
)

targets.append(
    .testTarget(
        name: "OpenHrtPKTests",
        dependencies: ["OpenHrtPK"],
        path: "Tests/OpenHrtPKTests"
    )
)

let package = Package(
    name: "OpenHrtPK",
    platforms: [
        .iOS(.v16),
        .watchOS(.v9),
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "OpenHrtPK",
            targets: ["OpenHrtPK"]
        ),
    ],
    targets: targets
)
