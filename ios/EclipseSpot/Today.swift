import AVFoundation
import AudioToolbox
import EclipseTimes
import SwiftUI

/// What time it is.
enum Clock {
  /// What our server's clock said, and when. Some set their phone five minutes fast, not to miss a train.
  private static var told: (time: Date, at: ContinuousClock.Instant)?
  /// When the phone's own was last found to be right.
  private static var agreed: Agreed? {
    get {
      guard let kept = UserDefaults.standard.array(forKey: "agreed") as? [Double], kept.count == 2 else { return nil }
      return Agreed(time: Date(timeIntervalSince1970: kept[0]), running: kept[1])
    }
    set {
      UserDefaults.standard.set(newValue.map { [$0.time.timeIntervalSince1970, $0.running] }, forKey: "agreed")
    }
  }
  /// Seconds since the phone was started. Nobody sets them, and they go on while it sleeps.
  private static var running: Double { Double(clock_gettime_nsec_np(CLOCK_MONOTONIC_RAW)) / 1e9 }
  /// Whether it is that time: our server said so, now or in the last days. If not, nobody hears that the glasses may
  /// come off.
  static var sure: Bool { told != nil || agreed?.holds(.now, running: running) ?? false }

  #if DEBUG
    /// To try the day before it comes: launch with -now 2027-08-02T08:44:00Z
    private static let shift: TimeInterval = {
      let then = UserDefaults.standard.string(forKey: "now").flatMap { try? Date($0, strategy: .iso8601) }
      return then?.timeIntervalSinceNow ?? 0
    }()
    /// With -fast 40 the phone's clock is 40 seconds fast for the first minute.
    private static let minute = Date.now.addingTimeInterval(60)
    private static var phone: Date {
      .now.addingTimeInterval(Date.now < minute ? UserDefaults.standard.double(forKey: "fast") : 0)
    }
  #else
    private static let shift: TimeInterval = 0
    private static var phone: Date { .now }
  #endif

  /// When it was last sure of the phone's own clock.
  private static var last: (time: Date, at: ContinuousClock.Instant)?
  /// Somebody may set the phone's clock at any moment, also in the dark: then it counts on from what it knew.
  static var now: Date {
    if told == nil, sure { last = (phone, .now) }
    let time = (told ?? last).map { $0.time.addingTimeInterval((ContinuousClock.now - $0.at) / .seconds(1)) } ?? phone
    return time.addingTimeInterval(shift)
  }
  /// How far that is from the clock that counts down on the screen.
  static var ahead: TimeInterval { now.timeIntervalSinceNow }

  /// Asks our server. False without a line.
  @discardableResult static func ask() async -> Bool {
    // The first answer often takes too long to tell the time by. Then there is a line, and the next one is quicker.
    for _ in 0..<3 {
      if let right = await answer() { return right }
    }
    return false
  }
  /// Nothing if it came too late.
  private static func answer() async -> Bool? {
    #if DEBUG
      // A phone that has never been told the time stays silent: start it once without this first.
      if UserDefaults.standard.bool(forKey: "nosignal") { return false }
    #endif
    var ask = URLRequest(url: Shelf.server.appending(path: "robots.txt"))
    (ask.httpMethod, ask.cachePolicy, ask.timeoutInterval) = ("HEAD", .reloadIgnoringLocalAndRemoteCacheData, 10)
    let from = ContinuousClock.now
    guard let (_, answer) = try? await URLSession.shared.data(for: ask),
      let said = (answer as? HTTPURLResponse)?.value(forHTTPHeaderField: "Date"),
      let second = try? Date(said, strategy: .http)
    else { return false }
    let took = ContinuousClock.now - from
    if took > .seconds(2) { return nil }
    // It counts whole seconds. A phone that is as right as that is better.
    let (time, at) = (second.addingTimeInterval(0.5), from + took / 2)
    let right = abs(time.timeIntervalSince(phone) + took / .seconds(2)) < 2
    told = right ? nil : (time, at)
    agreed = right ? Agreed(time: .now, running: running) : nil
    return true
  }
}

/// Who needs the screen to stay on.
enum Awake {
  static var by: Set<String> = [] { didSet { UIApplication.shared.isIdleTimerDisabled = !by.isEmpty } }
}

/// Says when the glasses come off and when they have to be on again, by where the phone really is.
@Observable final class Today {
  /// From when to when they are off, while they are.
  private(set) var off: DateInterval?
  /// It will say so, as long as the app stays open.
  private(set) var ready = false
  /// It would, with the sound turned up.
  private(set) var mute = false

