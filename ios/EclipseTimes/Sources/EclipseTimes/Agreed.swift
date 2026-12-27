import Foundation

/// When the phone's own clock was last found to be right, and how many seconds the phone had been on by then.
public struct Agreed: Sendable {
  public let time: Date
  public let running: Double

  public init(time: Date, running: Double) { (self.time, self.running) = (time, running) }

  /// Whether it still is, for a month. Somebody may have set it by hand since, as travellers do: then not as much time
  /// has passed on it as on the phone itself. If the phone was off in between, nobody can tell, and it is believed.
  public func holds(_ now: Date, running: Double) -> Bool {
    let (passed, on) = (now.timeIntervalSince(time), running - self.running)
    return abs(passed) < 30 * 86400 && (running < passed || abs(passed - on) < 2 + abs(on) / 50_000)
  }
}
