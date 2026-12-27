import Foundation
import UniformTypeIdentifiers
import WebKit

/// Hands the pages their files: the site's own out of the app, the land and the search from the server.
/// Whatever was looked at once opens again without a signal.
final class Shelf: NSObject, WKURLSchemeHandler {
  static let scheme = "eclipse-spot"
  static let home = URL(string: "\(scheme)://app/")!
  #if DEBUG
    // To try it with a server of one's own: launch with -server http://localhost:4180/
    static let server = URL(string: UserDefaults.standard.string(forKey: "server") ?? "https://eclipsespot.com/")!
  #else
    static let server = URL(string: "https://eclipsespot.com/")!
  #endif
  private static let site = Bundle.main.bundleURL.appending(path: "site", directoryHint: .isDirectory)

  private var running: [ObjectIdentifier: Task<Void, Never>] = [:]
  private static let land = Land()
  private var land: Land { Self.land }

  override init() {
    super.init()
    // The number of the squares is asked for now, before the first spot wants to know.
    _ = Self.land
  }

  func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
    let id = ObjectIdentifier(task)
    running[id] = Task {
      let answer: Result<(HTTPURLResponse, Data), any Error>
      do { answer = .success(try await self.answer(task.request)) } catch { answer = .failure(error) }
      // The page went elsewhere: it takes no answer any more.
      guard running.removeValue(forKey: id) != nil else { return }
      switch answer {
      case .success(let (response, data)):
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
      case .failure(let error):
        task.didFailWithError(error)
      }
    }
  }
  func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {
    running.removeValue(forKey: ObjectIdentifier(task))?.cancel()
  }

  private func answer(_ request: URLRequest) async throws -> (HTTPURLResponse, Data) {
    let url = request.url!
    let path = String(url.path(percentEncoded: false).drop { $0 == "/" })
    if path.hasPrefix("around/") || path.hasPrefix("hills/") { return try await self.land(url, path) }
    if path == "find" { return try await ask(url, path) }
    let file = Self.site.appending(path: path.isEmpty || path.hasSuffix("/") ? path + "index.html" : path)
    guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
      return (Self.response(url, 404, path, Data()), Data())
    }
    // A film is asked for in pieces.
    if let piece = request.value(forHTTPHeaderField: "Range").flatMap({ Self.piece($0, of: data.count) }) {
      let part = data.subdata(in: piece)
      let range = "bytes \(piece.lowerBound)-\(piece.upperBound - 1)/\(data.count)"
      return (Self.response(url, 206, file.path, part, more: ["Content-Range": range]), part)
    }
    return (Self.response(url, 200, file.path, data), data)
  }
  /// What was kept, unless houses and trees were corrected since: then the squares have a higher number.
  private func land(_ url: URL, _ path: String) async throws -> (HTTPURLResponse, Data) {
    guard let kept = await land.had(path) else { return try await today(url, path)! }
    await Self.wait(for: Task { try await today(url, path, after: kept.number) }, atMost: .seconds(4))
    // Half made or with an excuse in its place it was not kept: then the one from before is better.
    let best = await land.had(path) ?? kept
    return (Self.response(url, 200, path, best.data), best.data)
  }
  /// As the server has it now; nothing if what was kept is no older.
  private func today(_ url: URL, _ path: String, after kept: Int = -1) async throws -> (HTTPURLResponse, Data)? {
    guard path.hasPrefix("around/") else { return kept < 0 ? try await ask(url, path) : nil }
    let number = await land.number(own: url.query().flatMap { Int($0) } ?? 0)
    return kept < number ? try await ask(url.appending(number: number), path, number) : nil
  }
  /// What comes later is still kept, for the next time.
  private static func wait<T>(for task: Task<T, any Error>, atMost limit: Duration) async {
    let (over, end) = AsyncStream.makeStream(of: Void.self)
    Task {
      _ = await task.result
      end.finish()
    }
    Task {
      try? await Task.sleep(for: limit)
      end.finish()
    }
    for await _ in over {}
  }
  /// From the server, and kept if it is land.
  private func ask(_ url: URL, _ path: String, _ number: Int = 0) async throws -> (HTTPURLResponse, Data) {
    let (data, answer) = try await Self.fetch(url)
    // Half made, as a source did not answer: good enough to show, not to keep.
    let half = answer.value(forHTTPHeaderField: "Cache-Control")?.contains("no-store") ?? false
    let isLand = answer.mimeType?.hasPrefix("image/") ?? false
    if isLand, answer.statusCode == 200, !half { await land.keep(path, data, number) }
    return (Self.response(url, answer.statusCode, path, data, type: answer.mimeType), data)
  }
  /// The same address on the server.
  static func fetch(_ url: URL, patience: TimeInterval = 60) async throws -> (Data, HTTPURLResponse) {
    #if DEBUG
      // To try it far from any signal: launch with -nosignal YES
      if UserDefaults.standard.bool(forKey: "nosignal") { throw URLError(.notConnectedToInternet) }
    #endif
    var there = URLComponents(url: url, resolvingAgainstBaseURL: false)!
    (there.scheme, there.host, there.port) = (server.scheme, server.host(), server.port)
    let (data, response) = try await URLSession.shared.data(
      for: URLRequest(url: there.url!, timeoutInterval: patience))
    guard let answer = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
    return (data, answer)
  }

  /// "bytes=0-1" or "bytes=5-", as whole numbers of a file that long.
  static func piece(_ range: String, of size: Int) -> Range<Int>? {
    guard let match = range.wholeMatch(of: /bytes=(\d+)-(\d*)/), let from = Int(match.1), from < size else {
      return nil
    }
    return from..<min(size, (Int(match.2) ?? size - 1) + 1)
  }

  private static func response(
    _ url: URL, _ status: Int, _ path: String, _ data: Data, type: String? = nil, more: [String: String] = [:]
  ) -> HTTPURLResponse {
    let known = UTType(filenameExtension: URL(filePath: path).pathExtension)?.preferredMIMEType
    let type = type ?? known ?? "application/octet-stream"
    var fields = ["Content-Length": "\(data.count)", "Accept-Ranges": "bytes", "Cache-Control": "no-cache"]
    fields["Content-Type"] = type.hasPrefix("text/") ? "\(type); charset=utf-8" : type
    fields.merge(more) { $1 }
    return HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: fields)!
  }
}

