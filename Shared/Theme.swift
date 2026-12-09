import SwiftUI
import UIKit

/// Sprig's design system: warm charcoal on white, hairlines instead of cards, glyphs instead of
/// emoji, and woodland colors that each stand for one thing and show up wherever that thing does.
enum Theme {
    // Woodland accents. Each has one job.
    static let moss = dynamic(light: 0x4E6B43, dark: 0x93B285)   // app accent, primary actions
    static let pine = dynamic(light: 0x2F6B5D, dark: 0x7DBDAB)   // left side
    static let amber = dynamic(light: 0xC07A2B, dark: 0xE2A45C)  // right side
    static let berry = dynamic(light: 0xA6402E, dark: 0xD9705B)  // something running right now
    static let rain = dynamic(light: 0x3F7BAA, dark: 0x82B2D8)   // pee
    static let bark = dynamic(light: 0x7A5A3E, dark: 0xA88363)   // poop
    static let heather = dynamic(light: 0x7A6596, dark: 0xB3A2D1) // bottle
    static let clay = dynamic(light: 0xA35D6A, dark: 0xD8939F)   // pumping

    // Neutrals: warm charcoal on white, the Claude docs page background.
    static let ink = dynamic(light: 0x2F2D29, dark: 0xECE9E1)
    static let stone = dynamic(light: 0xB2ADA3, dark: 0x6F6B63)  // second series in charts
    static let paper = dynamic(light: 0xFFFFFF, dark: 0x151515)   // the Claude docs page background
    static let sidebar = dynamic(light: 0xF3F3F2, dark: 0x1C1C1C)  // grey off-white behind the sidebar
    static let wash = dynamic(light: 0xF1EFE8, dark: 0x292826)   // quiet fill behind controls
    static let hairline = dynamic(light: 0xE3E0D7, dark: 0x3A3834)

    /// Soft corner for controls. Content sections stay flat.
    static let corner: CGFloat = 10

    // Semantic roles
    static let left = pine
    static let right = amber
    static let pee = rain
    static let poop = bark
    static let live = berry
    static let bottle = heather
    static let pump = clay

    /// Each log type's color. Health and care entries share the app accent.
    static func color(_ kind: EventKind) -> Color {
        switch kind {
        case .bottle: bottle
        case .pump: pump
        // Care and health stay in plain ink, so moss keeps meaning "do this".
        case .medicine, .temperature, .growth, .tummyTime, .bath: ink
        }
    }

    static func color(_ side: Side) -> Color { side == .left ? left : right }

    /// A soft fill in a woodland color, for controls and selected states.
    static func tint(_ color: Color, pressed: Bool = false) -> Color { color.opacity(pressed ? 0.24 : 0.13) }

    /// Headings: Allo, a touch heavier than body text.
    static func display(_ style: Font.TextStyle, _ weight: Font.Weight = .semibold) -> Font {
        .allo(style, weight)
    }

