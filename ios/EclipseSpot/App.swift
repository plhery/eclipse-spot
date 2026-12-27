import SwiftUI

@main
struct EclipseSpotApp: App {
  @State private var mine = Mine()

  init() { Look.learn() }

  var body: some Scene {
    WindowGroup {
      SiteView(mine: mine)
        .ignoresSafeArea()
        .background(Color("Sky").ignoresSafeArea())
        .sheet(item: $mine.shown) { SpotSheet(spot: $0, mine: mine) }
        // The widget: "eclipse-spot-app:2027-08-02".
        .onOpenURL { mine.shown = mine.all[$0.absoluteString.split(separator: ":").last.map(String.init) ?? ""] }
    }
  }
}
