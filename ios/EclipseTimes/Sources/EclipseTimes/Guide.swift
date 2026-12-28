import Foundation

/// Knows when to say that the glasses come off, and when they have to be on again, to somebody who may still be on the way.
/// It goes by where the phone is, never by the place that was chosen: a few kilometres on, the dark starts at another
/// second, or never.
public struct Guide: Sendable {
  public enum Word: Sendable { case off, on }

  /// For how many seconds one is still where one was seen.
  static let fresh = 30.0
  /// Nobody takes them off for less than this.
  static let least = 10.0

  private let spot: Local
  private var local: Local?
  private var seen = Date.distantPast
  /// From when to when they are off, while they are.
  public private(set) var off: DateInterval?

  /// `spot`: what happens at the chosen place, as long as nobody knows where the phone is.
  public init(_ spot: Local) { self.spot = spot }

  /// Where the phone was at that moment, this happens.
  public mutating func saw(_ local: Local, _ when: Date) {
    (self.local, seen) = (local, when)
  }

  /// What to say now, if anything. To be asked more than once a second: the phone may set its clock right at any time.
  /// - Parameter loud: whether it can be heard. If not, they stay on: nobody would hear either that they have to be on
  ///   again.
  public mutating func tick(_ now: Date, loud: Bool = true) -> Word? {
    let was = off != nil
    off = local.flatMap(Glasses.off).flatMap { $0.start < now && now < $0.end ? $0 : nil }
    // Whoever stands in the dark with them off keeps them off, signal or not.
    if !was, let end = off?.end,
      !loud || abs(now.timeIntervalSince(seen)) > Self.fresh || end.timeIntervalSince(now) < Self.least
    {
      off = nil
    }
    if (off != nil) == was { return nil }
    return was ? .on : .off
  }

  /// Whether to look where the phone is: all the time in the last half hour, and before that every five minutes.
  public func looks(_ now: Date) -> Bool {
    now > (local ?? spot).start.addingTimeInterval(-1800) || abs(now.timeIntervalSince(seen)) > 300
  }
  /// Whether one can count on it: where the phone is they will come off, or are off already, it knows where that is, and it
  /// stays awake until then.
  public func ready(_ now: Date) -> Bool {
    if off != nil { return true }
    guard awake(now), let local, let next = Glasses.off(local) else { return false }
    // It has a minute to find the phone when it begins to look all the time.
    let late = now > local.start.addingTimeInterval(-1740)
    guard abs(now.timeIntervalSince(seen)) < (late ? 60 : 360) else { return false }
    return next.duration >= Self.least && now < next.end.addingTimeInterval(-Self.least)
  }
  /// The screen stays on from ten minutes before the dark: a phone that sleeps says nothing.
  public func awake(_ now: Date) -> Bool {
    [spot, local ?? spot].contains { now > $0.start.addingTimeInterval(-600) && now < $0.end.addingTimeInterval(15) }
  }
  /// Whether it knows where the phone is, or was.
  public var placed: Bool { local != nil }
  /// Nothing more to say.
  public func done(_ now: Date) -> Bool {
    off == nil && [spot, local ?? spot].allSatisfy { now > $0.end.addingTimeInterval(120) }
  }
}
