import Foundation
import Testing

@testable import EclipseTimes

private let eclipse = on("2027-08-02")
private let malaga = Place(lat: 36.7196, lon: -4.4115)
private let cadiz = Place(lat: 36.5297, lon: -6.2926)
private let sevilla = Place(lat: 37.3891, lon: -5.9845)

/// Two hours with the app open, a quarter of a second at a time: what it said, and when it really was.
private struct Day {
  var words: [(Guide.Word, Date)] = []
  /// For how many seconds they were off in the light, or less than so many seconds from it.
  var hurt = 0.0
  /// For how many seconds they were off.
  var off = 0.0

  /// `place`: where the phone is, if it can tell. `fast`: how far ahead of the time its clock is. `asleep`: when it is.
  /// `loud`: when anybody would hear it.
  init(
    chosen: Place = malaga, place: (Date) -> Place?, truly: ((Date) -> Place)? = nil,
    fast: (Date) -> Double = { _ in 0 }, asleep: (Date) -> Bool = { _ in false },
    loud: (Date) -> Bool = { _ in true }
  ) {
    let spot = eclipse.local(chosen)
    var guide = Guide(spot)
    var asked = Date.distantPast
    for i in 0..<(4 * 7200) {
      let real = spot.start.addingTimeInterval(Double(i) / 4 - 5400)
      if asleep(real) { continue }
      let clock = real.addingTimeInterval(fast(real))
      if real.timeIntervalSince(asked) >= 1, guide.looks(clock), let here = place(real) {
        asked = real
        guide.saw(eclipse.local(here), clock)
      }
      if let word = guide.tick(clock, loud: loud(real)) { words.append((word, real)) }
      if guide.off != nil {
        off += 0.25
        let there = truly?(real) ?? place(real) ?? chosen
        if ![-2.0, 0, 2].allSatisfy({ eclipse.isDark(at: there, real.addingTimeInterval($0)) }) { hurt += 0.25 }
      }
      if guide.done(clock) { break }
    }
  }
}
private func between(_ a: Place, _ b: Place, _ share: Double) -> Place {
  let s = min(max(share, 0), 1)
  return Place(lat: a.lat + (b.lat - a.lat) * s, lon: a.lon + (b.lon - a.lon) * s)
}

@Suite struct GuideTests {
  let there = eclipse.local(malaga)
  let window = Glasses.off(eclipse.local(malaga))!

