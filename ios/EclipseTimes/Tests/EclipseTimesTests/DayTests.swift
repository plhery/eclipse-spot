import Foundation
import Testing

@testable import EclipseTimes

private let malaga = on("2027-08-02").local(Place(lat: 36.7195, lon: -4.4072))
private let madrid = TimeZone(identifier: "Europe/Madrid")!
private func at(_ iso: String) -> Date { try! Date(iso, strategy: .iso8601) }

@Test func daysAreCountedAsPeopleDo() {
  // Dark there at 10:45 on 2 August.
  #expect(malaga.left(at("2026-12-26T20:00:00Z"), madrid) == .days(219))
  // The evening of 30 July and the morning after are a day apart, however few the hours.
  #expect(malaga.left(at("2027-07-30T21:59:00Z"), madrid) == .days(3))
  #expect(malaga.left(at("2027-07-30T22:01:00Z"), madrid) == .days(2))
  #expect(malaga.left(at("2027-08-01T08:00:00Z"), madrid) == .days(1))
  #expect(malaga.left(at("2027-08-01T09:00:00Z"), madrid) == .hours(malaga.start))
  #expect(malaga.left(malaga.start, madrid) == .ending)
  #expect(malaga.left(malaga.last, madrid) == .over)
}

@Test func itChangesWhenItSaysSo() {
  for now in ["2026-12-26T20:00:00Z", "2027-07-29T12:00:00Z", "2027-08-01T08:00:00Z", "2027-08-02T06:00:00Z"].map(at) {
    let turns = malaga.turns(now, madrid, days: 7)
    #expect(turns == turns.sorted() && turns.allSatisfy { $0 > now })
    for (from, to) in zip([now] + turns, turns) {
      let before = malaga.left(from, madrid)
      #expect(malaga.left(to.addingTimeInterval(-1), madrid) == before)
      #expect(malaga.left(to, madrid) != before)
    }
  }
}

@Test func theBellsComeBeforeTheDark() {
  #expect(Local.bells.map { malaga.start.addingTimeInterval(-$0) }.allSatisfy { $0 > malaga.first })
}
