import AVFoundation
import AudioToolbox
import EclipseTimes
import SwiftUI

/// What time it is.
enum Clock {
  #if DEBUG
    /// To try the day before it comes: launch with -now 2027-08-02T08:44:00Z
    static let ahead: TimeInterval = {
      let then = UserDefaults.standard.string(forKey: "now").flatMap { try? Date($0, strategy: .iso8601) }
      return then?.timeIntervalSinceNow ?? 0
    }()
  #else
    static let ahead: TimeInterval = 0
  #endif
  static var now: Date { .now.addingTimeInterval(ahead) }
}

/// What the eclipse does where the phone really is. The glasses go by that and not by the spot chosen:
/// a few kilometres on, the dark starts at another second, or never.
@Observable final class Today {
  /// Nothing as long as the phone cannot tell where it is: then the glasses stay on.
  private(set) var local: Local?

  /// The half hour before the first bite, until the last.
  static func during(_ local: Local, _ now: Date) -> Bool {
    now > local.first.addingTimeInterval(-1800) && now < local.last
  }
  /// Says it aloud when they may come off, and when they have to be on again.
  func go(_ eclipse: Eclipse, _ spot: Local) async {
    local = nil
    await sleep(until: spot.first.addingTimeInterval(-1800))
    while !Task.isCancelled, Clock.now < spot.last {
      // A guess is not good enough for taking them off.
      guard let here = await Whereabouts.now(), here.horizontalAccuracy < 300 else {
        try? await Task.sleep(for: .seconds(10))
        continue
      }
      let own = eclipse.local(Place(lat: here.coordinate.latitude, lon: here.coordinate.longitude))
      guard let off = Glasses.off(own), Clock.now < off.end else { return }
      let soon = off.start.addingTimeInterval(-300)
      if Clock.now >= soon {
        local = own
        return await tell(off)
      }
      // People still move: once more when it is about to begin.
      await sleep(until: soon)
    }
  }
  private func tell(_ off: DateInterval) async {
    UIApplication.shared.isIdleTimerDisabled = true
    defer { UIApplication.shared.isIdleTimerDisabled = false }
    let early = Clock.now < off.start
    await sleep(until: off.start)
    // A phone that slept in a pocket wakes up later than it was told.
    if early, !Task.isCancelled, Clock.now < off.end.addingTimeInterval(-5) { say("off!") }
    await sleep(until: off.end)
    if !Task.isCancelled, Clock.now < off.end.addingTimeInterval(60) { say("on!") }
  }

  private func sleep(until then: Date) async {
    let left = then.timeIntervalSince(Clock.now)
    if left > 0 { try? await Task.sleep(for: .seconds(left), tolerance: .zero) }
  }

  @ObservationIgnored private lazy var voice = AVSpeechSynthesizer()
  /// On a silent phone too: nobody looks at a screen then.
  private func say(_ words: String.LocalizationValue) {
    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    try? AVAudioSession.sharedInstance().setCategory(.playback, options: .duckOthers)
    let said = AVSpeechUtterance(string: String(localized: words))
    said.voice = AVSpeechSynthesisVoice(language: Bundle.main.preferredLocalizations.first ?? "en")
    voice.speak(said)
  }
}

extension View {
  /// Black all over for as long as the glasses are off, for whoever stands beside it.
  func dark(_ today: Today) -> some View {
    overlay {
      if let here = today.local, let off = Glasses.off(here) {
        TimelineView(.periodic(from: .now, by: 0.25)) { _ in
          if Glasses.at(Clock.now, here) == .off { Dark(until: off.end) }
        }
      }
    }
  }
}
private struct Dark: View {
  let until: Date
  var body: some View {
    VStack(spacing: 6) {
      Text("off!").font(.site(46, .largeTitle).weight(.bold))
      Text(timerInterval: Date.now...max(.now, until.addingTimeInterval(-Clock.ahead)))
        .font(.site(80, .largeTitle).weight(.bold).monospacedDigit())
        .foregroundStyle(Look.sun)
    }
    .multilineTextAlignment(.center)
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .padding(22)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .foregroundStyle(Look.paper)
    .background(Color(hex: 0x120D2B))
  }
}
