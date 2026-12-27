import SwiftUI
import WebKit

/// The map and the view from a spot: the site's own pages, from inside the app.
struct SiteView: UIViewRepresentable {
  let mine: Mine
  /// How large the pages are laid out and shown. `pageZoom` makes them larger than the screen.
  let room: String

  func makeCoordinator() -> Pages { Pages(mine) }
  func makeUIView(context: Context) -> WKWebView { context.coordinator.view }
  func updateUIView(_ view: WKWebView, context: Context) {
    context.coordinator.room = room
    context.coordinator.say(mine.all)
    if let page = mine.wanted { context.coordinator.go(page) }
  }
}

/// Speaks with the pages: src/shell.ts is the other end.
final class Pages: NSObject, WKScriptMessageHandlerWithReply, WKUIDelegate, WKNavigationDelegate {
  let view: WKWebView
  private let mine: Mine
  private var said: [String: Spot] = [:]
  var room = "" {
    didSet { if room != oldValue { fit() } }
  }

  /// What a page may not do by itself here: ask where the phone is, and hand something on.
  private static let helpers = """
    const app = webkit.messageHandlers.app;
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (yes, no) => app.postMessage({ do: 'where' }).then((coords) => yes({ coords }), no) },
    });
    navigator.share = (what) => app.postMessage({ do: 'share', ...what });
    """

  init(_ mine: Mine) {
    self.mine = mine
    let setup = WKWebViewConfiguration()
    setup.setURLSchemeHandler(Shelf(), forURLScheme: Shelf.scheme)
    setup.allowsInlineMediaPlayback = true
    setup.mediaTypesRequiringUserActionForPlayback = []
    for script in [Self.helpers, Self.tell(mine.all)] {
      setup.userContentController.addUserScript(
        WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    view = WKWebView(frame: .zero, configuration: setup)
    super.init()
    said = mine.all
    setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "app")
    view.uiDelegate = self
    view.navigationDelegate = self
    view.isOpaque = false
    view.backgroundColor = UIColor(named: "Sky")
    view.scrollView.backgroundColor = view.backgroundColor
    view.scrollView.contentInsetAdjustmentBehavior = .never
    view.scrollView.isScrollEnabled = false
    view.allowsLinkPreview = false
    #if DEBUG
      view.isInspectable = true
    #endif
    open()
  }

  /// The page in the language the app speaks: another one can be chosen in the phone's settings.
  private func open(_ page: String = "") {
    let tag = Bundle.main.preferredLocalizations.first ?? "en"
    let folder = tag == "pt-BR" ? "pt-br/" : tag.hasPrefix("en") ? "" : "\(tag.prefix(2))/"
    view.load(URLRequest(url: URL(string: "\(folder)?lang=\(tag.prefix(2))\(page)", relativeTo: Shelf.home)!))
  }
  /// To a spot, as if somebody had followed a link to it.
  func go(_ page: String) {
    mine.wanted = nil
    run("location.hash = page", ["page": page])
  }

  private static func tell(_ all: [String: Spot]) -> String {
    let spots = all.mapValues { ["lat": $0.lat, "lon": $0.lon] }
    let json = (try? JSONEncoder().encode(spots)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
    return "window.mine = \(json); dispatchEvent(new Event('mine'));"
  }
  func say(_ all: [String: Spot]) {
    guard all != said else { return }
    said = all
    run(Self.tell(all))
  }
  private func fit() {
    run("document.querySelector('meta[name=viewport]').content = room + ', viewport-fit=cover'", ["room": room])
  }
  private func run(_ script: String, _ words: [String: Any] = [:]) {
    Task { _ = try? await view.callAsyncJavaScript(script, arguments: words, contentWorld: .page) }
  }

  // MARK: What the pages ask for

  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) async -> (Any?, String?) {
    guard let what = message.body as? [String: Any], let wish = what["do"] as? String else { return (nil, "What?") }
    switch wish {
    case "mine":
      guard let json = try? JSONSerialization.data(withJSONObject: what),
        let spot = try? JSONDecoder().decode(Spot.self, from: json)
      else { return (nil, "No spot") }
      mine.choose(spot)
    case "open":
      mine.shown = (what["date"] as? String).flatMap { mine.all[$0] }
    case "where":
      guard let here = await Whereabouts.now() else { return (nil, "No place") }
      let (at, accuracy) = (here.coordinate, here.horizontalAccuracy)
      return (["latitude": at.latitude, "longitude": at.longitude, "accuracy": accuracy], nil)
    case "share":
      let url: Any? = (what["url"] as? String).flatMap(URL.init)
      share([what["text"], url].compactMap(\.self))
    default:
      return (nil, "What?")
    }
    return (nil, nil)
  }
  private func share(_ what: [Any]) {
    let sheet = UIActivityViewController(activityItems: what, applicationActivities: nil)
    sheet.popoverPresentationController?.sourceView = view
    sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.maxX - 50, y: 80, width: 1, height: 1)
    view.window?.rootViewController?.present(sheet, animated: true)
  }

  // MARK: Links out of the pages

  /// Our own page about sources opens in the app, everything else where it belongs.
  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
    for action: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    if let url = action.request.url { out(url) }
    return nil
  }
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    guard let url = action.request.url, action.targetFrame?.isMainFrame == true, url.scheme != Shelf.scheme else {
      return .allow
    }
    out(url)
    return .cancel
  }
  private func out(_ url: URL) {
    guard url.scheme == Shelf.scheme else { return UIApplication.shared.open(url) }
    let about = UIViewController()
    let setup = WKWebViewConfiguration()
    setup.setURLSchemeHandler(Shelf(), forURLScheme: Shelf.scheme)
    let page = WKWebView(frame: .zero, configuration: setup)
    page.uiDelegate = self
    page.navigationDelegate = self
    page.load(URLRequest(url: url))
    about.view = page
    view.window?.rootViewController?.present(about, animated: true)
  }

  /// A page that starts again knows only the spots there were when the app started.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    guard webView === view else { return }
    said = mine.all
    run(Self.tell(mine.all))
    fit()
  }
  /// The phone needed the memory: the page starts again where it was.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}
