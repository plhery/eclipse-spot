import EclipseTimes
import Foundation
import Observation

/// The spot somebody has chosen for an eclipse.
struct Spot: Codable, Identifiable, Hashable {
  let date: String
  let lat, lon: Double
  /// As the site calls it: "Playa de La Malagueta", and with its town and country.
  let name, place: String
  /// Whose clocks are right there.
  let zone: String
  /// The site's answer: "You’ll see it."
  let says: String
  /// All its land is on the phone.
  let whole: Bool

  var id: String { date }
  var at: Place { Place(lat: lat, lon: lon) }
  var eclipse: Eclipse? { Eclipse.coming.first { $0.date == date } }
  var clocks: TimeZone { TimeZone(identifier: zone) ?? .gmt }
  /// Where the site shows it.
  var page: String {
    "#\(date)/\(lat),\(lon)/\(name.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")"
  }
}

extension Eclipse {
  /// The site's own list, packed as it is.
  static let coming: [Eclipse] = {
    guard let file = Bundle.main.url(forResource: "coming", withExtension: "json"),
      let all = try? Eclipse.all(in: Data(contentsOf: file))
    else { fatalError("No list of eclipses in the app") }
    return all
  }()
}

/// The spots chosen, one for each eclipse, kept on the phone.
@Observable final class Mine {
  private static let key = "mine"
  private(set) var all: [String: Spot] = [:] {
    didSet { UserDefaults.standard.set(try? JSONEncoder().encode(all), forKey: Self.key) }
  }
  /// The one on the screen.
  var shown: Spot?
  /// Where the pages should go next.
  var wanted: String?

  init() {
    if let kept = UserDefaults.standard.data(forKey: Self.key) {
      all = (try? JSONDecoder().decode([String: Spot].self, from: kept)) ?? [:]
    }
  }

  func choose(_ spot: Spot) {
    all[spot.date] = spot
    shown = spot
  }
  func remove(_ spot: Spot) {
    all[spot.date] = nil
    shown = nil
  }
}
