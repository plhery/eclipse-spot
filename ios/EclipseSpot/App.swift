import EclipseTimes
import SwiftUI

@main
struct EclipseSpotApp: App {
  @State private var mine = Mine()
  @Environment(\.scenePhase) private var phase

  init() { Look.learn() }

  var body: some Scene {
    WindowGroup {
      Site(mine: mine)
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

/// The site, with letters as large as the phone's.
private struct Site: View {
  let mine: Mine
  /// The site's own are 17 high.
  @ScaledMetric private var letters = 17.0
  @State private var size = CGSize(width: 320, height: 568)

  /// With larger ones its pages are laid out as on a smaller phone, but never a smaller one than there is.
  private var room: String {
    let scale = min(letters / 17, 1.6, size.width / 320, size.height / 568)
    guard scale > 1 else { return "width=device-width, initial-scale=1" }
    let across = (size.width / scale).rounded()
    return "width=\(Int(across)), initial-scale=\(size.width / across)"
  }
  var body: some View {
    SiteView(mine: mine, room: room)
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: {
        size = $0
      }
  }
}
