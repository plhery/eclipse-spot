import CoreLocation
import EclipseTimes
import SwiftUI

/// What is behind the phone, and over it the way the Sun takes that day.
struct LookUp: View {
  private struct Stop {
    let when: Date
    let sky: Sky
    var bearing: Bearing { Bearing(azimuth: sky.azimuth, altitude: sky.altitude) }
  }
  private let spot: Spot
  private let local: Local
  /// The Sun's way from the first bite to the last, and the Sun as it is every twenty minutes of it.
  private let trail: [Bearing]
  private let stops: [Stop]
  private let best: Stop
  /// Ten minutes before and after it.
  private let around: [Bearing]

  @State private var eyes: Eyes
  /// Somebody has just said that something else is the Sun.
  @State private var missed = 0
  @State private var wrong = false
  @State private var from: Bearing?
  @Environment(\.dismiss) private var dismiss
  @Environment(\.openURL) private var openURL

  /// Degrees a phone's compass is easily wrong by. As long as it doesn't know where it is, it shows the wrong north too.
  /// Set by the Sun, only as much as the finger.
  private var rough: Double { eyes.near ?? (eyes.here == nil ? 25 : 8) }

  init(spot: Spot, eclipse: Eclipse, local: Local) {
    (self.spot, self.local) = (spot, local)
    func stop(_ when: Date) -> Stop { Stop(when: when, sky: eclipse.sky(from: spot.at, when)) }
    let long = local.last.timeIntervalSince(local.first)
    trail = (0...60).map { stop(local.first.addingTimeInterval(long * Double($0) / 60)).bearing }
      .filter { $0.altitude > -0.8 }
    let between = stride(from: -9.0, through: 9, by: 1).filter { $0 != 0 }
      .map { local.middle.addingTimeInterval($0 * 1200) }
      .filter { $0 > local.first.addingTimeInterval(600) && $0 < local.last.addingTimeInterval(-600) }
    stops = ([local.first] + between + [local.last]).map(stop).filter { $0.sky.altitude > -0.8 }
    let best = stop(local.middle)
    self.best = best
    around = [-600, 600].map { stop(local.middle.addingTimeInterval($0)).bearing }
    _eyes = State(initialValue: Eyes(towards: best.bearing))
  }

  var body: some View {
    GeometryReader { room in
      TimelineView(.animation) { _ in
        Canvas { c, size in
          guard let gaze = eyes.gaze(size, Self.way) else { return }
          if eyes.lens == nil { ground(c, gaze, size) }
          draw(c, gaze, size)
        }
      }
      .contentShape(.rect)
      .gesture(turn(room.size))
      .onTapGesture { tapped($0, room.size) }
      .accessibilityHidden(true)
    }
    .background {
      ZStack(alignment: .top) {
        if let lens = eyes.lens {
          Preview(lens: lens)
        } else {
          LinearGradient(colors: [Color(hex: 0x4FA9D6), Color(hex: 0xCFE9EA)], startPoint: .top, endPoint: .bottom)
        }
        // The words up there can be read over a white sky too.
        LinearGradient(colors: [Look.ink.opacity(0.6), .clear], startPoint: .top, endPoint: .bottom).frame(height: 170)
      }
    }
    .ignoresSafeArea()
    .overlay(alignment: .topLeading) { title }
    .overlay(alignment: .topTrailing) { Cross { dismiss() } }
    .overlay(alignment: .bottom) { note }
    .preferredColorScheme(.light)
    .task { await eyes.open() }
    .task(id: missed) {
      guard missed > 0 else { return }
      wrong = true
      try? await Task.sleep(for: .seconds(2.5))
      if !Task.isCancelled { wrong = false }
    }
    .onAppear { Awake.by.insert("camera") }
    .onDisappear {
      Awake.by.remove("camera")
      eyes.shut()
    }
  }

  private static var way: UIInterfaceOrientation {
    let scene = UIApplication.shared.connectedScenes.lazy.compactMap { $0 as? UIWindowScene }.first
    return scene?.effectiveGeometry.interfaceOrientation ?? .portrait
  }

  // MARK: Words

