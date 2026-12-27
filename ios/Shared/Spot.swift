import EclipseTimes
import Foundation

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
  /// How long it is dark or a ring there, as the site says it: "1 min 55".
  let lasts: String
  /// All its land is on the phone.
  var whole: Bool

  var id: String { date }
  var at: Place { Place(lat: lat, lon: lon) }
  var eclipse: Eclipse? { Eclipse.coming.first { $0.date == date } }
  var clocks: TimeZone { TimeZone(identifier: zone) ?? .gmt }
  /// Text(_:format:) would show them by the phone's own clock, whatever zone the format names.
  func hour(_ when: Date) -> String {
    when.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: .site, timeZone: clocks))
  }
  func day(_ when: Date) -> String {
    when.formatted(Date.FormatStyle(date: .long, time: .omitted, locale: .site, timeZone: clocks))
  }
  /// Where the site shows it.
  var page: String {
    "#\(date)/\(lat),\(lon)/\(name.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")"
  }

  /// What app and widget both read.
  static var shelf: UserDefaults { UserDefaults(suiteName: "group.com.plhery.EclipseSpot") ?? .standard }
  static var kept: [String: Spot] {
    get {
      shelf.data(forKey: "mine").flatMap { try? JSONDecoder().decode([String: Spot].self, from: $0) } ?? [:]
    }
    set { shelf.set(try? JSONEncoder().encode(newValue), forKey: "mine") }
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

/// "583 days"
func said(days: Int) -> String {
  let f = DateComponentsFormatter()
  f.calendar?.locale = .site
  f.unitsStyle = .full
  f.allowedUnits = [.day]
  return f.string(from: DateComponents(day: days)) ?? "\(days)"
}
