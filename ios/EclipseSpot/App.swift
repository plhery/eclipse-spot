import EclipseTimes
import SwiftUI

@main
struct EclipseSpotApp: App {
  @State private var mine = Mine()
  /// The site's letters are 17 high. They grow with the phone's, as long as its pages have their 320 across.
  @ScaledMetric private var letters = 17.0
  @State private var width = 320.0
  @Environment(\.scenePhase) private var phase

  init() { Look.learn() }

  var body: some Scene {
    WindowGroup {
      SiteView(mine: mine, zoom: max(1, min(letters / 17, width / 320, 1.6)))
        .onGeometryChange(for: Double.self) {
          $0.size.width
        } action: {
          width = $0
        }
        .ignoresSafeArea()
        .background(Color("Sky").ignoresSafeArea())
        .dark(mine.today)
        .sheet(item: $mine.shown) { SpotSheet(spot: $0, mine: mine) }
        // While there is a line: on the day there may be none.
        .task(id: phase) { if phase == .active { await Clock.ask() } }
        .task(id: mine.next) {
          guard let spot = mine.next, let eclipse = spot.eclipse else { return }
          await mine.today.go(eclipse, eclipse.local(spot.at))
        }
        // The widget: "eclipse-spot-app:2027-08-02".
        .onOpenURL { mine.shown = mine.all[$0.absoluteString.split(separator: ":").last.map(String.init) ?? ""] }
        .environment(\.locale, .site)
    }
  }
}
