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
  /// The one whose day comes first.
  var next: Spot? {
    all.values.compactMap { spot in spot.eclipse.map { (spot, $0.local(spot.at).last) } }
      .filter { $0.1 > Clock.now }
      .min { $0.1 < $1.1 }?.0
  }
  /// What happens there then, wherever in the app one is.
  let today = Today()
  /// The one on the screen.
  var shown: Spot?
  /// Where the pages should go next.
  var wanted: String?

  init() {
    // On the day itself there is nothing else to see.
    shown = all.values.first {
      guard let local = $0.eclipse?.local($0.at) else { return false }
      return Clock.now > local.first.addingTimeInterval(-43200) && Clock.now < local.last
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
