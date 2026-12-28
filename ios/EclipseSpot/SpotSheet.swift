import EclipseTimes
import SwiftUI

/// The spot one has chosen: how long until the day, and what happens there then.
struct SpotSheet: View {
  let spot: Spot
  let mine: Mine
  @Environment(\.openURL) private var openURL
  @Environment(\.accessibilityReduceMotion) private var still
  /// Through the camera.
  @State private var looking = false

  var body: some View {
    if let eclipse = spot.eclipse {
      let local = eclipse.local(spot.at)
      page(eclipse, local)
        .overlay(alignment: .topTrailing) { Cross { mine.shown = nil } }
        .dark(mine.today)
    }
  }

  private func page(_ eclipse: Eclipse, _ local: Local) -> some View {
    GeometryReader { room in
      let (left, right) = (room.safeAreaInsets.leading, room.safeAreaInsets.trailing)
      ScrollView {
        VStack(spacing: 0) {
          picture(eclipse, local)
            // Lying on its side a phone has little room.
            .frame(height: min(300, room.size.height * 0.5))
            .overlay(alignment: .topLeading) { title(local).padding(.leading, left) }
          words(local)
            .padding(.leading, left)
            .padding(.trailing, right)
        }
      }
      .scrollBounceBehavior(.basedOnSize)
      .ignoresSafeArea(edges: .horizontal)
    }
    .foregroundStyle(Look.ink)
    .background(Look.paper)
    .fullScreenCover(isPresented: $looking) {
      LookUp(spot: spot, eclipse: eclipse, local: local).dark(mine.today)
    }
    .presentationDragIndicator(.hidden)
    .preferredColorScheme(.light)
  }

  /// On the day itself the Sun as it is right now.
  private func picture(_ eclipse: Eclipse, _ local: Local) -> some View {
    TimelineView(.periodic(from: .now, by: 1)) { _ in
      if Today.during(local, Clock.now) {
        SkyPicture(eclipse: eclipse, at: spot.at, local: local, second: Clock.now.timeIntervalSince(local.middle))
      } else {
        Passing(eclipse: eclipse, at: spot.at, local: local, still: still)
      }
    }
  }

