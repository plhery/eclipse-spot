import Foundation
import Testing
import simd

@testable import EclipseTimes

private func turn(_ a: Double, _ b: Double) -> Double {
  (a - b + 540).truncatingRemainder(dividingBy: 360) - 180
}

@Test func theSunOfAnyDayIsTheSunOfTheEclipse() {
  let places = [
    Place(lat: 36.7, lon: -4.4), Place(lat: -33.9, lon: 18.4), Place(lat: 64.1, lon: -21.9),
    Place(lat: 1.3, lon: 103.8),
  ]
  for e in eclipses {
    for at in places {
      for hour in stride(from: -2.0, through: 2, by: 1) {
        let when = e.time(hour)
        let (easy, exact) = (sun(from: at, when), e.sky(from: at, when))
        #expect(abs(easy.altitude - exact.altitude) < 0.05, "\(e.date) \(at)")
        // Overhead every way is north.
        #expect(abs(turn(easy.azimuth, exact.azimuth)) * cos(exact.altitude * .pi / 180) < 0.05, "\(e.date) \(at)")
      }
    }
  }
}

/// Held upright and looked through to the south: its right is west, its top is up, and the face is north of it.
private let south = Gaze(
  held: simd_double3x3(rows: [[0, 1, 0], [0, 0, 1], [1, 0, 0]]), focal: 1000, middle: CGPoint(x: 200, y: 400))

@Test func whatIsWhereOnTheScreen() throws {
  let ahead = try #require(south.point(Bearing(azimuth: 180, altitude: 0)))
  #expect(abs(ahead.x - 200) < 1e-6 && abs(ahead.y - 400) < 1e-6)
  let right = try #require(south.point(Bearing(azimuth: 190, altitude: 0)))
  #expect(right.x > 370 && right.x < 380 && abs(right.y - 400) < 1e-6)
  let up = try #require(south.point(Bearing(azimuth: 180, altitude: 10)))
  #expect(abs(up.x - 200) < 1e-6 && up.y < 230 && up.y > 220)
  #expect(south.point(Bearing(azimuth: 0, altitude: 10)) == nil)
  // Behind and to the left, as east is for whoever looks south.
  #expect(south.way(Bearing(azimuth: 80, altitude: 0)) < 0)
  #expect(south.way(Bearing(azimuth: 280, altitude: 0)) > 0)
}

@Test func thereAndBack() throws {
  var gaze = south
  gaze.held = gaze.held * simd_double3x3(simd_quatd(angle: 0.7, axis: simd_normalize([0.3, -0.5, 0.8])))
  gaze.off = 12
  for (x, y) in [(200.0, 400.0), (0, 0), (390, 800), (-50, 300)] {
    let b = gaze.bearing(CGPoint(x: x, y: y))
    let p = try #require(gaze.point(b))
    #expect(abs(p.x - x) < 1e-6 && abs(p.y - y) < 1e-6)
  }
}

@Test func theCompassIsSetByTheSun() throws {
  var gaze = south
  let real = Bearing(azimuth: 172, altitude: 20)
  // The compass is 9 degrees off: the Sun shows elsewhere than where it would be drawn.
  var truth = south
  truth.off = 9
  let shown = try #require(truth.point(real))
  let off = abs(try #require(gaze.point(real)).x - shown.x)
  #expect(off > 100)
  let right = gaze.set(real, at: shown)
  #expect(right)
  #expect(abs(gaze.off - 9) < 1e-6)
  // A lamp far below it is no Sun, and nothing changes.
  let lamp = gaze.set(real, at: CGPoint(x: 200, y: 400))
  #expect(!lamp)
  #expect(abs(gaze.off - 9) < 1e-6)
}

@Test func turnedPhones() throws {
  let there = Bearing(azimuth: 137, altitude: 41)
  let upright = Gaze.held(towards: there)
  // The same phone turned to the right by a quarter looks at the same thing: only right and top have changed places.
  let own = simd_double3x3(rows: [[0, -1, 0], [1, 0, 0], [0, 0, 1]]) * upright
  for (own, turned) in [(upright, 0), (own, 1)] {
    let gaze = Gaze(held: Gaze.held(own, turned: turned), focal: 800, middle: CGPoint(x: 200, y: 400))
    let middle = try #require(gaze.point(there))
    #expect(abs(middle.x - 200) < 1e-6 && abs(middle.y - 400) < 1e-6)
    let above = try #require(gaze.point(Bearing(azimuth: 137, altitude: 46)))
    #expect(abs(above.x - 200) < 1e-6 && above.y < 340)
    let right = try #require(gaze.point(Bearing(azimuth: 142, altitude: 41)))
    #expect(right.x > 240)
  }
}
