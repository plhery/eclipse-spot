import Foundation

/// What to wear on one's eyes. They come off in full darkness and at no other time: never for a ring, never outside the path.
public enum Glasses: Sendable {
  case on, off

  /// Seconds left on each side of the dark, for whoever is slow.
  static let early = 5.0
  static let late = 12.0

  /// From when to when they may be off, if ever: not at a ring, nor at the edge of the path, where nobody is sure of the dark.
  public static func off(_ local: Local) -> DateInterval? {
    guard local.kind == .total, !local.edge, local.dark > early + late else { return nil }
    return DateInterval(
      start: local.start.addingTimeInterval(early), duration: local.dark - early - late)
  }

  public static func at(_ when: Date, _ local: Local) -> Glasses {
    guard let off = off(local) else { return .on }
    return when > off.start && when < off.end ? .off : .on
  }
}