    /// Big numbers: Allo with tabular digits so timers don't jitter.
    static func figure(_ size: CGFloat, _ weight: Font.Weight = .medium) -> Font {
        .allo(size: size, weight).monospacedDigit()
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

// MARK: - Type

/// Allo (Josh Puckett, SIL OFL 1.1), bundled as one variable font with roundness 50.
/// Sizes track Dynamic Type; large sizes use Allo's Display cut, small ones its Text cut.
enum Allo {
    static func name(_ weight: Font.Weight, size: CGFloat) -> String {
        let cut: String = switch weight {
        case .ultraLight: "ExtraLight"
        case .thin: "Thin"
        case .light: "Light"
        case .medium: "Medium"
        case .semibold: "SemiBold"
        case .bold: "Bold"
        case .heavy: "ExtraBold"
        case .black: "Black"
        default: "Regular"
        }
        return "AlloVariable-" + (size >= 24 ? "Display" : "") + cut
    }

    static func size(_ style: Font.TextStyle) -> CGFloat {
        switch style {
        case .largeTitle: 34
        case .title: 28
        case .title2: 22
        case .title3: 20
        case .headline, .body: 17
        case .callout: 16
        case .subheadline: 15
        case .footnote: 13
        case .caption: 12
        case .caption2: 11
        default: 17
        }
    }

    static func uiFont(_ style: UIFont.TextStyle, size: CGFloat, _ weight: Font.Weight) -> UIFont {
        let font = UIFont(name: name(weight, size: size), size: size) ?? .systemFont(ofSize: size)
        return UIFontMetrics(forTextStyle: style).scaledFont(for: font)
    }
}

extension Font {
    /// Allo at a Dynamic Type style. Headline defaults to semibold, like the system's.
    static func allo(_ style: Font.TextStyle, _ weight: Font.Weight? = nil) -> Font {
        let size = Allo.size(style)
        let weight = weight ?? (style == .headline ? .semibold : .regular)
        return .custom(Allo.name(weight, size: size), size: size, relativeTo: style)
    }

    /// Allo at a fixed point size that still scales with Dynamic Type relative to `style`.
    static func allo(size: CGFloat, _ weight: Font.Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom(Allo.name(weight, size: size), size: size, relativeTo: style)
    }
}

// MARK: - Glyphs (SF Symbols, never emoji)

enum Glyph {
    static let pee = "drop.fill"
    static let poop = "circle.fill"
    static let feed = "timer"
    static let stretch = "moon.zzz"
}

/// The pee and/or poop glyph for a diaper, in its woodland color.
struct DiaperGlyph: View {
    let kind: DiaperKind
    var body: some View {
        HStack(spacing: 2) {
            if kind.hasPee { Image(systemName: Glyph.pee).foregroundStyle(Theme.pee) }
            if kind.hasPoop {
                Image(systemName: Glyph.poop)
                    .imageScale(.small)
                    .foregroundStyle(Theme.poop)
            }
        }
        .accessibilityLabel(kind.title)
    }
}

/// The two sides as twin hills: left on the left, right on the right, each as tall as its share
/// of the feed. A single side stands tall with the other one low and faint. Drawn with Canvas so it
/// works in the app, widgets and the Live Activity.
struct Hills: View {
    var left: Double
    var right: Double
    /// Height in points; the glyph is 1.8 times as wide.
    var size: CGFloat = 16
    /// One color for both hills, for use on a solid button.
    var tint: Color? = nil
    private var label: String

    init(left: Double, right: Double, size: CGFloat = 16, tint: Color? = nil) {
        self.left = left
        self.right = right
        self.size = size
        self.tint = tint
        label = [(Side.left, left), (Side.right, right)].filter { $0.1 > 0 }
            .map { "\($0.0.name) \(Fmt.duration($0.1))" }.joined(separator: ", ")
    }

    /// One side, as in "start on this side".
    init(side: Side, size: CGFloat = 16, tint: Color? = nil) {
        self.init(left: side == .left ? 1 : 0, right: side == .right ? 1 : 0, size: size, tint: tint)
        label = side.name
    }

    /// A feed, each hill as tall as the time on that side.
    init(feed: Feed, size: CGFloat = 16, tint: Color? = nil) {
        self.init(left: feed.seconds(.left), right: feed.seconds(.right), size: size, tint: tint)
    }

    var body: some View {
        let left = left, right = right, tint = tint
        Canvas { g, sz in
            let w = sz.width, h = sz.height
            let base = h * 0.94
            let top = max(left, right, 0.0001)
            let halfWidth = w * 0.31
            // The shorter hill goes on top so a lopsided feed still shows both.
            let hills = [(Side.left, left, w * 0.32), (Side.right, right, w * 0.68)]
                .sorted { $0.1 > $1.1 }
            for (side, value, cx) in hills {
                // A side with no time is a low gray hump: the colored hill carries the meaning.
                let empty = value <= 0
                let share = empty ? 0 : value / top
                let apex = base - h * (empty ? 0.3 : 0.34 + 0.6 * share)
                // A soft mound: flat at the top, easing out to the ground on each side.
                var path = Path()
                path.move(to: CGPoint(x: cx - halfWidth, y: base))
                path.addCurve(to: CGPoint(x: cx, y: apex),
                              control1: CGPoint(x: cx - halfWidth * 0.35, y: base),
                              control2: CGPoint(x: cx - halfWidth * 0.8, y: apex))
                path.addCurve(to: CGPoint(x: cx + halfWidth, y: base),
                              control1: CGPoint(x: cx + halfWidth * 0.8, y: apex),
                              control2: CGPoint(x: cx + halfWidth * 0.35, y: base))
                path.closeSubpath()
                let color = tint ?? Theme.color(side)
                // On a solid button one color draws both, so ease it back to sit with the label.
                let strong = tint == nil ? 1.0 : 0.72
                let fill = empty ? (tint ?? Theme.ink).opacity(0.22) : color.opacity(strong)
                g.fill(path, with: .color(fill))
            }
            // The ground line is noise below about 12 points.
            if h >= 12 {
                g.fill(Path(CGRect(x: 0, y: base, width: w, height: max(1, h * 0.06))),
                       with: .color((tint ?? Theme.ink).opacity(0.25)))
            }
        }
        .frame(width: size * 1.8, height: size)
        .accessibilityElement()
        .accessibilityLabel(label)
    }
}

/// A small berry sprig — a curved stem, alternating leaves and a cluster of berries.
/// Drawn with Canvas so it works in the app and in widgets.
struct SprigMark: View {
    var leaf: Color = Theme.moss
    var berry: Color = Theme.berry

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

/// "4 feeds · 6 pee · 1 poop", with glyphs standing in for the words pee and poop.
struct DaySummaryText: View {
    let feeds: Int
    let pee: Int
    let poop: Int

    var body: some View {
        HStack(spacing: 10) {
            Text("\(feeds) feeds")
            HStack(spacing: 3) {
                Image(systemName: Glyph.pee).foregroundStyle(Theme.pee)
                Text("\(pee)")
            }
            HStack(spacing: 3) {
                Image(systemName: Glyph.poop).imageScale(.small).foregroundStyle(Theme.poop)
                Text("\(poop)")
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(feeds) feeds, \(pee) pee, \(poop) poop")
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

    /// "just now", "25m", "1h 20m": elapsed time without the word "ago", for labelled columns.
    static func since(_ date: Date?, now: Date = .now) -> String {
        let text = ago(date, now: now)
        return text.hasSuffix(" ago") ? String(text.dropLast(4)) : text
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
