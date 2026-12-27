import Foundation
import simd

private let rad = Double.pi / 180

/// A place in the sky, in degrees: azimuth clockwise from true north, altitude up from the horizon.
public struct Bearing: Equatable, Sendable {
  public var azimuth, altitude: Double
  public init(azimuth: Double, altitude: Double) {
    (self.azimuth, self.altitude) = (azimuth, altitude)
  }
  /// North, west, up: as Core Motion counts them from true north.
  var ray: SIMD3<Double> {
    let (a, h) = (azimuth * rad, altitude * rad)
    return [cos(h) * cos(a), -cos(h) * sin(a), sin(h)]
  }
  init(_ v: SIMD3<Double>) {
    altitude = asin(min(1, max(-1, v.z / simd_length(v)))) / rad
    azimuth = (atan2(-v.y, v.x) / rad + 360).truncatingRemainder(dividingBy: 360)
  }
}

/// Where the Sun stands on any day, to a few hundredths of a degree: good for setting a compass by it, not for an eclipse.
public func sun(from at: Place, _ when: Date) -> Bearing {
  let n = when.timeIntervalSince1970 / 86400 + 2440587.5 - 2451545
  let g = (357.528 + 0.9856003 * n) * rad
  let long = (280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g)) * rad
  let tilt = (23.439 - 0.0000004 * n) * rad
  let right = atan2(cos(tilt) * sin(long), cos(long))
  let up = asin(sin(tilt) * sin(long))
  let turned = (280.46061837 + 360.98564736629 * n + at.lon) * rad - right
  let lat = at.lat * rad
  return Bearing([
    cos(lat) * sin(up) - sin(lat) * cos(up) * cos(turned),
    cos(up) * sin(turned),
    sin(lat) * sin(up) + cos(lat) * cos(up) * cos(turned),
  ])
}

/// What the phone's camera looks at, and where on the screen a place in the sky is then.
public struct Gaze: Sendable {
  /// From north, west and up to the screen's right and top, and out of it towards the face.
  public var held: simd_double3x3
  /// Degrees to add to what the compass says.
  public var off = 0.0
  /// Points on the screen for a slope of one, and the middle of the picture.
  public var focal: Double
  public var middle: CGPoint

  public init(held: simd_double3x3, focal: Double, middle: CGPoint) {
    (self.held, self.focal, self.middle) = (held, focal, middle)
  }

  /// From what the phone says of itself, from the same three to its own right, top and face,
  /// when it has been turned to the right by so many quarters.
  public static func held(_ own: simd_double3x3, turned: Int) -> simd_double3x3 {
    let (x, y, z) = (own.transpose[0], own.transpose[1], own.transpose[2])
    let (right, up) = [(x, y), (y, -x), (-x, -y), (-y, x)][turned & 3]
    return simd_double3x3(rows: [right, up, z])
  }
  /// Held upright and looking there.
  public static func held(towards b: Bearing) -> simd_double3x3 {
    let up = Bearing(azimuth: b.azimuth, altitude: b.altitude + 90).ray
    let face = -b.ray
    return simd_double3x3(rows: [simd_cross(up, face), up, face])
  }

  private func seen(_ b: Bearing) -> SIMD3<Double> {
    held * Bearing(azimuth: b.azimuth - off, altitude: b.altitude).ray
  }
  /// Nothing for what is behind, or almost beside.
  public func point(_ b: Bearing) -> CGPoint? {
    let v = seen(b)
    guard v.z < -0.1 else { return nil }
    return CGPoint(x: middle.x - focal * v.x / v.z, y: middle.y + focal * v.y / v.z)
  }
  public func bearing(_ p: CGPoint) -> Bearing {
    let v = SIMD3((p.x - middle.x) / focal, (middle.y - p.y) / focal, -1)
    var b = Bearing(held.transpose * v)
    b.azimuth = (b.azimuth + off + 360).truncatingRemainder(dividingBy: 360)
    return b
  }
  /// Which way to turn the phone for it: clockwise from the top of the screen, in radians.
  public func way(_ b: Bearing) -> Double {
    let v = seen(b)
    return atan2(v.x, v.y)
  }

  /// Sets the compass by the Sun: it stands at `sun`, and on the screen at `p`. False if that cannot be it,
  /// for the height above the horizon needs no compass and is right within a few degrees.
  public mutating func set(_ sun: Bearing, at p: CGPoint) -> Bool {
    let there = bearing(p)
    guard abs(there.altitude - sun.altitude) < 6 else { return false }
    let turn = (sun.azimuth - there.azimuth + 540).truncatingRemainder(dividingBy: 360) - 180
    // Compasses are bad, but not that bad.
    guard abs(turn + off) < 50 else { return false }
    off += turn
    return true
  }
}
