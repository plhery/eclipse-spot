import Foundation
import Testing

@testable import EclipseTimes

/// The site's own files: nothing is copied.
private let root = (0..<5).reduce(URL(filePath: #filePath)) { url, _ in url.deletingLastPathComponent() }
private func read<T: Decodable>(_ type: T.Type, _ path: String) throws -> T {
  try JSONDecoder().decode(type, from: Data(contentsOf: root.appending(path: path)))
}
let eclipses = try! Eclipse.all(in: Data(contentsOf: root.appending(path: "src/data/coming.json")))
func on(_ date: String) -> Eclipse { eclipses.first { $0.date == date }! }
private func apart(_ a: Double, _ b: Double) -> Double {
  abs((a - b + 540).truncatingRemainder(dividingBy: 360) - 180)
}

struct Same: Decodable, Sendable {
  let date: String
  let lat, lon: Double
  let kind: String
  let edge: Bool
  let cover, dark: Double
  let times, sun, early: [Double]
}
@Test func sameAsTheSite() throws {
  let rows = try read([Same].self, "ios/EclipseTimes/Tests/EclipseTimesTests/same.json")
  #expect(rows.count == eclipses.count * 9 + 2)
  for r in rows {
    let at = Place(lat: r.lat, lon: r.lon)
    let l = on(r.date).local(at)
    let what: Comment = "\(r.date) \(r.lat),\(r.lon)"
    #expect(l.kind.rawValue == r.kind, what)
    #expect(l.edge == r.edge, what)
    #expect(abs(l.cover - r.cover) < 1e-5, what)
    #expect(abs(l.dark - r.dark) < 0.01, what)
    for (ours, theirs) in zip([l.first, l.start, l.middle, l.end, l.last], r.times) {
      #expect(abs(ours.timeIntervalSince1970 - theirs) < 0.05, what)
    }
    #expect(abs(l.sky.altitude - r.sun[0]) < 0.001, what)
    #expect(apart(l.sky.azimuth, r.sun[1]) < 0.001, what)
    let s = on(r.date).sky(from: at, Date(timeIntervalSince1970: r.times[0] + 600))
    for (ours, theirs) in zip([s.x, s.y, s.moon, s.cover, s.altitude], r.early) {
      #expect(abs(ours - theirs) < 0.001, what)
    }
    #expect(apart(s.azimuth, r.early[5]) < 0.001, what)
    // What is under the horizon is not seen.
    #expect(l.first <= l.from && l.from <= l.start && l.end <= l.until && l.until <= l.last, what)
    if l.cover > 0 {
      for (seen, all) in [(l.from, l.first), (l.until, l.last)] {
        let altitude = on(r.date).sky(from: at, seen).altitude
        #expect(seen == all ? altitude > -0.81 : abs(altitude + 0.8) < 0.01, what)
      }
    }
  }
}
@Test func itEndsAtSunset() {
  let ibadan = on("2027-02-06").local(Place(lat: 7.3775, lon: 3.947))
  #expect(ibadan.kind == .ring && ibadan.dark > 60 && ibadan.dark < 180)
  #expect(ibadan.end == ibadan.until && ibadan.until < ibadan.last)
}

/// A time of day, or a number, as the tables have them.
enum Cell: Decodable, Sendable {
  case text(String), number(Double)
  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if let n = try? c.decode(Double.self) { self = .number(n) } else { self = .text(try c.decode(String.self)) }
  }
  var number: Double { if case .number(let n) = self { n } else { .nan } }
  var text: String { if case .text(let t) = self { t } else { "" } }
}
struct Table: Decodable, Sendable {
  let deltaT: Double
  let rows: [[Cell]]
}
@Test func middleOfThePathByNASA() throws {
  for (date, table) in try read([String: Table].self, "tests/nasa.json") {
    // NASA guessed long ago how much the Earth would slow down: compare with that guess.
    var eclipse = on(date)
    eclipse.deltaT = table.deltaT
    for r in table.rows {
      let l = eclipse.local(Place(lat: r[5].number, lon: r[6].number))
      let time = try Date("\(date)T\(r[0].text):00Z", strategy: .iso8601)
      let late = l.middle.timeIntervalSince(time)
      let what: Comment = "\(date) \(r[0].text)"
      #expect(abs((late + 1.5 * 86400).truncatingRemainder(dividingBy: 86400) - 43200) < 1.5, what)
      #expect(abs(l.dark - r[8].number) < 0.3, what)
      #expect(abs(l.sky.altitude - r[7].number) < 0.6, what)
    }
  }
}

struct Town: Decodable, Sendable {
  let name: String
  let lat, lon, cover: Double
  let events: [String: [Cell]]
}
@Test func townsByTheParisObservatory() throws {
  for (date, towns) in try read([String: [Town]].self, "tests/imcce.json") {
    // They follow the Moon's mountains, we take it for round. Past 2035 the two guesses about the Earth part.
    let far = Int(date.prefix(4))! > 2035
    for t in towns {
      let l = on(date).local(Place(lat: t.lat, lon: t.lon))
      let what: Comment = "\(date) \(t.name)"
      func off(_ ours: Date, _ name: String) throws -> Double {
        guard let cell = t.events[name] else { return 0 }
        return abs(ours.timeIntervalSince(try Date(cell[0].text + "Z", strategy: .iso8601)))
      }
      #expect(abs(l.cover * 100 - t.cover) < 0.4, what)
      #expect((l.dark > 0) == (t.events["U1"] != nil), what)
      #expect(try off(l.middle, "greatest") < (far ? 8 : 4), what)
      #expect(try off(l.first, "P1") < (far ? 8 : 4), what)
      #expect(try off(l.start, "U1") < (far ? 13 : 9), what)
      #expect(try off(l.end, "U4") < (far ? 13 : 9), what)
    }
  }
}

@Suite struct GlassesTests {
  let estepona = on("2027-08-02").local(Place(lat: 36.4234, lon: -5.1472))

  @Test func offOnlyWhileItIsFullyDark() {
    let e = on("2027-08-02")
    let at = Place(lat: 36.4234, lon: -5.1472)
    var off = 0
    for second in stride(from: -4000.0, to: 5000, by: 0.5) {
      let when = estepona.middle.addingTimeInterval(second)
      guard Glasses.at(when, estepona) == .off else { continue }
      off += 1
      // And still for the five seconds before and after.
      for by in [-4.9, 0, 4.9] { #expect(e.isDark(at: at, when.addingTimeInterval(by))) }
    }
    #expect(abs(Double(off) / 2 - (estepona.dark - 17)) < 1)
  }
  /// The Paris Observatory knows the Moon's valleys: the Sun may be back six seconds before our end.
  @Test func onAgainBeforeTheSunIsBack() throws {
    struct Town: Decodable {
      let name: String
      let lat, lon: Double
      let U1, U4: String
    }
    let rows = try read([Town].self, "tests/imcce-more.json")
    #expect(rows.count == 9)
    for t in rows {
      let off = try #require(Glasses.off(on("2027-08-02").local(Place(lat: t.lat, lon: t.lon))))
      let (dark, light) = try (Date(t.U1 + "Z", strategy: .iso8601), Date(t.U4 + "Z", strategy: .iso8601))
      #expect(off.start > dark && off.end.addingTimeInterval(5) <= light, "\(t.name)")
    }
  }
  @Test func neverOffAnywhereElse() {
    let never = [
      // A ring, on its middle line.
      on("2027-02-06").local(Place(lat: -31.3, lon: -48.48)),
      // The edge of the path, half a minute of dark that nobody is sure of.
      on("2026-08-12").local(Place(lat: 43.263, lon: -2.935)),
      // Nearly all of it, and none.
      on("2027-08-02").local(Place(lat: 37.3891, lon: -5.9845)),
      on("2027-08-02").local(Place(lat: -33.87, lon: 151.21)),
    ]
    #expect(never.map(\.kind) == [.ring, .total, .partial, .none])
    for l in never {
      #expect(Glasses.off(l) == nil)
      #expect(Glasses.at(l.middle, l) == .on)
    }
  }
}
