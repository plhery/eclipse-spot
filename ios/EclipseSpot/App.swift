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
    }
  }
}