  @Test func whoeverStaysHearsBoth() {
    let day = Day(place: { _ in malaga })
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt == 0)
    #expect(abs(day.words[0].1.timeIntervalSince(window.start)) < 0.5)
    #expect(abs(day.words[1].1.timeIntervalSince(window.end)) < 0.5)
  }
  @Test func elsewhereByItsOwnTimes() {
    // Two minutes earlier than at the spot, and longer.
    let day = Day(place: { _ in cadiz })
    let own = Glasses.off(eclipse.local(cadiz))!
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt == 0)
    #expect(abs(day.words[0].1.timeIntervalSince(own.start)) < 0.5)
    #expect(abs(day.words[1].1.timeIntervalSince(own.end)) < 0.5)
  }
  @Test func outOfThePathNothingIsSaid() {
    #expect(Day(place: { _ in sevilla }).words.isEmpty)
    // Gone from the path by train, however late one leaves.
    for minutes in stride(from: 5.0, through: 60, by: 5) {
      let leaves = there.start.addingTimeInterval(-minutes * 60)
      let day = Day(place: { between(malaga, Place(lat: 38, lon: -4.6), $0.timeIntervalSince(leaves) / 2400) })
      #expect(day.hurt == 0, "\(minutes)")
    }
  }
  @Test func intoThePathAtTheLastMinute() {
    let day = Day(place: { $0 < there.start.addingTimeInterval(-60) ? sevilla : malaga })
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt == 0)
    // Even when it has begun.
    let late = Day(place: { $0 < there.start.addingTimeInterval(30) ? sevilla : malaga })
    #expect(late.words.map(\.0) == [.off, .on] && late.hurt == 0)
    // But not for a few seconds.
    #expect(Day(place: { $0 < window.end.addingTimeInterval(-9) ? sevilla : malaga }).words.isEmpty)
  }
  @Test func outOfThePathInTheDark() {
    let day = Day(place: { $0 < there.start.addingTimeInterval(40) ? malaga : sevilla })
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt <= 1.5)
  }
  @Test(arguments: [40.0, -40, 150, -600]) func aClockSetRight(_ fast: Double) {
    // Three minutes before it, as soon as there is a signal.
    let day = Day(place: { _ in malaga }, fast: { $0 < there.start.addingTimeInterval(-180) ? fast : 0 })
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt == 0)
    #expect(abs(day.words[0].1.timeIntervalSince(window.start)) < 0.5)
    #expect(abs(day.words[1].1.timeIntervalSince(window.end)) < 0.5)
  }
  @Test func aClockSetRightInTheDark() {
    let day = Day(place: { _ in malaga }, fast: { $0 < there.start.addingTimeInterval(20) ? -10 : 0 })
    #expect(day.words.last?.0 == .on && day.hurt == 0)
    #expect(abs(day.words.last!.1.timeIntervalSince(window.end)) < 0.5)
  }
  @Test func withoutKnowingWhereNothingIsSaid() {
    #expect(Day(place: { _ in nil }).words.isEmpty)
    // Last seen in the path, and then no more.
    let day = Day(
      place: { $0 < there.start.addingTimeInterval(-120) ? malaga : nil }, truly: { _ in sevilla })
    #expect(day.words.isEmpty)
    // Once they are off, it still says when they have to be on.
    let dark = Day(place: { $0 < there.start.addingTimeInterval(20) ? malaga : nil })
    #expect(dark.words.map(\.0) == [.off, .on] && dark.hurt == 0)
  }
  @Test func aPhoneThatSleeps() {
    // Woken in the dark, it says how long is left; woken after it, that they have to be on.
    let early = Day(
      place: { _ in malaga },
      asleep: { $0 > there.start.addingTimeInterval(-300) && $0 < there.start.addingTimeInterval(40) })
    #expect(early.words.map(\.0) == [.off, .on] && early.hurt == 0)
    let over = Day(
      place: { _ in malaga },
      asleep: { $0 > there.start.addingTimeInterval(30) && $0 < there.end.addingTimeInterval(20) })
    #expect(over.words.map(\.0) == [.off, .on])
  }
  @Test func withTheSoundTurnedDownTheyStayOn() {
    #expect(Day(place: { _ in malaga }, loud: { _ in false }).words.isEmpty)
    // Turned up in the dark, for what is left of it; and down again they still have to be on in time.
    let day = Day(
      place: { _ in malaga },
      loud: { $0 > there.start.addingTimeInterval(30) && $0 < there.start.addingTimeInterval(40) })
    #expect(day.words.map(\.0) == [.off, .on] && day.hurt == 0)
    #expect(abs(day.words[0].1.timeIntervalSince(there.start) - 30) < 0.5)
    #expect(abs(day.words[1].1.timeIntervalSince(window.end)) < 0.5)
  }
  @Test func neverForARing() {
    let ring = on("2027-02-06")
    let local = ring.local(Place(lat: -31.3, lon: -48.48))
    var guide = Guide(local)
    for i in 0..<1200 {
      let now = local.start.addingTimeInterval(Double(i) - 300)
      guide.saw(local, now)
      let word = guide.tick(now)
      #expect(word == nil && !guide.ready(now))
    }
  }
  @Test func theScreenStaysOn() {
    var guide = Guide(there)
    guide.saw(eclipse.local(cadiz), there.start.addingTimeInterval(-900))
    let own = eclipse.local(cadiz)
    #expect(own.start < there.start)
    #expect(!guide.awake(own.start.addingTimeInterval(-700)))
    for second in stride(from: own.start.addingTimeInterval(-590), to: there.end.addingTimeInterval(10), by: 5) {
      #expect(guide.awake(second))
    }
    #expect(!guide.awake(there.end.addingTimeInterval(20)))
    // It promises to tell only while it is awake for it.
    guide.saw(own, own.start.addingTimeInterval(-701))
    #expect(!guide.ready(own.start.addingTimeInterval(-700)))
    guide.saw(own, own.start.addingTimeInterval(-1))
    #expect(guide.ready(own.start) && !guide.ready(own.end))
    // And only as long as it knows where the phone is.
    guide.saw(own, own.start.addingTimeInterval(-400))
    #expect(guide.ready(own.start.addingTimeInterval(-350)) && !guide.ready(own.start.addingTimeInterval(-330)))
  }
  /// In and out of the path, no signal, a clock that jumps ahead: never off in the light, and never left without a word.
  @Test func whateverHappens() {
    var seed: UInt64 = 20_270_802
    func dice() -> Double {
      seed ^= seed << 13
      seed ^= seed >> 7
      seed ^= seed << 17
      return Double(seed % 1_000_000) / 1_000_000
    }
    let places = [malaga, cadiz, sevilla, Place(lat: 36.9, lon: -4.9), Place(lat: 36.01, lon: -5.6)]
    let locals = places.map { eclipse.local($0) }
    for _ in 0..<300 {
      var guide = Guide(locals[Int(dice() * 5)])
      var (at, signal, last) = (Int(dice() * 5), true, Guide.Word.on)
      var now = there.start.addingTimeInterval(-900)
      while now < there.end.addingTimeInterval(400) {
        if dice() < 0.002 { at = Int(dice() * 5) }
        if dice() < 0.003 { signal.toggle() }
        if dice() < 0.001 { now += dice() * 300 }
        if signal, guide.looks(now) { guide.saw(locals[at], now) }
        if let word = guide.tick(now) {
          #expect(word != last)
          last = word
        }
        if guide.off != nil, signal { #expect(eclipse.isDark(at: places[at], now)) }
        now += 0.5
      }
      #expect(last == .on)
    }
  }
}
