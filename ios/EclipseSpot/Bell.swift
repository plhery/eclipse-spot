import AlarmKit
import CryptoKit
import EclipseTimes
import SwiftUI
import UserNotifications

/// Rings before it is dark, on a silent phone too. The day before, at the same hour, a quiet word to go and check the view.
enum Bell {
  private nonisolated struct Nothing: AlarmMetadata {}

  static var allowed: Bool { AlarmManager.shared.authorizationState == .authorized }
  static var forbidden: Bool { AlarmManager.shared.authorizationState == .denied }
  static var asked: Bool { AlarmManager.shared.authorizationState != .notDetermined }
  /// Asks, if nobody has been asked yet.
  @discardableResult static func ask() async -> Bool {
    (try? await AlarmManager.shared.requestAuthorization()) == .authorized
  }

  private static var last: Task<Bool, Never>?
  /// One after the other, and to the end, even if the app is closed that very moment.
  private static func inTurn(_ work: @escaping () async -> Bool) async -> Bool {
    let before = last
    let next = Task {
      _ = await before?.value
      return await work()
    }
    last = next
    return await next.value
  }

  /// Still to come.
  static func times(_ local: Local) -> [Date] {
    local.kind == .none ? [] : Local.bells.map { local.start.addingTimeInterval(-$0) }.filter { $0 > Clock.now }
  }

  /// Whether it will ring.
  /// - Parameter all: also the bells that are set already.
  @discardableResult static func on(_ spot: Spot, all: Bool = true) async -> Bool {
    await inTurn { await set(spot, all) }
  }
  static func off(_ spot: Spot) async {
    _ = await inTurn {
      cancel(spot)
      return true
    }
  }
  private static func set(_ spot: Spot, _ all: Bool) async -> Bool {
    if all { cancel(spot) }
    guard let local = spot.eclipse?.local(spot.at), !times(local).isEmpty, await ask() else { return false }
    let there = all ? [] : Set(((try? AlarmManager.shared.alarms) ?? []).map(\.id))
    var set = 0
    for before in Local.bells {
      let when = local.start.addingTimeInterval(-before)
      guard when > Clock.now else { continue }
      if there.contains(id(spot, before)) {
        set += 1
        continue
      }
      let looks = AlarmAttributes<Nothing>(
        presentation: AlarmPresentation(alert: alert(title(local, before))), tintColor: Look.sun)
      let alarm = try? await AlarmManager.shared.schedule(
        id: id(spot, before),
        configuration: .alarm(schedule: .fixed(when.addingTimeInterval(-Clock.ahead)), attributes: looks))
      if alarm != nil { set += 1 }
    }
    await rehearse(spot, local, again: all)
    return set > 0
  }
  private static func cancel(_ spot: Spot) {
    for before in Local.bells { try? AlarmManager.shared.cancel(id: id(spot, before)) }
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [spot.date])
  }

  /// Always the same one.
  private static let over = UUID(uuidString: "0B5E55ED-5CA1-4AB1-8E0F-20270802A000")!
  private static var setting: Task<Void, Never>?
  /// Whatever becomes of the app while the glasses are off, as when somebody opens the camera: the phone itself says
  /// that they have to be on again, eight seconds before the light. Only one that lets it ring: nobody is asked in the
  /// dark. Nothing once it has been heard.
  static func back(_ until: Date?) {
    let before = setting
    setting = Task {
      // One after the other: this phone sets them when it likes.
      await before?.value
      try? AlarmManager.shared.cancel(id: over)
      guard let until, allowed else { return }
      let looks = AlarmAttributes<Nothing>(presentation: AlarmPresentation(alert: alert("on!")), tintColor: Look.sun)
      _ = try? await AlarmManager.shared.schedule(
        id: over,
        configuration: .alarm(schedule: .fixed(until.addingTimeInterval(4 - Clock.ahead)), attributes: looks))
    }
  }

  private static func title(_ local: Local, _ before: TimeInterval) -> LocalizedStringResource {
    let time = Duration.seconds(before).formatted(.units(allowed: [.minutes], width: .wide).locale(.site))
    return switch local.kind {
    case .total where !local.edge: "soon.dark \(time)"
    case .ring where !local.edge: "soon.ring \(time)"
    default: "soon.most \(time)"
    }
  }
  private static func alert(_ title: LocalizedStringResource) -> AlarmPresentation.Alert {
    if #available(iOS 26.1, *) { return .init(title: title) }
    return .init(title: title, stopButton: AlarmButton(text: "close", textColor: Look.ink, systemImageName: "xmark"))
  }

  /// The Sun stands almost where it will: whoever has it on the face then sees the eclipse.
  private static func rehearse(_ spot: Spot, _ local: Local, again: Bool) async {
    let when = local.start.addingTimeInterval(-86400)
    // In time to go there.
    let told = when.addingTimeInterval(-2 * 3600)
    guard told > Clock.now else { return }
    let center = UNUserNotificationCenter.current()
    if !again, await center.pendingNotificationRequests().contains(where: { $0.identifier == spot.date }) { return }
    // Quietly, so nobody is asked twice.
    guard (try? await center.requestAuthorization(options: [.alert, .provisional])) == true else { return }
    let time = when.formatted(Date.FormatStyle(date: .omitted, time: .shortened, locale: .site, timeZone: spot.clocks))
    let note = UNMutableNotificationContent()
    note.title = spot.name
    note.body = String(localized: "before \(time)")
    var utc = Calendar(identifier: .gregorian)
    utc.timeZone = .gmt
    var parts = utc.dateComponents([.year, .month, .day, .hour, .minute], from: told.addingTimeInterval(-Clock.ahead))
    parts.timeZone = .gmt
    try? await center.add(
      UNNotificationRequest(
        identifier: spot.date, content: note,
        trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)))
  }

  /// Always the same for the same bell, so nothing has to remember it.
  private static func id(_ spot: Spot, _ before: TimeInterval) -> UUID {
    var bytes = Array(Insecure.MD5.hash(data: Data("\(spot.date) \(Int(before))".utf8)))
    bytes[6] = bytes[6] & 0x0F | 0x30
    bytes[8] = bytes[8] & 0x3F | 0x80
    return bytes.withUnsafeBytes { UUID(uuid: $0.loadUnaligned(as: uuid_t.self)) }
  }
}
