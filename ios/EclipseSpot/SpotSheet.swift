import EclipseTimes
import SwiftUI

/// The spot one has chosen: how long until the day, and what happens there then.
struct SpotSheet: View {
  let spot: Spot
  let mine: Mine
  @Environment(\.openURL) private var openURL
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    if let eclipse = spot.eclipse {
      page(eclipse, eclipse.local(spot.at))
    }
  }

  private func page(_ eclipse: Eclipse, _ local: Local) -> some View {
    ScrollView {
      VStack(spacing: 0) {
        Passing(eclipse: eclipse, at: spot.at, local: local, still: still)
          .frame(height: 300)
          .overlay(alignment: .topLeading) { title(local) }
        VStack(alignment: .leading, spacing: 22) {
          VStack(alignment: .leading, spacing: 2) {
            Countdown(to: local)
            Text(spot.says).font(.site(19).weight(.semibold))
          }
          VStack(spacing: 14) {
            ForEach(moments(local), id: \.what) { row($0) }
          }
          Text(LocalizedStringKey(keep(local)))
            .font(.site(17))
            .fixedSize(horizontal: false, vertical: true)
          VStack(spacing: 10) {
            HStack(spacing: 10) {
              Button("way") { openURL(directions) }
              Button("around") {
                mine.shown = nil
                mine.wanted = spot.page
              }
            }
            .buttonStyle(Pill())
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
    }
    .scrollBounceBehavior(.basedOnSize)
    .foregroundStyle(Look.ink)
    .background(Look.paper)
    .overlay(alignment: .topTrailing) { close }
    .presentationDragIndicator(.hidden)
    .preferredColorScheme(.light)
  }

  private func title(_ local: Local) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(spot.name).font(.site(22, .title2).weight(.bold))
      Text(local.middle, format: Date.FormatStyle(date: .long, time: .omitted, timeZone: spot.clocks))
        .font(.site(15).weight(.medium))
    }
    .foregroundStyle(Look.paper)
    .shadow(color: Look.ink.opacity(0.5), radius: 6)
    .padding(.leading, 22)
    .padding(.trailing, 70)
    .padding(.top, 20)
  }
  private var close: some View {
    Button {
      mine.shown = nil
    } label: {
      Image(systemName: "xmark")
        .font(.system(size: 17, weight: .bold))
        .foregroundStyle(Look.ink)
        .frame(width: 44, height: 44)
        .background(Look.paper, in: .circle)
    }
    .accessibilityLabel(Text("close"))
    .padding(14)
  }

  /// One thing that happens, and what to wear from then on.
  private struct Moment {
    let what: String
    let when: Date
    let text: Text
    var bare = false
  }
  private func moments(_ local: Local) -> [Moment] {
    guard local.kind != .none else { return [] }
    let long = Duration.seconds(local.dark)
      .formatted(
        .units(
          allowed: [.minutes, .seconds], width: .abbreviated, maximumUnitCount: 2, fractionalPart: .hide(rounded: .down)
        ))
    let most: [Moment] =
      switch local.kind {
      // At its edge nobody is sure of any.
      case .total where !local.edge:
        [
          Moment(what: "dark", when: local.start, text: Text("dark \(long)"), bare: Glasses.off(local) != nil),
          Moment(what: "light", when: local.end, text: Text("light")),
        ]
      case .ring where !local.edge: [Moment(what: "ring", when: local.start, text: Text("ring \(long)"))]
      default: [Moment(what: "most", when: local.middle, text: Text("most"))]
      }
    return [Moment(what: "first", when: local.first, text: Text("first"))] + most
      + [Moment(what: "last", when: local.last, text: Text("last"))]
  }
  private func row(_ m: Moment) -> some View {
    HStack(spacing: 14) {
      Text(m.when, format: Date.FormatStyle(date: .omitted, time: .shortened, timeZone: spot.clocks))
        .font(.site(19).weight(.bold).monospacedDigit())
        .frame(minWidth: 62, alignment: .leading)
      m.text.font(.site(19).weight(m.bare ? .bold : .medium))
      Spacer(minLength: 0)
      Image(systemName: m.bare ? "eye" : "eyeglasses")
        .font(.system(size: 18, weight: .semibold))
        .foregroundStyle(m.bare ? Look.ink : Look.soft)
        .accessibilityLabel(Text(LocalizedStringKey(m.bare ? "wear.off" : "wear.on")))
    }
    .accessibilityElement(children: .combine)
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
  private static let days: DateComponentsFormatter = {
    let f = DateComponentsFormatter()
    f.unitsStyle = .full
    f.allowedUnits = [.day]
    return f
  }()

  init(to: Local) { self.to = to }

  var body: some View {
    let start = to.kind == .none ? to.middle : to.start
    TimelineView(.everyMinute) { now in
      let left = start.timeIntervalSince(now.date)
      Group {
        if left > 86400 {
          Text(Self.days.string(from: left) ?? "")
        } else if left > 0 {
          Text(timerInterval: now.date...start).monospacedDigit()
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