  private var title: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(spot.name).font(.site(22, .title2).weight(.bold))
      Group {
        Text(spot.day(local.middle))
        if let away { Text("away \(away)") }
      }
      .font(.site(15).weight(.medium))
    }
    .foregroundStyle(Look.paper)
    .shadow(color: Look.ink.opacity(0.7), radius: 6)
    .padding(.leading, 22)
    .padding(.trailing, 70)
    .padding(.top, 16)
  }
  /// From the phone to the spot.
  private var metres: Double? {
    eyes.here?.distance(from: CLLocation(latitude: spot.lat, longitude: spot.lon))
  }
  /// How far from there it may be.
  private var within: Double { max(eyes.here?.horizontalAccuracy ?? 0, 0) }
  private var there: Bool { (metres ?? .infinity) + within <= 1000 }
  /// What is behind the phone is not what one will see there.
  private var away: String? {
    guard let metres, metres - within > 1000 else { return nil }
    return Measurement(value: metres, unit: UnitLength.meters).formatted(
      .measurement(width: .abbreviated, usage: .road).locale(.site))
  }

  private var note: some View {
    TimelineView(.periodic(from: .now, by: 5)) { _ in
      let now = Clock.now
      let during = Today.during(local, now)
      let hint = hint(now)
      let dark = dark(now)
      if during || hint != nil || !dark {
        VStack(spacing: 8) {
          if during {
            // They only come off where it gets dark.
            Label(
              Glasses.off(local) == nil ? "wear.always" : there ? "wear.off" : "wear.on", systemImage: "eyeglasses")
          }
          if eyes.refused {
            Button("camera") { openURL(URL(string: UIApplication.openSettingsURLString)!) }.underline()
          } else if !during, let hint {
            Text(hint)
          }
          if !during, !dark { Label("never", systemImage: "eye.slash.fill").fontWeight(.bold) }
        }
        .font(.site(17).weight(.semibold))
        .foregroundStyle(Look.ink)
        .multilineTextAlignment(.center)
        .padding(.horizontal, 20)
        .padding(.vertical, 14)
        .background(Look.paper, in: .rect(cornerRadius: 22))
        .padding(.horizontal, 22)
        .padding(.bottom, 14)
      }
    }
  }
  private func hint(_ now: Date) -> LocalizedStringKey? {
    if eyes.refused { return "camera" }
    if wrong { return "wrong" }
    guard eyes.off == nil, !eyes.byHand else { return nil }
    return outside(now) == nil || eyes.lens == nil ? "rough" : "tap"
  }
  /// Whether the Sun has set for sure where the phone is.
  private func dark(_ now: Date) -> Bool {
    guard let here = eyes.here else { return false }
    return sun(from: Place(lat: here.coordinate.latitude, lon: here.coordinate.longitude), now).altitude < -1
  }

  // MARK: Fingers

  /// The Sun as it stands now where the phone is, once it is well up.
  private func outside(_ now: Date) -> Bearing? {
    guard let here = eyes.here else { return nil }
    let sun = sun(from: Place(lat: here.coordinate.latitude, lon: here.coordinate.longitude), now)
    return sun.altitude > 3 ? sun : nil
  }
  private func tapped(_ p: CGPoint, _ size: CGSize) {
    // At the edge a finger only holds the phone.
    guard CGRect(origin: .zero, size: size).insetBy(dx: 24, dy: 24).contains(p) else { return }
    guard eyes.lens != nil, !eyes.byHand, let sun = outside(Clock.now), let gaze = eyes.gaze(size, Self.way) else {
      return
    }
    if eyes.set(sun, at: p, in: gaze) { wrong = false } else { missed += 1 }
  }
  private func turn(_ size: CGSize) -> some Gesture {
    DragGesture(minimumDistance: 8)
      .onChanged { drag in
        guard eyes.byHand else { return }
        let start = from ?? eyes.turned
        from = start
        let points = max(size.width, size.height) / 69
        eyes.turned = Bearing(
          azimuth: (start.azimuth - drag.translation.width / points + 360).truncatingRemainder(dividingBy: 360),
          altitude: min(max(start.altitude + drag.translation.height / points, -20), 80))
      }
      .onEnded { _ in from = nil }
  }

  // MARK: Pictures

  /// Without a camera there is at least a horizon.
  private func ground(_ c: GraphicsContext, _ gaze: Gaze, _ size: CGSize) {
    let ahead = gaze.bearing(gaze.middle).azimuth
    let along = stride(from: -60.0, through: 60, by: 4).map { ahead + $0 }
    let edge = along.compactMap { gaze.point(Bearing(azimuth: $0, altitude: 0)) }
    let below = along.reversed().compactMap { gaze.point(Bearing(azimuth: $0, altitude: -50)) }
    c.fill(Path { $0.addLines(edge + below) }, with: .color(Color(hex: 0x7FA98B)))
  }

  private func draw(_ c: GraphicsContext, _ gaze: Gaze, _ size: CGSize) {
    if !eyes.byHand { band(c, gaze) }
    let line = Path { path in
      var open = false
      for b in trail {
        guard let p = gaze.point(b) else {
          open = false
          continue
        }
        if open { path.addLine(to: p) } else { path.move(to: p) }
        open = true
      }
    }
    c.stroke(
      line, with: .color(Look.ink.opacity(0.35)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
    c.stroke(line, with: .color(Look.sun), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
    for stop in stops {
      guard let p = gaze.point(stop.bearing) else { continue }
      face(c, stop.sky, p, 9, up(gaze, stop.bearing, p))
      if stop.when == local.first || stop.when == local.last, trail.count > 2 {
        // Past the end of the line.
        let inner = gaze.point(trail[stop.when == local.first ? 2 : trail.count - 3]) ?? p
        time(c, stop.when, p, 9, towards: CGVector(dx: p.x - inner.x, dy: p.y - inner.y), within: size)
      }
    }
    if let p = gaze.point(best.bearing), CGRect(origin: .zero, size: size).insetBy(dx: 10, dy: 10).contains(p) {
      // As big as it really is, with room around it: what stands there stays in sight.
      face(c, best.sky, p, gaze.focal * tan(0.2666 * .pi / 180), up(gaze, best.bearing, p))
      let ring = Path(ellipseIn: CGRect(x: p.x - 24, y: p.y - 24, width: 48, height: 48))
      c.stroke(ring, with: .color(Look.ink.opacity(0.35)), lineWidth: 7)
      c.stroke(ring, with: .color(Look.sun), lineWidth: 4)
      // Beside the line, on the right as long as there is room.
      let ends = around.compactMap(gaze.point)
      var beside = CGVector(dx: 0, dy: 1)
      if ends.count == 2 { beside = CGVector(dx: ends[1].y - ends[0].y, dy: ends[0].x - ends[1].x) }
      if (beside.dx < 0) != (p.x > size.width - 130) { beside = CGVector(dx: -beside.dx, dy: -beside.dy) }
      let when = local.kind == .partial || local.edge ? local.middle : local.start
      time(c, when, p, 24, towards: beside, within: size, big: true)
    } else {
      arrow(c, gaze.way(best.bearing), size)
    }
  }

  /// Where it may as well be, for all the compass knows.
  private func band(_ c: GraphicsContext, _ gaze: Gaze) {
    func beside(_ by: Double) -> [CGPoint] {
      trail.compactMap { gaze.point(Bearing(azimuth: $0.azimuth + by, altitude: $0.altitude)) }
    }
    for k in 1...4 {
      let by = rough * Double(k) / 4
      c.fill(Path { $0.addLines(beside(-by) + beside(by).reversed()) }, with: .color(Look.sun.opacity(0.1)))
    }
  }

  /// How far the sky there is turned on the screen, in radians.
  private func up(_ gaze: Gaze, _ b: Bearing, _ p: CGPoint) -> Angle {
    guard let above = gaze.point(Bearing(azimuth: b.azimuth, altitude: b.altitude + 0.5)) else { return .zero }
    return .radians(atan2(above.x - p.x, p.y - above.y))
  }

  private func face(_ c: GraphicsContext, _ sky: Sky, _ p: CGPoint, _ r: Double, _ turned: Angle) {
    var c = c
    c.translateBy(x: p.x, y: p.y)
    c.rotate(by: turned)
    func disc(_ x: Double, _ y: Double, _ r: Double) -> Path {
      Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
    }
    c.fill(disc(0, 0, r + 1.5), with: .color(Look.ink))
    c.drawLayer { left in
      left.clip(to: disc(sky.x * r, -sky.y * r, sky.moon * r), options: .inverse)
      left.fill(disc(0, 0, r), with: .color(Look.sun))
    }
  }

  private func time(
    _ c: GraphicsContext, _ when: Date, _ p: CGPoint, _ r: Double, towards: CGVector, within screen: CGSize,
    big: Bool = false
  ) {
    let said = Text(spot.hour(when))
      .font(.site(big ? 19 : 15).weight(.bold)).foregroundStyle(Look.ink)
    let text = c.resolve(said)
    let size = text.measure(in: CGSize(width: 200, height: 60))
    let (w, h) = (size.width + 18, size.height + 6)
    func box(_ way: CGVector) -> CGRect {
      let long = max(hypot(way.dx, way.dy), 0.001)
      let (x, y) = (way.dx / long, way.dy / long)
      let far = r + 8 + abs(x) * w / 2 + abs(y) * h / 2
      return CGRect(x: p.x + x * far - w / 2, y: p.y + y * far - h / 2, width: w, height: h)
    }
    var place = box(towards)
    // At the upper or lower edge of the screen it goes to the side.
    if place.minY < 4 || place.maxY > screen.height - 4 { place = box(CGVector(dx: towards.dx < 0 ? -1 : 1, dy: 0)) }
    c.fill(Path(roundedRect: place, cornerRadius: h / 2), with: .color(big ? Look.sun : Look.paper))
    c.draw(text, at: CGPoint(x: place.midX, y: place.midY))
  }

  /// Turn the phone this way.
  private func arrow(_ c: GraphicsContext, _ way: Double, _ size: CGSize) {
    var c = c
    let far = min(size.width, size.height) / 2 - 56
    c.translateBy(x: size.width / 2 + sin(way) * far, y: size.height / 2 - cos(way) * far)
    c.fill(Path(ellipseIn: CGRect(x: -32, y: -32, width: 64, height: 64)), with: .color(Look.sun))
    c.rotate(by: .radians(way))
    let arrow = c.resolve(
      Text(Image(systemName: "arrow.up")).font(.system(size: 28, weight: .bold)).foregroundStyle(Look.ink))
    c.draw(arrow, at: .zero)
  }
}

/// Closes what lies over everything else.
struct Cross: View {
  let action: () -> Void
  var body: some View {
    Button(action: action) {
      Image(systemName: "xmark")
        .font(.system(size: 17, weight: .bold))
        .foregroundStyle(Look.ink)
        .frame(width: 44, height: 44)
        .background(Look.paper, in: .circle)
    }
    .accessibilityLabel(Text("close"))
    .padding(14)
  }
}
