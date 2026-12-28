import AVFoundation
import CoreLocation
import CoreMotion
import EclipseTimes
import Observation
import SwiftUI
import simd

/// The camera, the compass and the place, for as long as somebody looks up through the phone.
@Observable final class Eyes {
  /// What the camera behind the phone shows, once it may.
  private(set) var lens: Camera.Lens?
  private(set) var refused = false
  /// Where the phone is.
  private(set) var here: CLLocation?
  /// Degrees to add to what the compass says, once somebody has set it by the Sun.
  private(set) var off: Double?
  /// Degrees a finger on the Sun may be beside it.
  private(set) var near: Double?
  /// Without a compass, a finger looks around.
  private(set) var byHand = true
  var turned: Bearing

  @ObservationIgnored private lazy var camera = Camera()
  @ObservationIgnored private lazy var motion = CMMotionManager()

  init(towards: Bearing) {
    turned = Bearing(azimuth: towards.azimuth, altitude: min(towards.altitude, 60))
  }

  func open() async {
    turn(from: .xMagneticNorthZVertical)
    refused = await !AVCaptureDevice.requestAccess(for: .video)
    if Task.isCancelled { return }
    if !refused { lens = await camera.start() }
    guard let place = await Whereabouts.now(), !Task.isCancelled else { return }
    // True north takes a place. The compass's own is a few degrees beside it.
    turn(from: .xTrueNorthZVertical)
    here = place
  }
  private func turn(from north: CMAttitudeReferenceFrame) {
    guard CMMotionManager.availableAttitudeReferenceFrames().contains(north) else { return }
    motion.deviceMotionUpdateInterval = 1 / 60
    motion.showsDeviceMovementDisplay = true
    motion.startDeviceMotionUpdates(using: north)
    byHand = false
  }
  func shut() {
    motion.stopDeviceMotionUpdates()
    Task { await camera.stop() }
  }

  /// What is where on a screen of that size, held that way.
  func gaze(_ size: CGSize, _ way: UIInterfaceOrientation) -> Gaze? {
    let held: simd_double3x3
    if let r = motion.deviceMotion?.attitude.rotationMatrix {
      held = Gaze.held(
        simd_double3x3(rows: [[r.m11, r.m12, r.m13], [r.m21, r.m22, r.m23], [r.m31, r.m32, r.m33]]),
        turned: way.quarters)
    } else if byHand {
      held = Gaze.held(towards: turned)
    } else {
      return nil
    }
    // The picture fills the screen and is 16 to 9, whichever way it is held.
    let long = max(max(size.width, size.height), min(size.width, size.height) * 16 / 9)
    let focal = long / 2 / tan((lens?.wide ?? 69) / 2 * .pi / 180)
    var gaze = Gaze(held: held, focal: focal, middle: CGPoint(x: size.width / 2, y: size.height / 2))
    gaze.off = off ?? 0
    return gaze
  }

  /// The Sun is there on the screen: false if it cannot be.
  func set(_ sun: Bearing, at p: CGPoint, in gaze: Gaze) -> Bool {
    var gaze = gaze
    guard gaze.set(sun, at: p) else { return false }
    off = gaze.off
    near = min(3 / cos(sun.altitude * .pi / 180), 25)
    return true
  }
}

extension UIInterfaceOrientation {
  /// Quarters of a turn the phone has been turned to the right, seen from the front.
  fileprivate var quarters: Int {
    switch self {
    case .landscapeLeft: 1
    case .portraitUpsideDown: 2
    case .landscapeRight: 3
    default: 0
    }
  }
}

/// Starting a camera takes a while: not on the thread that draws.
actor Camera {
  /// Nobody but the camera changes the two.
  struct Lens: @unchecked Sendable {
    let session: AVCaptureSession
    let device: AVCaptureDevice
    /// Degrees from one end of the picture's longer side to the other.
    let wide: Double
  }
  private let session = AVCaptureSession()

  func start() -> Lens? {
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
      let input = try? AVCaptureDeviceInput(device: device), session.canAddInput(input)
    else { return nil }
    session.beginConfiguration()
    session.sessionPreset = .high
    session.addInput(input)
    session.commitConfiguration()
    session.startRunning()
    return Lens(session: session, device: device, wide: Double(device.activeFormat.videoFieldOfView))
  }
  func stop() { session.stopRunning() }
}

/// The camera's picture, all over the screen and the right way up.
struct Preview: UIViewRepresentable {
  let lens: Camera.Lens

  final class Screen: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    private var level: AVCaptureDevice.RotationCoordinator?
    private var turning: NSKeyValueObservation?

    func show(_ lens: Camera.Lens) {
      let layer = layer as! AVCaptureVideoPreviewLayer
      layer.session = lens.session
      layer.videoGravity = .resizeAspectFill
      let level = AVCaptureDevice.RotationCoordinator(device: lens.device, previewLayer: layer)
      self.level = level
      turning = level.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) {
        [weak self] _, change in
        guard let angle = change.newValue else { return }
        // It tells on the main thread.
        MainActor.assumeIsolated { self?.turn(angle) }
      }
    }
    private func turn(_ angle: CGFloat) {
      guard let to = (layer as? AVCaptureVideoPreviewLayer)?.connection, to.isVideoRotationAngleSupported(angle)
      else { return }
      to.videoRotationAngle = angle
    }
  }
  func makeUIView(context: Context) -> Screen {
    let screen = Screen()
    screen.show(lens)
    return screen
  }
  func updateUIView(_: Screen, context: Context) {}
}
