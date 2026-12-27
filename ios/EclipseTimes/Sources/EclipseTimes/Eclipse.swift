// The same sums as src/eclipse.ts, for what runs without the site: the alarm, the widget and the view through the camera.
// Change one and change the other: data/agree.ts writes what both have to agree on.
import Foundation

/// Dark, or a ring of fire around a Moon too small to cover the Sun.
public enum Kind: String, Codable, Sendable {
  case total, ring
}

/// One of the eclipses worth travelling for, as the site keeps them in src/data/coming.json.
public struct Eclipse: Decodable, Sendable, Identifiable {
  struct Elements: Sendable {
    /// Hour of day (Terrestrial Time) the polynomials are centred on.
    let t0: Double
    let x, y, d, mu, l1, l2: [Double]
    let tanF1, tanF2: Double
  }

  /// "2027-08-02"
  public let date: String
  public let kind: Kind
  /// Countries by code, and parts of them by the site's own names.
  public let lands: String
  /// Longest darkness or ring, in seconds.
  public let longest: Double
  let elements: Elements
  /// Terrestrial Time minus Universal Time, in seconds.
  var deltaT: Double
  /// The day it starts on, in Universal Time.
  let midnight: Date

  public var id: String { date }

  enum CodingKeys: String, CodingKey {
    case date, kind, lands = "where", longest, elements
  }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    date = try c.decode(String.self, forKey: .date)
    kind = try c.decode(Kind.self, forKey: .kind)
    lands = try c.decode(String.self, forKey: .lands)
    longest = try c.decode(Double.self, forKey: .longest)
    var row = try c.nestedUnkeyedContainer(forKey: .elements)
    let t0 = try row.decode(Double.self)
    var parts: [[Double]] = []
    for _ in 0..<6 { parts.append(try row.decode([Double].self)) }
    elements = Elements(
      t0: t0, x: parts[0], y: parts[1], d: parts[2], mu: parts[3], l1: parts[4], l2: parts[5],
      tanF1: try row.decode(Double.self), tanF2: try row.decode(Double.self))
    guard let day = try? Date(date + "T00:00:00Z", strategy: .iso8601), let year = Double(date.prefix(4)) else {
      throw DecodingError.dataCorruptedError(forKey: .date, in: c, debugDescription: "Not a day: \(date)")
    }
    midnight = day
    deltaT = Self.deltaT(year)
  }

  /// Every eclipse of the site's list, the oldest first.
  public static func all(in file: Data) throws -> [Eclipse] {
    try JSONDecoder().decode([Eclipse].self, from: file)
  }

  /// Measured every ten years from 1900 to 2020, then a guess: the Earth has been keeping good time lately.
  private static let measured = [-2.8, 10.5, 21.2, 24, 24.3, 29.1, 33.1, 40.2, 50.5, 56.9, 63.8, 66.1, 69.4]
  static func deltaT(_ year: Double) -> Double {
    let i = (year - 1900) / 10
    if i < 0 { return measured[0] }
    if i < Double(measured.count - 1) {
      let n = Int(i)
      return measured[n] + (i - Double(n)) * (measured[n + 1] - measured[n])
    }
    let past = max(0, year - 2028)
    return 69.2 + 0.2 * past + 0.0035 * past * past
  }

  func time(_ hours: Double) -> Date {
    midnight.addingTimeInterval((elements.t0 + hours) * 3600 - deltaT)
  }
  func hours(_ when: Date) -> Double {
    (when.timeIntervalSince(midnight) + deltaT) / 3600 - elements.t0
  }

  public func isAhead(_ now: Date) -> Bool {
    now < time(3.5)
  }
}

public struct Place: Codable, Hashable, Sendable {
  public var lat, lon: Double
  public init(lat: Double, lon: Double) {
    self.lat = lat
    self.lon = lon
  }
}

/// What the sky looks like at one instant. Offsets are in Sun radii, x right and y up, zenith on top.
public struct Sky: Sendable {
  public let x, y: Double
  /// How big the Moon is, in Sun radii.
  public let moon: Double
  /// Share of the Sun's face that is covered.
  public let cover: Double
  /// Degrees above the horizon, and from north, clockwise.
  public let altitude, azimuth: Double
}

/// What one gets to see from a place.
public struct Local: Sendable {
  public enum Sight: String, Sendable {
    case total, ring, partial, none
  }
  public let kind: Sight
  /// Most of the Sun covered while it is up, 0 to 1.
  public let cover: Double
  /// Seconds of darkness, or of the ring.
  public let dark: Double
  /// Under a minute of it, and too near the edge of the path to be sure of any.
  public let edge: Bool
  /// First bite, darkness or ring starts, middle, it ends, last bite.
  public let first, start, middle, end, last: Date
  /// The part of it with the Sun up: from the first bite or sunrise to the last bite or sunset.
  public let from, until: Date
  /// The Sun and the Moon in the middle of it.
  public let sky: Sky
}

private let rad = Double.pi / 180
private let flattening = 0.99664719
/// Altitude of the Sun's centre when its top edge touches the horizon.
private let horizon = -0.8
/// Our edge of the path is good to about a kilometre: the Moon's mountains and valleys move it. In Earth radii.
private let brink = 3.0 / 6371

private func poly(_ c: [Double], _ t: Double) -> Double {
  c.reversed().reduce(0) { $0 * t + $1 }
}

/// Share of the Sun's face covered, for radii s (Sun) and k (Moon) and centre distance d.
func coverage(_ s: Double, _ k: Double, _ d: Double) -> Double {
  if d >= s + k { return 0 }
  if d <= k - s { return 1 }
  if d <= s - k { return (k * k) / (s * s) }
  let a = acos((s * s + d * d - k * k) / (2 * s * d))
  let b = acos((k * k + d * d - s * s) / (2 * k * d))
  return (s * s * (a - sin(2 * a) / 2) + k * k * (b - sin(2 * b) / 2)) / (.pi * s * s)
}