extension URL {
  fileprivate func appending(number: Int) -> URL {
    var parts = URLComponents(url: self, resolvingAgainstBaseURL: false)!
    parts.query = "\(number)"
    return parts.url!
  }
}

/// The squares of ground and the pieces of hill that came from the server.
actor Land {
  /// A spot takes about ten squares and twenty to forty pieces of hill.
  private static let most = 5000
  static let folder = URL.applicationSupportDirectory.appending(path: "land", directoryHint: .isDirectory)
  private let folder = Land.folder

  init() {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var folder = folder
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? folder.setResourceValues(values)
    Task {
      _ = await self.number(own: 0)
      await self.tidy()
    }
  }
  private func file(_ path: String) -> URL { folder.appending(path: path.replacing("/", with: "_")) }

  private var asking: Task<Int?, Never>?
  private var asked = Date.distantPast
  /// The number the squares have now. The pages came with the app and may be months behind; without a line, the
  /// highest one heard of.
  func number(own: Int) async -> Int {
    if asking == nil || asked < .now.addingTimeInterval(-600) {
      asked = .now
      asking = Task {
        let answer = try? await Shelf.fetch(Shelf.home.appending(path: "around/number"), patience: 4)
        return answer.flatMap { $1.statusCode == 200 ? Int(String(decoding: $0, as: UTF8.self)) : nil }
      }
    }
    let now = await asking!.value
    // Not again for each square, but soon.
    if now == nil { asked = min(asked, .now.addingTimeInterval(-570)) }
    if let now { UserDefaults.standard.set(now, forKey: "squares") }
    return now ?? max(own, UserDefaults.standard.integer(forKey: "squares"))
  }

  /// Each with its number in front, in two bytes.
  func had(_ path: String) -> (data: Data, number: Int)? {
    let file = file(path)
    guard let kept = try? Data(contentsOf: file), kept.count > 2 else { return nil }
    // Looked at again: it goes last.
    try? FileManager.default.setAttributes([.modificationDate: Date.now], ofItemAtPath: file.path)
    return (Data(kept.dropFirst(2)), Int(kept[0]) << 8 | Int(kept[1]))
  }
  func keep(_ path: String, _ data: Data, _ number: Int) {
    // Asked for long ago, and answered after a newer one.
    if let kept = had(path), kept.number > number { return }
    try? (Data([UInt8(number >> 8 & 255), UInt8(number & 255)]) + data).write(to: file(path), options: .atomic)
  }
  /// The oldest go first.
  private func tidy() {
    let all =
      (try? FileManager.default.contentsOfDirectory(
        at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
    guard all.count > Self.most else { return }
    let old = all.map {
      ($0, (try? $0.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast)
    }
    .sorted { $0.1 < $1.1 }
    .prefix(all.count - Self.most)
    for (file, _) in old { try? FileManager.default.removeItem(at: file) }
  }
}