  /// The half hour before the first bite, until the last or until the Sun has set.
  static func during(_ local: Local, _ now: Date) -> Bool {
    now > local.from.addingTimeInterval(-1800) && now < local.until
  }
  func go(_ eclipse: Eclipse, _ spot: Local) async {
    while Clock.now < spot.from.addingTimeInterval(-1800) {
      guard await nap(5) else { return }
    }
    // By a clock that is an hour fast it would be over already.
    if !Clock.sure { await Clock.ask() }
    // So that it can ring when they have to be on again, whatever is open by then. Nobody is asked in the dark, nor two
    // things at once.
    var guide = Guide(spot)
    defer { Awake.by.remove("today") }
    let late = spot.start.addingTimeInterval(-120)
    if Glasses.off(spot) != nil, Clock.now < late {
      var answered = false
      Task {
        await Bell.ask()
        answered = true
      }
      while !answered, Clock.now < late {
        stayAwake(guide)
        guard await nap(0.25) else { return }
      }
    }
    let (steps, begun) = (Steps(), ContinuousClock.now)
    // Before it is asked how loud it is.
    voice.listens = true
    let clock = Task {
      var answered: ContinuousClock.Instant?
      while !Task.isCancelled {
        // An answer is good for ten minutes, unless somebody sets the phone's clock.
        let old = answered.map { ContinuousClock.now - $0 > .seconds(600) } ?? true
        if !Clock.sure || old, await Clock.ask() { answered = .now }
        voice.listens = true
        await nap(30)
      }
    }
    defer {
      // Whatever ends this, nobody is left without a word.
      if guide.off != nil { back(at: Clock.now) }
      clock.cancel()
      steps.on = false
      voice.listens = false
      (off, ready, mute) = (nil, false, false)
    }
    repeat {
      let now = Clock.now
      steps.on = guide.looks(now)
      if Clock.sure, let here = steps.next() {
        // As old as it is: the app may have slept since.
        guide.saw(
          eclipse.local(Place(lat: here.coordinate.latitude, lon: here.coordinate.longitude)),
          now.addingTimeInterval(min(0, here.timestamp.timeIntervalSinceNow)))
      }
      let loud = voice.isLoud
      let word = guide.tick(now, loud: loud)
      if off != guide.off { off = guide.off }
      if let off { ring(at: off.end) }
      let can = Clock.sure && guide.ready(now)
      if ready != (can && loud) { ready.toggle() }
      if mute != (can && !loud) { mute.toggle() }
      stayAwake(guide)
      switch word {
      case .off: voice.say("off!")
      case .on: back(at: now)
      case nil: break
      }
      // Opened late, and perhaps further along the path: only once one knows where, or cannot find out. By a clock that
      // is hours fast it is over before it has begun.
      if guide.done(now), Clock.sure, guide.placed || ContinuousClock.now - begun > .seconds(600) { return }
    } while await nap(0.25)
  }
  private func stayAwake(_ guide: Guide) {
    if guide.awake(Clock.now) != Awake.by.contains("today") { Awake.by.formSymmetricDifference(["today"]) }
  }
  @discardableResult private func nap(_ seconds: Double) async -> Bool {
    try? await Task.sleep(for: .seconds(seconds), tolerance: .milliseconds(50))
    return !Task.isCancelled
  }

  /// They have to be on again.
  private func back(at now: Date) {
    ring(at: now)
    voice.say("on!") {
      // Behind another app nobody has heard it, nor with the sound turned down, or in somebody's headphones.
      guard UIApplication.shared.applicationState != .background, self.voice.isLoud,
        AVAudioSession.sharedInstance().currentRoute.outputs.contains(where: { $0.portType == .builtInSpeaker })
      else { return }
      Bell.back(nil)
      self.rung = nil
    }
  }
  /// For when the phone was last told to ring, by its own clock, should nobody have heard it.
  @ObservationIgnored private var rung: Date?
  private func ring(at end: Date) {
    let then = end.addingTimeInterval(-Clock.ahead)
    // A step to the side moves it by a few milliseconds. The clock may be set right in the dark.
    if let rung, abs(rung.timeIntervalSince(then)) < 1 { return }
    // Somebody may answer that question only now.
    guard Bell.allowed else { return }
    rung = then
    Bell.back(end)
  }
  @ObservationIgnored private lazy var voice = Voice()
  /// To hear whether it is loud enough: the one of the two that never does any harm.
  func hear() { voice.say("on!") }
}

/// Says it aloud, on a silent phone too: nobody looks at a screen then.
@MainActor private final class Voice: NSObject, AVSpeechSynthesizerDelegate {
  private let speaker = AVSpeechSynthesizer()
  private let sound = AVAudioSession.sharedInstance()
  private var heard: (() -> Void)?

  /// Whether anybody would hear it.
  var isLoud: Bool { sound.outputVolume > 0.2 }
  /// Only an app that may play something is told how loud the phone is. Whatever else plays goes on.
  var listens = false {
    didSet {
      if speaker.isSpeaking { return }
      if listens { try? sound.setCategory(.playback, options: .mixWithOthers) }
      try? sound.setActive(listens, options: listens ? [] : .notifyOthersOnDeactivation)
    }
  }

  override init() {
    super.init()
    speaker.delegate = self
  }
  /// - Parameter heard: once it has been said.
  func say(_ words: String.LocalizationValue, heard: (() -> Void)? = nil) {
    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    try? sound.setCategory(.playback, options: .duckOthers)
    // What it was still saying no longer counts.
    speaker.stopSpeaking(at: .immediate)
    self.heard = heard
    let said = AVSpeechUtterance(string: String(localized: words))
    said.voice = AVSpeechSynthesisVoice(language: Bundle.main.preferredLocalizations.first ?? "en")
    speaker.speak(said)
  }
  nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didFinish _: AVSpeechUtterance) {
    Task { @MainActor in
      heard?()
      // The music comes back.
      try? sound.setActive(false, options: .notifyOthersOnDeactivation)
      if listens { listens = true }
    }
  }
}

extension View {
  /// Black all over for as long as the glasses are off, for whoever stands beside it.
  func dark(_ today: Today) -> some View {
    overlay {
      if let off = today.off { Dark(until: off.end) }
    }
  }
}
private struct Dark: View {
  let until: Date
  @Environment(\.scenePhase) private var phase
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
    // The phone keeps a picture of it for when one goes from app to app, also after the light is back.
    .opacity(phase == .background ? 0 : 1)
    .background(Color(hex: 0x120D2B))
  }
}