private struct Moment {
  /// Shadow axis seen from the observer, in Earth radii: east, north.
  let u, v: Double
  /// Radii of the penumbra and umbra at the observer.
  let l1, l2: Double
  let altitude, hourAngle, declination: Double
  let lat: Double

  var m: Double { hypot(u, v) }
  var bitten: Bool { m < l1 }
  var covered: Bool { m < abs(l2) }
  var up: Bool { altitude >= horizon }
  /// What is under the horizon is not seen: the dark, or the ring, starts at sunrise and ends at sunset.
  var dim: Bool { covered && up }

  init(_ eclipse: Eclipse, _ at: Place, _ t: Double) {
    let e = eclipse.elements
    let reduced = atan(flattening * tan(at.lat * rad))
    let rs = flattening * sin(reduced)
    let rc = cos(reduced)
    let d = poly(e.d, t) * rad
    let h = (poly(e.mu, t) + at.lon - 0.00417807 * eclipse.deltaT) * rad
    let zeta = rs * sin(d) + rc * cos(h) * cos(d)
    u = poly(e.x, t) - rc * sin(h)
    v = poly(e.y, t) - (rs * cos(d) - rc * cos(h) * sin(d))
    l1 = poly(e.l1, t) - zeta * e.tanF1
    l2 = poly(e.l2, t) - zeta * e.tanF2
    altitude = asin(sin(at.lat * rad) * sin(d) + cos(at.lat * rad) * cos(d) * cos(h)) / rad
    hourAngle = h
    declination = d
    lat = at.lat
  }

  var sky: Sky {
    let s = (l1 + l2) / 2
    let k = (l1 - l2) / 2
    let phi = lat * rad
    let parallactic = atan2(
      sin(hourAngle), tan(phi) * cos(declination) - sin(declination) * cos(hourAngle))
    let z = atan2(u, v) - parallactic
    let azimuth = atan2(
      sin(hourAngle), cos(hourAngle) * sin(phi) - tan(declination) * cos(phi))
    return Sky(
      x: -sin(z) * m / s, y: cos(z) * m / s, moon: k / s, cover: coverage(s, k, m),
      altitude: altitude, azimuth: (azimuth / rad + 540).truncatingRemainder(dividingBy: 360))
  }
}

extension Eclipse {
  /// Time (hours from t0) when the shadow axis passes closest.
  private func closest(_ at: Place) -> Double {
    var t = 0.0
    for _ in 0..<12 {
      let a = Moment(self, at, t - 0.01)
      let b = Moment(self, at, t + 0.01)
      let du = (b.u - a.u) / 0.02
      let dv = (b.v - a.v) / 0.02
      let step = -(((a.u + b.u) / 2) * du + ((a.v + b.v) / 2) * dv) / (du * du + dv * dv)
      t += max(-1, min(1, step))
      if abs(step) < 1e-7 { break }
    }
    return max(-3.6, min(3.6, t))
  }

  public func sky(from at: Place, _ when: Date) -> Sky {
    Moment(self, at, hours(when)).sky
  }

  /// Whether the dark, or the ring, is on a place at that very moment.
  public func isDark(at: Place, _ when: Date) -> Bool {
    let o = Moment(self, at, hours(when))
    return o.covered && o.altitude > horizon
  }

  public func local(_ at: Place) -> Local {
    let mid = closest(at)
    let o = Moment(self, at, mid)
    /// Walks from the middle until `inside` stops being true.
    func edge(_ inside: (Moment) -> Bool, _ reach: Double) -> Double {
      var (a, b) = (mid, mid + reach)
      for _ in 0..<40 {
        let c = (a + b) / 2
        if inside(Moment(self, at, c)) { a = c } else { b = c }
      }
      return (a + b) / 2
    }
    var first = o.bitten ? edge(\.bitten, -2.5) : mid
    var last = o.bitten ? edge(\.bitten, 2.5) : mid
    var best = mid
    var cover = o.bitten ? o.sky.cover : 0
    if cover > 0, o.altitude < horizon {
      // The middle happens below the horizon: keep the best moment with the Sun up, if any.
      cover = 0
      for i in 0...400 {
        let t = first + ((last - first) * Double(i)) / 400
        let m = Moment(self, at, t)
        if m.altitude < horizon { continue }
        let c = m.sky.cover
        if c > cover { (cover, best) = (c, t) }
      }
    }
    let central = o.covered && o.altitude >= horizon
    let total = central && o.l2 < 0
    if cover < 0.0005 { cover = 0 }
    if cover == 0 { (first, last) = (mid, mid) }
    let start = central ? edge(\.dim, -0.15) : best
    let end = central ? edge(\.dim, 0.15) : best
    let dark = central ? (end - start) * 3600 : 0
    /// From the best of it, when the Sun is up, to where it rises or sets.
    func seen(_ t: Double) -> Double {
      if cover == 0 || Moment(self, at, t).up { return t }
      var (a, b) = (best, t)
      for _ in 0..<40 {
        let c = (a + b) / 2
        if Moment(self, at, c).up { a = c } else { b = c }
      }
      return a
    }
    return Local(
      kind: total ? .total : central ? .ring : cover > 0 ? .partial : .none,
      cover: total ? 1 : cover,
      dark: dark,
      edge: central && dark < 60 && abs(o.l2) - o.m < brink,
      first: time(first), start: time(start), middle: time(best), end: time(end), last: time(last),
      from: time(seen(first)), until: time(seen(last)),
      sky: Moment(self, at, best).sky)
  }
}
