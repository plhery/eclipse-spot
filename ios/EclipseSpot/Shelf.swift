import Foundation
import UniformTypeIdentifiers
import WebKit

/// Hands the pages their files: the site's own out of the app, the land and the search from the server.
/// Whatever was looked at once opens again without a signal.
final class Shelf: NSObject, WKURLSchemeHandler {
  static let scheme = "eclipse-spot"
  static let home = URL(string: "\(scheme)://app/")!
  static let server = URL(string: "https://eclipsespot.com/")!
  private static let site = Bundle.main.bundleURL.appending(path: "site", directoryHint: .isDirectory)

  private var running: [ObjectIdentifier: Task<Void, Never>] = [:]
  private let land = Land()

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
    let isLand = path.hasPrefix("around/") || path.hasPrefix("hills/")
    if isLand, let (had, old) = await land.had(path) {
      // Houses and trees get corrected now and then: the new ones are there the next time.
      if old { Task { try? await ask(url, path) } }
      return (Self.response(url, 200, path, had), had)
    }
    if isLand || path == "find" { return try await ask(url, path) }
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
  /// From the server, and kept if it is land.
  @discardableResult private func ask(_ url: URL, _ path: String) async throws -> (HTTPURLResponse, Data) {
    #if DEBUG
      // To try it far from any signal: launch with -nosignal YES
      if UserDefaults.standard.bool(forKey: "nosignal") { throw URLError(.notConnectedToInternet) }
    #endif
    var there = URLComponents(url: url, resolvingAgainstBaseURL: false)!
    (there.scheme, there.host) = (Self.server.scheme, Self.server.host())
    let (data, response) = try await URLSession.shared.data(from: there.url!)
    let answer = response as? HTTPURLResponse
    let status = answer?.statusCode ?? 502
    // Half made, as a source did not answer: good enough to show, not to keep.
    let half = answer?.value(forHTTPHeaderField: "Cache-Control")?.contains("no-store") ?? false
    if path != "find", status == 200, !half { await land.keep(path, data) }
    return (Self.response(url, status, path, data, type: response.mimeType), data)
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
    Task { await self.tidy() }
  }
  private func file(_ path: String) -> URL { folder.appending(path: path.replacing("/", with: "_")) }

  /// What was kept, and whether that was more than a month ago.
  func had(_ path: String) -> (Data, old: Bool)? {
    let file = file(path)
    guard let data = try? Data(contentsOf: file) else { return nil }
    let kept = (try? file.resourceValues(forKeys: [.creationDateKey]))?.creationDate ?? .distantPast
    // Looked at again: it goes last.
    try? FileManager.default.setAttributes([.modificationDate: Date.now], ofItemAtPath: file.path)
    return (data, kept < .now.addingTimeInterval(-30 * 86400))
  }
  func keep(_ path: String, _ data: Data) {
    let file = file(path)
    try? data.write(to: file, options: .atomic)
    try? FileManager.default.setAttributes([.creationDate: Date.now], ofItemAtPath: file.path)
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
