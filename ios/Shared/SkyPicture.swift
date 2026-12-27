import EclipseTimes
import SwiftUI

/// The Sun and the Moon as they stand at one moment, and the light they leave.
struct SkyPicture: View, Animatable {
  let eclipse: Eclipse
  let at: Place
  let local: Local
  /// Seconds from the middle.
  var second: Double
  /// Where the Sun stands in the picture, and its radius in parts of the shorter side.
  var middle = UnitPoint(x: 0.5, y: 0.46)
  var size = 0.16

  var animatableData: Double {
    get { second }
    set { second = newValue }
  }

  private static let crown = Image(
    uiImage: UIImage(contentsOfFile: Bundle.main.path(forResource: "crown", ofType: "png") ?? "") ?? UIImage())
  private static let black = Color(hex: 0x120D2B)
  private static let day = (top: Color(hex: 0x4FA9D6), low: Color(hex: 0xCFE9EA))
  private static let night = (top: Color(hex: 0x1D1747), middle: Color(hex: 0x49306F), low: Color(hex: 0xF0935A))

  var body: some View {
    let when = local.middle.addingTimeInterval(second)
    let sky = eclipse.sky(from: at, when)
    let total = local.kind == .total
    /// Seconds until the dark, or since.
    let gap = total ? max(local.start.timeIntervalSince(when), when.timeIntervalSince(local.end), 0) : .infinity
    let fall = pow(max(0, 1 - gap / 24), 2)
    let dim = min(max((sky.cover - 0.86) * 3, 0), total ? 0.42 : 0.2)
    let night = dim + (1 - dim) * fall
    Canvas { c, all in
      let r = min(all.width, all.height) * size
      let middle = CGPoint(x: all.width * middle.x, y: all.height * middle.y)
      func disc(_ x: Double, _ y: Double, _ r: Double) -> Path {
        Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
      }
      let sun = disc(middle.x, middle.y, r)
      let moon = disc(middle.x + sky.x * r, middle.y - sky.y * r, sky.moon * r)
      if fall < 1 {
        c.opacity = (1 - fall) * (1 - 0.7 * pow(sky.cover, 3))
        c.fill(
          disc(middle.x, middle.y, r * 2.6),
          with: .radialGradient(
            Gradient(colors: [Color(hex: 0xFFF3C8).opacity(0.67), Color(hex: 0xFFF3C8).opacity(0)]),
            center: middle, startRadius: r * 0.6, endRadius: r * 2.6))
        c.opacity = 1
        // What is left of it.
        c.drawLayer { left in
          left.clip(to: moon, options: .inverse)
          left.fill(sun, with: .color(Look.sun))
        }
      }
      let crown = max(0, 1 - gap / 9)
      if crown > 0 {
        c.opacity = crown
        c.draw(Self.crown, in: CGRect(x: middle.x - 5 * r, y: middle.y - 5 * r, width: 10 * r, height: 10 * r))
        c.fill(sun, with: .color(Self.black))
      }
    }
    .background {
      LinearGradient(
        stops: [
          .init(color: Self.day.top.mix(with: Self.night.top, by: night), location: 0),
          .init(
            color: Self.day.top.mix(with: Self.day.low, by: 0.5).mix(with: Self.night.middle, by: night), location: 0.6),
          .init(color: Self.day.low.mix(with: Self.night.low, by: night), location: 1),
        ], startPoint: .top, endPoint: .bottom)
    }
    .accessibilityHidden(true)
  }
}

extension Color {
  init(hex: Int) {
    self.init(red: Double(hex >> 16) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
  }
}