  private func words(_ local: Local) -> some View {
    VStack(alignment: .leading, spacing: 22) {
      VStack(alignment: .leading, spacing: 2) {
        Countdown(to: local, clocks: spot.clocks)
        TimelineView(.everyMinute) { _ in
          if Today.during(local, Clock.now) {
            VStack(alignment: .leading, spacing: 6) {
              Label("wear.on", systemImage: "eyeglasses").font(.site(24).weight(.bold))
              if mine.today.ready || mine.today.mute {
                Text(mine.today.ready ? "stay" : "loud").font(.site(19).weight(.semibold))
                Button { mine.today.hear() } label: {
                  Label("hear", systemImage: "speaker.wave.2.fill")
                    .font(.site(17).weight(.bold))
                    .padding(.horizontal, 16)
                    .frame(minHeight: 48)
                    .background(Look.sand, in: .rect(cornerRadius: 18))
                }
                .buttonStyle(.plain)
                .padding(.top, 4)
              }
            }
          } else if local.left(Clock.now, spot.clocks) == .over {
            Text("over").font(.site(24).weight(.bold))
          } else {
            Text(spot.says).font(.site(19).weight(.semibold))
          }
        }
      }
      VStack(spacing: 14) {
        let all = moments(local)
        ForEach(all, id: \.when) { row($0, of: all) }
        if !Bell.times(local).isEmpty { bell }
      }
      .animation(still ? nil : .snappy, value: rings)
      Label(LocalizedStringKey(keep(local)), systemImage: "eyeglasses")
        .font(.site(17))
        .fixedSize(horizontal: false, vertical: true)
      VStack(spacing: 10) {
        if local.kind != .none {
          Button("look") { looking = true }.buttonStyle(Pill(main: true))
        }
        // Large letters need all the room there is.
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 10) { both }
          VStack(spacing: 10) { both }
        }
        .buttonStyle(Pill())
        .fixedSize(horizontal: false, vertical: true)
        if spot.whole {
          Label("offline", systemImage: "arrow.down.circle.fill")
            .font(.site(16).weight(.medium))
            .padding(.top, 8)
        }
        Button("remove") { mine.remove(spot) }
          .font(.site(16).weight(.semibold))
          .foregroundStyle(Look.soft)
          .frame(minHeight: 44)
      }
    }
    .padding(.horizontal, 22)
    .padding(.vertical, 24)
  }

  @ViewBuilder private var both: some View {
    Button("way") { openURL(directions) }
    Button("around") {
      mine.shown = nil
      mine.wanted = spot.page
    }
  }
  private func title(_ local: Local) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(spot.name).font(.site(22, .title2).weight(.bold))
      Text(spot.day(local.middle))
        .font(.site(15).weight(.medium))
    }
    .foregroundStyle(Look.paper)
    .shadow(color: Look.ink.opacity(0.5), radius: 6)
    .padding(.leading, 22)
    .padding(.trailing, 70)
    .padding(.top, 20)
  }
  private var rings: Bool { mine.rings.contains(spot.date) }
  /// Whoever said no to it once has to change that in the phone's settings.
  private var bell: some View {
    Toggle(
      isOn: Binding(
        get: { rings },
        set: { on in
          if on, Bell.forbidden { return openURL(URL(string: UIApplication.openSettingsURLString)!) }
          Task { await mine.ring(spot, on) }
        })
    ) {
      Text("bell").font(.site(19).weight(.bold))
    }
    .tint(Look.sun)
    .padding(.horizontal, 16)
    .padding(.vertical, 8)
    .frame(minHeight: 54)
    .background(Look.sand, in: .rect(cornerRadius: 18))
    .padding(.top, 4)
  }

  /// One thing that happens, and what to wear from then on.
  private struct Moment {
    enum Sign { case on, off, bell }
    let when: Date
    let text: Text
    var sign = Sign.on
  }
  private func moments(_ local: Local) -> [Moment] {
    guard local.kind != .none else { return [] }
    let most: [Moment] =
      switch local.kind {
      // At its edge nobody is sure of any.
      case .total where !local.edge:
        [
          Moment(when: local.start, text: Text("dark \(spot.lasts)"), sign: Glasses.off(local) == nil ? .on : .off)
        ]
          // Where the Sun sets in the dark it does not get light again.
          + (local.end == local.until && local.until != local.last
            ? [] : [Moment(when: local.end, text: Text("light"))])
      case .ring where !local.edge: [Moment(when: local.start, text: Text("ring \(spot.lasts)"))]
      default: [Moment(when: local.middle, text: Text("most"))]
      }
    let bells = rings ? Bell.times(local).map { Moment(when: $0, text: Text("bell"), sign: .bell) } : []
    // Nobody sees what happens under the horizon.
    var ends: [Moment] = []
    if local.from == local.first { ends.append(Moment(when: local.first, text: Text("first"))) }
    if local.until == local.last { ends.append(Moment(when: local.last, text: Text("last"))) }
    return (ends + most + bells).sorted { $0.when < $1.when }
  }
  private func row(_ m: Moment, of all: [Moment]) -> some View {
    HStack(spacing: 14) {
      // As wide as the widest of them.
      ZStack(alignment: .leading) {
        ForEach(all, id: \.when) { clock($0.when).hidden() }
        clock(m.when)
      }
      .fixedSize()
      m.text.font(.site(19).weight(m.sign == .off ? .bold : .medium))
      Spacer(minLength: 0)
      switch m.sign {
      case .on: Image(systemName: "eyeglasses").accessibilityLabel(Text("wear.on")).foregroundStyle(Look.soft)
      case .off: Image(systemName: "eye").accessibilityLabel(Text("wear.off"))
      case .bell: Image(systemName: "bell.fill").accessibilityHidden(true).foregroundStyle(Look.soft)
      }
    }
    .font(.system(size: 18, weight: .semibold))
    .foregroundStyle(m.sign == .bell ? Look.soft : Look.ink)
    .accessibilityElement(children: .combine)
  }
  private func clock(_ when: Date) -> some View {
    Text(spot.hour(when))
      .font(.site(19).weight(.bold).monospacedDigit())
  }
  private func keep(_ local: Local) -> String {
    switch local.kind {
    case .ring: "keep.ring"
    case .total: local.edge ? "keep.edge" : "keep.total"
    default: "keep.none"
    }
  }
  private var directions: URL {
    URL(string: "https://maps.apple.com/?daddr=\(spot.lat),\(spot.lon)")!
  }
}

/// Days until then, and on the last one the hours.
private struct Countdown: View {
  let to: Local
  let clocks: TimeZone

  var body: some View {
    TimelineView(.everyMinute) { _ in
      Group {
        switch to.left(Clock.now, clocks) {
        case .days(let n): Text(said(days: n))
        case .hours(let then):
          Text(timerInterval: Date.now...max(.now, then.addingTimeInterval(-Clock.ahead))).monospacedDigit()
        case .ending, .over: EmptyView()
        }
      }
      .font(.site(46, .largeTitle).weight(.bold))
      .lineLimit(1)
      .minimumScaleFactor(0.6)
    }
  }
}

/// The eclipse once through, and then it stays at its best. A finger takes it back and forth.
private struct Passing: View {
  let eclipse: Eclipse
  let at: Place
  let local: Local
  let still: Bool
  @State private var second: Double
  @State private var from: Double?

  init(eclipse: Eclipse, at: Place, local: Local, still: Bool) {
    (self.eclipse, self.at, self.local, self.still) = (eclipse, at, local, still)
    _second = State(initialValue: still ? 0 : local.first.timeIntervalSince(local.middle))
  }

  var body: some View {
    let ends = (local.first.timeIntervalSince(local.middle), local.last.timeIntervalSince(local.middle))
    SkyPicture(eclipse: eclipse, at: at, local: local, second: second)
      .contentShape(.rect)
      .gesture(
        DragGesture(minimumDistance: 8)
          .onChanged { drag in
            let start = from ?? second
            from = start
            // Slowly where it matters: close to the dark a finger's width is a few seconds.
            second = min(max(start + drag.translation.width * 12, ends.0), ends.1)
          }
          .onEnded { _ in
            from = nil
            withAnimation(.easeInOut(duration: 1.6)) { second = 0 }
          }
      )
      .onAppear {
        guard !still else { return }
        withAnimation(.easeOut(duration: 4).delay(0.3)) { second = 0 }
      }
  }
}
