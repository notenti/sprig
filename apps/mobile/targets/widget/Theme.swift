import SwiftUI
import UIKit

// The widgets' copy of Sprig's palette, type and glyphs. Colors must match src/ui/palette.ts.

/// Sprig's design system: warm charcoal on white, hairlines instead of cards, glyphs instead of
/// emoji, and woodland colors that each stand for one thing and show up wherever that thing does.
enum Theme {
    // Clear sight (src/ui/palette.ts). Only left, right, pee, poop and bottle get a color; the rest are ink.
    static let moss = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)   // app accent, primary actions
    static let pine = dynamic(light: 0x007A5E, dark: 0x2FC79B, midnight: 0x4FA585)   // left side
    static let amber = dynamic(light: 0xB05A00, dark: 0xF2A33A, midnight: 0xD3954A)  // right side
    static let berry = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)  // something running right now
    static let rain = dynamic(light: 0x0066B3, dark: 0x5BB4F0, midnight: 0x6F9FCB)   // pee
    static let bark = dynamic(light: 0x6E5540, dark: 0xC4A182, midnight: 0xB09378)   // poop
    static let heather = dynamic(light: 0xA8457F, dark: 0xEE8FC6, midnight: 0xC98AB0) // bottle
    static let clay = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)   // pumping

    // Neutrals: near-black on white, near-white on charcoal.
    static let ink = dynamic(light: 0x15181C, dark: 0xF1F3F5, midnight: 0xCDB896)
    static let stone = dynamic(light: 0xA3AAB2, dark: 0x5E656D, midnight: 0x6B5F4D)  // second series in charts
    static let paper = dynamic(light: 0xFFFFFF, dark: 0x111316, midnight: 0x000000)
    static let sidebar = dynamic(light: 0xF2F3F4, dark: 0x1F2328, midnight: 0x0E0C09)  // grey off-white behind the sidebar
    static let wash = dynamic(light: 0xF2F3F4, dark: 0x1F2328, midnight: 0x16130F)   // quiet fill behind controls
    /// Midnight's paper on its own, for system surfaces drawn outside the widget's traits (the
    /// widgets' container and the Live Activity's background).
    static let midnightPaper = Color(UIColor(hex: 0x000000))
    static let hairline = dynamic(light: 0xDFE2E5, dark: 0x2F343A, midnight: 0x2A241C)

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

    /// Each log type's color. Health and care entries stay in ink.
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

    /// A tile in a color: solid with paper-colored ink, or (`filled` false) a soft tint with the color
    /// as ink. At Midnight a solid tile becomes a strong tint outlined in its color, so no block of
    /// color lights a dark room (src/ui/palette.ts `solid`).
    static func tile(_ color: Color, filled: Bool, midnight: Bool) -> (fill: Color, ink: Color, outline: Color) {
        if !filled { return (tint(color), color, .clear) }
        return midnight ? (tint(color, pressed: true), color, color) : (color, paper, .clear)
    }

    /// Headings: Allo, a touch heavier than body text.
    static func display(_ style: Font.TextStyle, _ weight: Font.Weight = .semibold) -> Font {
        .allo(style, weight)
    }

    /// Big numbers: Allo with tabular digits so timers don't jitter.
    static func figure(_ size: CGFloat, _ weight: Font.Weight = .medium) -> Font {
        .allo(size: size, weight).monospacedDigit()
    }

    /// A color for light, dark and Midnight (src/ui/palette.ts `midnight`), picked from the traits
    /// it's drawn with: the `.midnight(_:)` modifier below sets the Midnight one.
    private static func dynamic(light: UInt32, dark: UInt32, midnight: UInt32) -> Color {
        Color(UIColor {
            $0[MidnightTrait.self] ? UIColor(hex: midnight) : $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light)
        })
    }
}

// MARK: - Midnight

/// Sprig's Midnight, for a dark room: the same rule as the app's (src/ui/midnight.ts), from the
/// settings the app writes to the App Group (src/widgets/ios.ts).
enum Midnight {
    static func isOn(at date: Date = .now) -> Bool {
        let d = SprigSettings.defaults
        let appearance = d.string(forKey: "appearance") ?? "system"
        if appearance == "midnight" { return true }
        let scheduled = (d.object(forKey: "midnightAtNight") as? Int ?? 1) != 0
        guard scheduled, appearance != "light" else { return false }
        let from = d.object(forKey: "midnightFrom") as? Int ?? 22 * 60
        let to = d.object(forKey: "midnightTo") as? Int ?? 6 * 60
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        let m = (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
        return from <= to ? m >= from && m < to : m >= from || m < to
    }
}

/// Carries Midnight from SwiftUI's environment into the trait collection Theme's colors resolve with.
struct MidnightTrait: UITraitDefinition {
    static let defaultValue = false
}

struct MidnightKey: EnvironmentKey {
    static let defaultValue = false
}

extension MidnightKey: UITraitBridgedEnvironmentKey {
    static func read(from traitCollection: UITraitCollection) -> Bool { traitCollection[MidnightTrait.self] }
    static func write(to mutableTraits: inout UIMutableTraits, value: Bool) { mutableTraits[MidnightTrait.self] = value }
}

extension EnvironmentValues {
    var midnight: Bool {
        get { self[MidnightKey.self] }
        set { self[MidnightKey.self] = newValue }
    }
}

extension View {
    /// A tile's background (Theme.tile) in `shape`.
    func tileBackground<S: InsettableShape>(_ shape: S, _ look: (fill: Color, ink: Color, outline: Color)) -> some View {
        background { shape.fill(look.fill).overlay(shape.strokeBorder(look.outline, lineWidth: 1.5)) }
    }

