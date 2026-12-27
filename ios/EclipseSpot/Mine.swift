import EclipseTimes
import Foundation
import Observation
import WidgetKit

/// The spots chosen, one for each eclipse, kept on the phone.
@Observable final class Mine {
  private(set) var all = Spot.kept {
    didSet {
      Spot.kept = all
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
  /// The eclipses somebody wants to be woken for. Only they change that: not the last bell, nor the phone.
  private var wishes = Set(Spot.shelf.stringArray(forKey: "rings") ?? []) {
    didSet { Spot.shelf.set(Array(wishes), forKey: "rings") }
  }
  private var allowed = Bell.allowed
  /// The eclipses it will ring for: as long as the phone lets it.
  var rings: Set<String> { allowed ? wishes : [] }
  /// The one whose day comes first. Until it is over everywhere: the phone may be further along the path than the spot.
  var next: Spot? {
    _ = asked
    return all.values.filter { $0.eclipse?.isAhead(Clock.now) == true }.min { $0.date < $1.date }
  }
  /// How often it has learned what time it is: another eclipse may be the next one then.
  private var asked = 0
  /// While there is a line: on the day there may be none. The alarms go by it, and a new phone has none of them.
  func ask() async {
    await ringAgain(all: false)
    while !Task.isCancelled {
      if await Clock.ask() {
        asked += 1
        return await ringAgain(all: true)
      }
      try? await Task.sleep(for: .seconds(30))
    }
  }
  /// - Parameter all: also those that are set already. As long as nobody knows the time they may be right as they are.
  private func ringAgain(all: Bool) async {
    // Whoever closes the app that very moment still gets them.
    await Task {
      for spot in self.all.values where wishes.contains(spot.date) {
        _ = await Bell.on(spot, all: all)
        if !wishes.contains(spot.date) { Bell.off(spot) }
      }
      allowed = Bell.allowed
    }.value
  }
  /// What happens there then, wherever in the app one is.
  let today = Today()
  /// The one on the screen.
  var shown: Spot?
  /// Where the pages should go next.
  var wanted: String?

  init() {
    // A new phone has the spots, not their land.
    if !FileManager.default.fileExists(atPath: Land.folder.path) {
      all = all.mapValues {
        var spot = $0
        spot.whole = false
        return spot
      }
    }
    // On the day itself there is nothing else to see.
    shown = all.values.first {
      guard let local = $0.eclipse?.local($0.at) else { return false }
      return Clock.now > local.first.addingTimeInterval(-43200) && Clock.now < local.until
    }
  }

  func choose(_ spot: Spot) {
    all[spot.date] = spot
    shown = spot
    // Somewhere else it starts at another time.
    if wishes.contains(spot.date) {
      Task {
        _ = await Bell.on(spot)
        allowed = Bell.allowed
      }
    }
  }
  func remove(_ spot: Spot) {
    all[spot.date] = nil
    shown = nil
    Task { await ring(spot, false) }
  }
  /// Somebody turns it on or off.
  func ring(_ spot: Spot, _ on: Bool) async {
    if on, await Bell.on(spot) {
      wishes.insert(spot.date)
    } else {
      Bell.off(spot)
      wishes.remove(spot.date)
    }
    allowed = Bell.allowed
  }
}
