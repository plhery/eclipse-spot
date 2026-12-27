import Foundation

/// How long until it is dark, or as dark as it gets.
public enum Left: Equatable, Sendable {
  case days(Int)
  /// Under a day: count down to that moment.
  case hours(Date)
  /// Between the best of it and the last bite, or sunset.
  case ending
  case over
}

extension Local {
  /// As people count: from one day to another, wherever in them it is.
  public func left(_ now: Date, _ clocks: TimeZone) -> Left {
    if now >= until && now >= start { return .over }
    if now >= start { return .ending }
    if start.timeIntervalSince(now) <= 86400 { return .hours(start) }
    var there = Calendar(identifier: .gregorian)
    there.timeZone = clocks
    let days = there.dateComponents([.day], from: there.startOfDay(for: now), to: there.startOfDay(for: start)).day
    return .days(days ?? 0)
  }

  /// Every moment from now on when that changes, for at most so many days.
  public func turns(_ now: Date, _ clocks: TimeZone, days: Int) -> [Date] {
    var there = Calendar(identifier: .gregorian)
    there.timeZone = clocks
    let nights = (1...max(1, days)).compactMap {
      there.date(byAdding: .day, value: $0, to: there.startOfDay(for: now))
    }
    let end = nights.last ?? now
    let own = [start.addingTimeInterval(-86400), start, until]
    return (nights.filter { $0 < own[0] } + own).filter { $0 > now && $0 <= end }.sorted()
  }

  /// When to ring: time to go, and time to look up. Both before the best of it.
  public static let bells: [TimeInterval] = [30 * 60, 5 * 60]
}
