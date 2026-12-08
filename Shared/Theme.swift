import SwiftUI
import UIKit

/// Sprig's palette: a rowan sprig — leaf green, rowan-berry red, honey, bark — on warm paper.
/// Every color adapts to dark mode (deep forest instead of paper).
enum Theme {
    // Sides: left is the leaf, right is the berry.
    static let left = dynamic(light: 0x5B8A4C, dark: 0x6E9F5B)    // leaf
    static let right = dynamic(light: 0xC2453B, dark: 0xD65E4D)   // rowan berry
    static let pee = dynamic(light: 0xD99B2B, dark: 0xE9B655)     // honey
    static let poop = dynamic(light: 0x8B6142, dark: 0xB48862)    // bark
    static let feed = dynamic(light: 0x9A4E6E, dark: 0xC77A99)    // plum blossom

    // Surfaces and ink
    static let paper = dynamic(light: 0xF4F0E4, dark: 0x131711)   // page background
    static let card = dynamic(light: 0xFFFDF7, dark: 0x1F251C)    // raised cards
    static let ink = dynamic(light: 0x26331F, dark: 0xEDEBE0)     // headings
    static let stem = dynamic(light: 0x6E7F4F, dark: 0x9AAB78)    // muted green for small accents

    static func color(_ side: Side) -> Color { side == .left ? left : right }

    /// Serif display type for titles and big numbers (New York).
    static func display(_ style: Font.TextStyle, _ weight: Font.Weight = .semibold) -> Font {
        .system(style, design: .serif, weight: weight)
    }
    static func display(size: CGFloat, _ weight: Font.Weight = .semibold) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}

private extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255,
                  green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// A small rowan sprig — a curved stem, alternating leaves and a cluster of berries.
/// Drawn with Canvas so it works in the app and in widgets.
struct SprigMark: View {
    var leaf: Color = Theme.left
    var berry: Color = Theme.right

    var body: some View {
        Canvas { ctx, size in
            let s = min(size.width, size.height)
            let ox = (size.width - s) / 2, oy = (size.height - s) / 2
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }

            // Stem: from bottom-left, curving up to the berries at top-right.
            var stem = Path()
            stem.move(to: p(0.22, 0.94))
            stem.addCurve(to: p(0.66, 0.24), control1: p(0.30, 0.62), control2: p(0.48, 0.36))
            ctx.stroke(stem, with: .color(leaf), style: StrokeStyle(lineWidth: max(1, s * 0.045), lineCap: .round))

            // Leaves along the stem, alternating sides.
            let leaves: [(CGPoint, Double)] = [
                (p(0.27, 0.74), -2.35), (p(0.37, 0.58), 0.35),
                (p(0.42, 0.50), -2.20), (p(0.53, 0.37), 0.20),
            ]
            for (at, angle) in leaves {
                var leafPath = Path()
                let len = s * 0.25, wid = s * 0.10
                leafPath.move(to: .zero)
                leafPath.addQuadCurve(to: CGPoint(x: len, y: 0), control: CGPoint(x: len * 0.5, y: -wid))
                leafPath.addQuadCurve(to: .zero, control: CGPoint(x: len * 0.5, y: wid))
                let t = CGAffineTransform(translationX: at.x, y: at.y).rotated(by: angle)
                ctx.fill(leafPath.applying(t), with: .color(leaf))
            }

            // Berry cluster.
            let r = s * 0.075
            for c in [p(0.70, 0.17), p(0.82, 0.22), p(0.74, 0.30), p(0.62, 0.13)] {
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: r * 2, height: r * 2)), with: .color(berry))
                // A tiny highlight so the berries read as round.
                let h = r * 0.35
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r * 0.45, y: c.y - r * 0.55, width: h, height: h)),
                         with: .color(.white.opacity(0.45)))
            }
        }
        .accessibilityHidden(true)
    }
}

enum Fmt {
    /// "45m", "1h 5m", "2h"
    static func duration(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded()))
        let h = total / 3600, m = (total % 3600) / 60
        if h > 0 { return m > 0 ? "\(h)h \(m)m" : "\(h)h" }
        if m > 0 { return "\(m)m" }
        return total > 0 ? "\(total)s" : "0m"
    }

    /// "4:05", "1:02:09"
    static func clock(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        return h > 0
            ? String(format: "%d:%02d:%02d", h, m, s)
            : String(format: "%d:%02d", m, s)
    }

    /// "just now", "25m ago", "1h 20m ago"
    static func ago(_ date: Date?, now: Date = .now) -> String {
        guard let date else { return "—" }
        let s = now.timeIntervalSince(date)
        if s < 60 { return "just now" }
        let total = Int(s) / 60
        let h = total / 60, m = total % 60
        if h == 0 { return "\(m)m ago" }
        return m == 0 ? "\(h)h ago" : "\(h)h \(m)m ago"
    }

    static func axisMinutes(_ minutes: Double) -> String {
        let m = Int(minutes.rounded())
        if m >= 60 { return m % 60 == 0 ? "\(m / 60)h" : "\(m / 60)h\(m % 60)" }
        return "\(m)m"
    }

    static func number(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)))
    }
}
