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
