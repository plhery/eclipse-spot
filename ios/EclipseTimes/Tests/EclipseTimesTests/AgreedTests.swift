import Foundation
import Testing

@testable import EclipseTimes

@Suite struct AgreedTests {
  private let day = 86400.0
  private let then = Date(timeIntervalSince1970: 1_816_000_000)

  @Test func aRightClockIsBelievedForAMonth() {
    let agreed = Agreed(time: then, running: 72_000)
    #expect(agreed.holds(then + 29 * day, running: 72_000 + 29 * day))
    #expect(!agreed.holds(then + 31 * day, running: 72_000 + 31 * day))
    // Every phone's clock is moved a little now and then, by the network.
    #expect(agreed.holds(then + 2 * day + 3, running: 72_000 + 2 * day))
  }
  @Test(arguments: [3600.0, -3600, 60, -60]) func oneSetByHandSinceIsNot(by: Double) {
    #expect(!Agreed(time: then, running: 72_000).holds(then + 2 * day + by, running: 72_000 + 2 * day))
  }
  @Test func aPhoneThatWasOffIsBelieved() {
    let agreed = Agreed(time: then, running: 50_000)
    #expect(agreed.holds(then + 2 * day, running: 60))
    #expect(!agreed.holds(then + 40 * day, running: 60))
  }
}
