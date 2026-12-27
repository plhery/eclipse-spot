// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "EclipseTimes",
  platforms: [.iOS(.v26), .macOS(.v15)],
  products: [.library(name: "EclipseTimes", targets: ["EclipseTimes"])],
  targets: [
    .target(name: "EclipseTimes"),
    .testTarget(name: "EclipseTimesTests", dependencies: ["EclipseTimes"], exclude: ["same.json"]),
  ]
)
