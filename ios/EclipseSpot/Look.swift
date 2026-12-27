import CoreText
import SwiftUI

/// The colours and letters of the site.
enum Look {
  static let ink = Color(hex: 0x221A3A)
  static let paper = Color(hex: 0xFFF9EE)
  static let sun = Color(hex: 0xFFB84D)
  static let soft = Color(hex: 0x6D628C)
  static let sand = Color(hex: 0xF3E8D2)

  static func learn() {
    let file = Bundle.main.url(forResource: "FamiljenGrotesk", withExtension: "ttf")!
    CTFontManagerRegisterFontsForURL(file as CFURL, .process, nil)
  }
}

extension Font {
  /// Grows with the letters of the phone. Arabic comes out in the phone's own.
  static func site(_ size: CGFloat, _ like: TextStyle = .body) -> Font {
    .custom("Familjen Grotesk", size: size, relativeTo: like)
  }
}

/// The one thing to do, and the others.
struct Pill: ButtonStyle {
  var main = false
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .font(.site(19).weight(.bold))
      .foregroundStyle(Look.ink)
      .frame(maxWidth: .infinity, minHeight: 54)
      .background(main ? Look.sun : Look.sand, in: .rect(cornerRadius: 18))
      .opacity(configuration.isPressed ? 0.7 : 1)
  }
}