    /// Draws this in Midnight's colors (always dark) when `on`.
    @ViewBuilder func midnight(_ on: Bool) -> some View {
        if on { environment(\.midnight, true).environment(\.colorScheme, .dark) } else { self }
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

/// One of Sprig's own glyphs, the same drawing as the app's (src/ui/glyphs.ts, written into
/// Assets.xcassets by scripts/glyphs.mts), tinted by the foreground style. Unlike an SF Symbol it
/// doesn't follow the font, so give it a size by how it sits beside its text (the spec in glyphs.ts):
/// 1 × the text in a line of text, 1.35 × leading a row, 1.5 × alone in a button. It grows with
/// Dynamic Type as the text does. At 14 pt and under it draws the small version: a heavier line and
/// no inner detail.
struct Glyph: View {
    let name: String
    private let base: CGFloat
    @ScaledMetric private var scaled: CGFloat
    /// Widgets have fixed frames, so a glyph grows at most half again.
    private var size: CGFloat { min(scaled, base * 1.5) }

    init(_ name: String, size: CGFloat) {
        self.name = name
        base = size
        _scaled = ScaledMetric(wrappedValue: size, relativeTo: .body)
    }

    var body: some View {
        Image(size <= 14 ? "glyph.\(name).small" : "glyph.\(name)")
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// A diaper's glyph, in its woodland colors: pee, poop, or both in one glyph (the drop in pee's
/// color, the poop in poop's: two template images, glyph.peeAndPoop and its .second layer).
struct DiaperGlyph: View {
    let kind: DiaperKind
    var size: CGFloat = 20
    var body: some View {
        Group {
            if kind.hasPee && kind.hasPoop {
                ZStack {
                    Glyph("peeAndPoop", size: size).foregroundStyle(Theme.pee)
                    Glyph("peeAndPoop.second", size: size).foregroundStyle(Theme.poop)
                }
            } else if kind.hasPee {
                Glyph("pee", size: size).foregroundStyle(Theme.pee)
            } else {
                Glyph("poop", size: size).foregroundStyle(Theme.poop)
            }
        }
        .accessibilityLabel(kind.title)
    }
}

/// The two sides as the nursing glyph's two cups: left cup on the left, right cup on the right, each
/// filled from the bottom by its share of the feed (the longer side is full). A side with no time is
/// a pale outline. The same drawing as `nursing` in src/ui/glyphs.ts (keep them identical), drawn with
/// Canvas so it can take the side colors and the fill in the widgets and the Live Activity.
struct SidesHeart: View {
    var left: Double
    var right: Double
    /// Width and height in points.
    var size: CGFloat = 16
    /// One color for both halves, for use on a solid button.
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

    var body: some View {
        let left = left, right = right, tint = tint
        Canvas { g, sz in
            // Drawn on the glyphs' 24-point grid.
            let u = sz.height / 24
            let most = max(left, right, 0.0001)
            // The glyphs' line weight: heavier at 14 pt and under (strokeFor in glyphs.ts).
            let line = max(1, (sz.height <= 14 ? 2.25 : 2) * u)

            for (side, value) in [(Side.left, left), (Side.right, right)] {
                // x as drawn for the left cup; the right cup mirrors it about the middle.
                let mirror = side == .right
                func q(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: (mirror ? 24 - x : x) * u, y: y * u) }

                var cup = Path()
                cup.move(to: q(12, 12.8))
                cup.addCurve(to: q(7.3, 19.4), control1: q(12, 16.6), control2: q(9.9, 19.4))
                cup.addCurve(to: q(2.8, 13.9), control1: q(4.7, 19.4), control2: q(2.8, 16.9))
                cup.addCurve(to: q(4.4, 9.6), control1: q(2.8, 12.1), control2: q(3.4, 10.6))
                cup.addCurve(to: q(12, 12.8), control1: q(6.8, 9.8), control2: q(9.9, 11))
                cup.closeSubpath()
                var strap = Path()
                strap.move(to: q(4.4, 9.6))
                strap.addLine(to: q(4.4, 4.6))

                let empty = value <= 0
                let color = tint ?? Theme.color(side)
                // On a solid button one color draws both, so ease it back to sit with the label.
                let strong = tint == nil ? 1.0 : 0.85
                let edge = empty ? color.opacity(0.45) : color.opacity(strong)

                if !empty {
                    g.fill(cup, with: .color(color.opacity(0.22)))
                    // Fill from the bottom of the cup (y 19.4) up toward its top (y 9.6).
                    let share = CGFloat(value / most)
                    let fillTop = (19.4 - 9.8 * share) * u
                    var inner = g
                    inner.clip(to: cup)
                    inner.fill(Path(CGRect(x: 0, y: fillTop, width: sz.width, height: sz.height - fillTop)),
                               with: .color(color.opacity(strong)))
                }
                let style = StrokeStyle(lineWidth: line, lineCap: .round, lineJoin: .round)
                g.stroke(cup, with: .color(edge), style: style)
                g.stroke(strap, with: .color(edge), style: style)
            }
        }
        .frame(width: size, height: size)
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
            Text(feeds == 1 ? "1 feed" : "\(feeds) feeds")
            HStack(spacing: 3) {
                Glyph("pee", size: 14).foregroundStyle(Theme.pee)
                Text("\(pee)")
            }
            HStack(spacing: 3) {
                Glyph("poop", size: 14).foregroundStyle(Theme.poop)
                Text("\(poop)")
            }
        }
        .monospacedDigit()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(feeds == 1 ? "1 feed" : "\(feeds) feeds"), \(pee) pee, \(poop) poop")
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
