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
  /// The eclipses to ring for.
  private(set) var rings = Set(Spot.shelf.stringArray(forKey: "rings") ?? []) {
    didSet { Spot.shelf.set(Array(rings), forKey: "rings") }
  }
  /// The one whose day comes first. Until it is over everywhere: the phone may be further along the path than the spot.
  var next: Spot? {
    _ = asked
    return all.values.filter { $0.eclipse?.isAhead(Clock.now) == true }.min { $0.date < $1.date }
  }
  /// How often it has learned what time it is: another eclipse may be the next one then.
  private var asked = 0
  func ask() async {
    if await Clock.ask() { asked += 1 }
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
    // A new phone has the spots, not the alarms.
    for spot in all.values where rings.contains(spot.date) { Task { await ring(spot, true) } }
  }

  func choose(_ spot: Spot) {
    all[spot.date] = spot
    shown = spot
    // Somewhere else it starts at another time.
    if rings.contains(spot.date) { Task { await ring(spot, true) } }
  }
  func remove(_ spot: Spot) {
    all[spot.date] = nil
    shown = nil
    Task { await ring(spot, false) }
  }
  /// Whether it will.
  @discardableResult func ring(_ spot: Spot, _ on: Bool) async -> Bool {
    guard on else {
      Bell.off(spot)
      rings.remove(spot.date)
      return false
    }
    let will = await Bell.on(spot)
    if will { rings.insert(spot.date) } else { rings.remove(spot.date) }
    return will
  }
}
