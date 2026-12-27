import CoreLocation

enum Whereabouts {
  /// Where the phone is, as well as it can tell within a few seconds. Nothing if it may not or cannot say.
  static func now() async -> CLLocation? {
    let session = CLServiceSession(authorization: .whenInUse)
    defer { session.invalidate() }
    var best: CLLocation?
    let until = Date.now.addingTimeInterval(60)
    var settled: Date?
    do {
      for try await update in CLLocationUpdate.liveUpdates() {
        if update.authorizationDenied || update.authorizationDeniedGlobally || update.authorizationRestricted {
          return nil
        }
        // Sometimes it begins with where the phone was yesterday.
        if let place = update.location, place.timestamp.timeIntervalSinceNow > -120,
          place.horizontalAccuracy < best?.horizontalAccuracy ?? .infinity
        {
          best = place
        }
        if let best, best.horizontalAccuracy < 20 { return best }
        // The first one is often a guess: a few seconds make it better.
        if best != nil, settled == nil { settled = Date.now.addingTimeInterval(4) }
        if update.locationUnavailable || Date.now > settled ?? until { return best }
      }
    } catch {}
    return best
  }
}

/// Where the phone is, every second: one that lies still says so too.
final class Steps: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private var last: CLLocation?
  private var since = ContinuousClock.now
  /// Whether it has found the phone since it was started. Far from any signal the first time takes a minute.
  private var found = false
  var on = false {
    didSet {
      if on == oldValue { return }
      if on { start() } else { manager.stopUpdatingLocation() }
    }
  }

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyBest
    manager.pausesLocationUpdatesAutomatically = false
    manager.requestWhenInUseAuthorization()
  }
  private func start() {
    (since, found) = (.now, false)
    manager.startUpdatingLocation()
  }
  /// The newest place, once, if it is good enough to take one's glasses off.
  func next() -> CLLocation? {
    defer { last = nil }
    if on, last == nil, ContinuousClock.now - since > .seconds(found ? 10 : 90) {
      // It has fallen silent: once more.
      manager.stopUpdatingLocation()
      start()
    }
    return last
  }

  func locationManager(_: CLLocationManager, didUpdateLocations places: [CLLocation]) {
    since = .now
    // It may begin with where the phone was yesterday, or with a guess.
    guard let place = places.last, abs(place.timestamp.timeIntervalSinceNow) < 10, place.horizontalAccuracy >= 0,
      place.horizontalAccuracy < 300
    else { return }
    (last, found) = (place, true)
  }
  func locationManager(_: CLLocationManager, didFailWithError _: any Error) {}
  func locationManagerDidChangeAuthorization(_: CLLocationManager) { if on { start() } }
}
