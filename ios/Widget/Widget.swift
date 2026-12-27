import EclipseTimes
import SwiftUI
import WidgetKit

@main struct Widgets: WidgetBundle {
  init() { Look.learn() }
  var body: some Widget { SpotWidget() }
}

/// How long until the eclipse at one's spot.
struct SpotWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "spot", provider: Days()) { Face(day: $0).environment(\.locale, .site) }
      .configurationDisplayName("mine")
      .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
      .contentMarginsDisabled()
  }
}

struct Day: TimelineEntry {
  let date: Date
  var spot: Spot?
  var local: Local?
}

struct Days: TimelineProvider {
  /// For the gallery, where nobody has a spot yet.
  private static let sample = Spot(
    date: "2027-08-02", lat: 36.7195, lon: -4.4072, name: "Playa de La Malagueta", place: "", zone: "Europe/Madrid",
    says: "", lasts: "", whole: true)

  /// The next one of the spots chosen.
  private func next(_ now: Date) -> (Spot, Local)? {
    for spot in Spot.kept.values.sorted(by: { $0.date < $1.date }) {
      if let local = spot.eclipse?.local(spot.at), local.left(now, spot.clocks) != .over { return (spot, local) }
    }
    return nil
  }
  func placeholder(in context: Context) -> Day {
    Day(date: .now, spot: Self.sample, local: Self.sample.eclipse?.local(Self.sample.at))
  }
  func getSnapshot(in context: Context, completion: @escaping (Day) -> Void) {
    if let (spot, local) = next(.now) {
      completion(Day(date: .now, spot: spot, local: local))
    } else {
      completion(context.isPreview ? placeholder(in: context) : Day(date: .now))
    }
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Day>) -> Void) {
    guard let (spot, local) = next(.now) else {
      return completion(Timeline(entries: [Day(date: .now)], policy: .never))
    }
    // Once it is over the next one takes its place, by asking again.
    let days = ([.now] + local.turns(.now, spot.clocks, days: 7)).map { Day(date: $0, spot: spot, local: local) }
    completion(Timeline(entries: days, policy: .atEnd))
  }
}

struct Face: View {
  let day: Day
  @Environment(\.widgetFamily) private var family

  var body: some View {
    content.widgetURL(day.spot.flatMap { URL(string: "eclipse-spot-app:\($0.date)") })
  }

  @ViewBuilder private var content: some View {
    switch family {
    case .accessoryInline: inline
    case .accessoryCircular: circle
    case .accessoryRectangular: lines
    case .systemMedium:
      HStack(spacing: 0) {
        Color.clear
        words.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      }
      .containerBackground(for: .widget) {
        HStack(spacing: 0) {
          picture
          Look.paper
        }
      }
    default:
      VStack(spacing: 0) {
        Color.clear
        words.frame(maxWidth: .infinity, alignment: .leading)
      }
      .containerBackground(for: .widget) { picture.overlay(alignment: .bottom) { Look.paper.frame(height: 74) } }
    }
  }

  /// The best of it, as it looks from there.
  @ViewBuilder private var picture: some View {
    if let eclipse = day.spot?.eclipse ?? Eclipse.coming.first(where: { $0.isAhead(day.date) && $0.kind == .total }),
      let at = day.spot?.at ?? Optional(Place(lat: 36.7195, lon: -4.4072))
    {
      SkyPicture(
        eclipse: eclipse, at: at, local: day.local ?? eclipse.local(at), second: 0,
        middle: family == .systemMedium ? .init(x: 0.5, y: 0.5) : .init(x: 0.5, y: 0.27), size: 0.17)
    }
  }

  /// "583 days", or the hours on the last one.
  @ViewBuilder private var left: some View {
    if let spot = day.spot, let local = day.local {
      switch local.left(day.date, spot.clocks) {
      case .days(let n): Text(said(days: n))
      case .hours(let to): Text(timerInterval: day.date...to).monospacedDigit()
      case .ending where local.until == local.last:
        Text(verbatim: "\(String(localized: "last")) \(time(local.last, spot))")
      case .ending, .over: Text(verbatim: "")
      }
    }
  }
  private func time(_ when: Date, _ spot: Spot) -> String {
    when.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: .site, timeZone: spot.clocks))
  }
  private func date(_ local: Local, _ spot: Spot) -> String {
    let day = Date.FormatStyle(locale: .site, timeZone: spot.clocks).day().month(.abbreviated).year()
    return local.start.formatted(day)
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 1) {
      if let spot = day.spot, let local = day.local {
        left.font(.site(27, .title2).weight(.bold)).lineLimit(1).minimumScaleFactor(0.6)
        Text(spot.name).font(.site(14).weight(.semibold)).lineLimit(family == .systemMedium ? 3 : 1)
        if family == .systemMedium {
          Text(date(local, spot)).font(.site(14).weight(.medium)).padding(.top, 6)
          Text(time(local.start, spot)).font(.site(14).weight(.medium))
        }
      } else {
        Text("pick").font(.site(20, .title3).weight(.bold))
      }
    }
    .foregroundStyle(Look.ink)
    .padding(.horizontal, 16)
    .frame(height: family == .systemMedium ? nil : 74)
  }

  // MARK: On the lock screen

  @ViewBuilder private var inline: some View {
    if day.spot == nil {
      Label("pick", systemImage: "sun.max")
    } else {
      Label {
        left
      } icon: {
        Image(systemName: "sun.max")
      }
    }
  }
  private var circle: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 0) {
        Image(systemName: "sun.max.fill").font(.system(size: 14))
        if let spot = day.spot, let local = day.local {
          if case .days(let n) = local.left(day.date, spot.clocks) {
            Text(n, format: .number.locale(.site)).font(.site(20).weight(.bold))
          } else {
            left.font(.site(14).weight(.bold)).multilineTextAlignment(.center)
          }
        }
      }
      .minimumScaleFactor(0.6)
      .padding(4)
    }
    .containerBackground(.clear, for: .widget)
  }
  private var lines: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let spot = day.spot, let local = day.local {
        left.font(.site(20, .title3).weight(.bold))
        Text(spot.name).font(.site(14).weight(.medium)).lineLimit(1)
        Text("\(date(local, spot)) · \(time(local.start, spot))").font(.site(14))
      } else {
        Label("pick", systemImage: "sun.max").font(.site(17).weight(.bold))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .containerBackground(.clear, for: .widget)
  }
}
